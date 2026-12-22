-- 131: identidade de audiência calculada no servidor.
-- O viewer_ref do browser deixa de controlar a frequência. Utilizadores
-- autenticados usam o uid; anónimos usam um hash de IP + user-agent. O
-- viewer_ref continua guardado para reconciliação de dispositivo e para o
-- fluxo de recompensa existente.

alter table public.ad_distributions
  add column if not exists audience_ref text;

update public.ad_distributions
set audience_ref = viewer_ref
where audience_ref is null;

create index if not exists idx_ad_distributions_audience_created
  on public.ad_distributions (audience_ref, created_at desc);

create or replace function public._audience_ref(p_client_ref text default null)
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_headers jsonb := '{}'::jsonb;
begin
  if auth.uid() is not null then
    return 'user:' || auth.uid()::text;
  end if;

  begin
    v_headers := coalesce(nullif(current_setting('request.headers', true), '')::jsonb, '{}'::jsonb);
  exception when others then
    v_headers := '{}'::jsonb;
  end;

  return 'anon:' || md5(
    coalesce(public._request_ip(), 'unknown') || '|' ||
    coalesce(v_headers ->> 'user-agent', '')
  );
end;
$$;

revoke all on function public._audience_ref(text) from public, anon, authenticated;


create or replace function public.next_ad(p_viewer_ref text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_rules public.distribution_rules;
  v_ad_id uuid;
  v_package_id uuid;
  v_store_id uuid;
  v_store_cap integer;
  v_store_today bigint;
  v_package public.package_purchases;
  v_package_today bigint;
  v_today date := (now() at time zone 'Africa/Luanda')::date;
  v_day_start timestamptz;
  v_day_end timestamptz;
  v_total_today bigint;
  v_house_today bigint;
  v_prefer_house boolean;
  v_token uuid;
  v_attempt integer;
  v_excluded_ads uuid[] := '{}';
  v_excluded_packages uuid[] := '{}';
  v_excluded_stores uuid[] := '{}';
  v_audience_ref text;
begin
  if coalesce(trim(p_viewer_ref), '') = '' then
    raise exception 'Identificador de audiência ausente.' using errcode = 'P0001';
  end if;

  -- Identidade de audiência calculada no servidor: utilizadores autenticados
  -- usam o uid; anónimos usam IP + user-agent. O viewer_ref do browser fica
  -- apenas como referência de dispositivo e não controla a frequência.
  v_audience_ref := public._audience_ref(p_viewer_ref);

  perform pg_advisory_xact_lock(hashtextextended('next_ad:' || v_audience_ref, 0));

  select * into v_rules from public.distribution_rules where id = 1;
  v_day_start := (v_today::timestamp at time zone 'Africa/Luanda');
  v_day_end := ((v_today + 1)::timestamp at time zone 'Africa/Luanda');

  select coalesce(sum(c.starts), 0),
         coalesce(sum(c.starts) filter (where s.is_house), 0)
    into v_total_today, v_house_today
  from public.distribution_daily_counters c
  join public.stores s on s.id = c.store_id
  where c.day = v_today;

  v_prefer_house := v_total_today = 0
    or (v_house_today::numeric * 100 / greatest(v_total_today, 1)) < v_rules.house_share_pct;

  for v_attempt in 1..12 loop
    v_ad_id := null;
    v_package_id := null;
    v_store_id := null;

    with store_day as materialized (
      select c.store_id, c.starts as starts_today
      from public.distribution_daily_counters c
      where c.day = v_today
    ),
    store_impressions as materialized (
      select a.store_id, coalesce(sum(m.impressions), 0) as impressions
      from public.ads a
      left join public.ad_metrics m on m.ad_id = a.id
      group by a.store_id
    ),
    candidates as (
      select
        a.id,
        a.store_id,
        pkg.id as package_purchase_id,
        a.is_external,
        greatest(0, least(1,
          coalesce(m.completions::numeric / nullif(m.impressions, 0), 0.5)
          - coalesce(m.complaints::numeric / nullif(m.impressions, 0), 0) * 2
        )) as quality,
        coalesce(si.impressions, 0) as store_impressions,
        coalesce((
          select max(d.created_at)
          from public.ad_distributions d
          where d.ad_id = a.id and coalesce(d.audience_ref, d.viewer_ref) = v_audience_ref
        ), 'epoch'::timestamptz) as last_served,
        s.is_house,
        s.daily_start_cap,
        coalesce(sp.priority, 0) as plan_priority
      from public.ads a
      join public.stores s on s.id = a.store_id
      left join public.subscription_plans sp on sp.code = s.plan_code
      left join public.ad_metrics m on m.ad_id = a.id
      left join store_day sd on sd.store_id = a.store_id
      left join store_impressions si on si.store_id = a.store_id
      left join lateral (
        select pp.id
        from public.package_purchases pp
        where pp.ad_id = a.id
          and pp.status = 'confirmed'
          and pp.views_remaining > 0
          and pp.starts_at is not null
          and pp.starts_at <= now()
          and pp.expires_at > now()
          and (
            pp.views_daily = 0
            or (
              select count(*)
              from public.ad_distributions d3
              where d3.package_purchase_id = pp.id
                and d3.event = 'start'
                and d3.created_at >= v_day_start and d3.created_at < v_day_end
            ) < pp.views_daily
          )
        order by pp.expires_at asc, pp.created_at asc
        limit 1
      ) pkg on true
      where a.status = 'active'
        and s.status = 'active'
        and (pkg.id is not null or a.is_external or s.is_house)
        and (s.is_house or s.subscription_expires_at is null or s.subscription_expires_at > now())
        and (
          select count(*)
          from public.ad_distributions d
          where d.ad_id = a.id and coalesce(d.audience_ref, d.viewer_ref) = v_audience_ref and d.event = 'start'
            and d.created_at > now() - interval '1 hour'
        ) < v_rules.frequency_cap_per_hour
        and coalesce(sd.starts_today, 0) < s.daily_start_cap
        and not (a.id = any(v_excluded_ads))
        and not (a.store_id = any(v_excluded_stores))
        and (pkg.id is null or not (pkg.id = any(v_excluded_packages)))
    )
    select id, package_purchase_id, store_id
      into v_ad_id, v_package_id, v_store_id
    from candidates
    order by (package_purchase_id is not null) desc,
             (is_external) desc,
             (is_house = v_prefer_house) desc,
             (quality >= v_rules.min_quality_score) desc,
             plan_priority desc,
             quality desc,
             store_impressions asc,
             last_served asc,
             random()
    limit 1;

    if v_ad_id is null then
      exit;
    end if;

    -- Serializa o limite diário da loja. O contador é atualizado pelo trigger
    -- depois do INSERT, por isso a revalidação tem de acontecer com a loja
    -- bloqueada.
    select daily_start_cap into v_store_cap
    from public.stores
    where id = v_store_id
    for update;

    if not found then
      v_excluded_stores := array_append(v_excluded_stores, v_store_id);
      continue;
    end if;

    select coalesce(starts, 0) into v_store_today
    from public.distribution_daily_counters
    where day = v_today and store_id = v_store_id;

    if coalesce(v_store_today, 0) >= v_store_cap then
      v_excluded_stores := array_append(v_excluded_stores, v_store_id);
      continue;
    end if;

    if v_package_id is not null then
      select * into v_package
      from public.package_purchases
      where id = v_package_id
      for update;

      if not found then
        v_excluded_packages := array_append(v_excluded_packages, v_package_id);
        v_excluded_ads := array_append(v_excluded_ads, v_ad_id);
        continue;
      end if;

      if v_package.status <> 'confirmed'
         or v_package.views_remaining <= 0
         or v_package.starts_at is null
         or v_package.starts_at > now()
         or v_package.expires_at <= now() then
        v_excluded_packages := array_append(v_excluded_packages, v_package_id);
        v_excluded_ads := array_append(v_excluded_ads, v_ad_id);
        continue;
      end if;

      if v_package.views_daily > 0 then
        select count(*) into v_package_today
        from public.ad_distributions
        where package_purchase_id = v_package_id
          and event = 'start'
          and created_at >= v_day_start and created_at < v_day_end;

        if v_package_today >= v_package.views_daily then
          v_excluded_packages := array_append(v_excluded_packages, v_package_id);
          v_excluded_ads := array_append(v_excluded_ads, v_ad_id);
          continue;
        end if;
      end if;
    end if;

    -- Revalida a frequência já com a loja e o pacote bloqueados. O advisory
    -- lock acima garante que outra chamada do mesmo viewer não pode inserir
    -- entre esta verificação e o INSERT.
    if (
      select count(*)
      from public.ad_distributions d
      where d.ad_id = v_ad_id
        and coalesce(d.audience_ref, d.viewer_ref) = v_audience_ref
        and d.event = 'start'
        and d.created_at > now() - interval '1 hour'
    ) >= v_rules.frequency_cap_per_hour then
      v_excluded_ads := array_append(v_excluded_ads, v_ad_id);
      continue;
    end if;

    insert into public.ad_distributions
      (ad_id, store_id, event, watched_seconds, viewer_ref, audience_ref, package_purchase_id)
    values (v_ad_id, v_store_id, 'start', 0, p_viewer_ref, v_audience_ref, v_package_id)
    returning session_token into v_token;

    if v_package_id is not null then
      update public.package_purchases
      set views_remaining = views_remaining - 1
      where id = v_package_id;
    end if;

    return jsonb_build_object(
      'ad', public._ad_json(v_ad_id),
      'distribution_token', v_token,
      'reason', case when v_package_id is not null
        then 'Selecionado com visualizações de pacote.'
        when exists (select 1 from public.ads a where a.id = v_ad_id and a.is_external)
          then 'Anúncio externo aprovado após o anúncio pago.'
        else 'Selecionado por qualidade, frequência, prioridade e quota diária.'
      end
    );
  end loop;

  return jsonb_build_object('ad', null, 'reason', 'Sem anúncios elegíveis ou limite diário atingido.');
end;
$$;

grant execute on function public.next_ad(text) to anon, authenticated;

notify pgrst, 'reload schema';

create or replace function public.record_ad_event(
  p_ad_id uuid,
  p_event text,
  p_watched_seconds integer,
  p_viewer_ref text,
  p_session_token uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_event public.distribution_event;
  v_store uuid;
  v_status public.ad_status;
  v_start public.ad_distributions;
  v_distribution_id uuid;
  v_settings public.finance_settings;
  v_profile public.profiles;
  v_elapsed integer;
  v_watched integer := least(3600, greatest(0, coalesce(p_watched_seconds, 0)));
  v_hour_count bigint;
  v_day_count bigint;
  v_audience_ref text;
begin
  begin
    v_event := p_event::public.distribution_event;
  exception when invalid_text_representation then
    raise exception 'Evento inválido.' using errcode = 'P0001';
  end;

  if v_event = 'start' then
    raise exception 'O início é emitido por next_ad.' using errcode = 'P0001';
  end if;
  if p_session_token is null then
    raise exception 'Token de distribuição obrigatório.' using errcode = 'P0001';
  end if;
  if coalesce(trim(p_viewer_ref), '') = '' then
    raise exception 'Identificador de audiência ausente.' using errcode = 'P0001';
  end if;

  v_audience_ref := public._audience_ref(p_viewer_ref);

  select * into v_start
  from public.ad_distributions
  where session_token = p_session_token
    and ad_id = p_ad_id
    and coalesce(audience_ref, viewer_ref) = v_audience_ref
    and event = 'start'
  order by created_at desc
  limit 1;

  if v_start.id is null then
    raise exception 'Sessão de distribuição inválida.' using errcode = 'P0001';
  end if;
  if v_start.created_at < now() - interval '2 hours' then
    raise exception 'Sessão de distribuição expirada.' using errcode = 'P0001';
  end if;
  if v_start.closed_at is not null then
    raise exception 'Sessão de distribuição já concluída.' using errcode = 'P0001';
  end if;

  select store_id, status into v_store, v_status from public.ads where id = p_ad_id;
  if v_store is null then
    raise exception 'Anúncio não encontrado.' using errcode = 'P0001';
  end if;
  if v_status <> 'active' then
    raise exception 'Anúncio indisponível para distribuição.' using errcode = 'P0001';
  end if;

  select * into v_settings from public.finance_settings where id = 1;
  v_elapsed := greatest(0, floor(extract(epoch from (now() - v_start.created_at)))::integer);

  if v_event = 'complete' then
    if v_elapsed < coalesce(v_settings.min_watch_seconds, 5) then
      raise exception 'Tempo mínimo de visualização não cumprido.' using errcode = 'P0001';
    end if;
    if v_watched < coalesce(v_settings.min_watch_seconds, 5) then
      raise exception 'Tempo de visualização inválido.' using errcode = 'P0001';
    end if;
    if v_watched > v_elapsed + 10 then
      raise exception 'Tempo de visualização superior ao tempo real da sessão.' using errcode = 'P0001';
    end if;

    select count(*) into v_hour_count
    from public.ad_distributions
    where coalesce(audience_ref, viewer_ref) = v_audience_ref
      and event = 'complete'
      and created_at > now() - interval '1 hour';
    if v_hour_count >= coalesce(v_settings.max_completes_per_user_hour, 10) then
      raise exception 'Limite de conclusões por hora atingido.' using errcode = 'P0001';
    end if;

    select count(*) into v_day_count
    from public.ad_distributions
    where coalesce(audience_ref, viewer_ref) = v_audience_ref
      and event = 'complete'
      and created_at > now() - interval '24 hours';
    if v_day_count >= coalesce(v_settings.max_completes_per_user_day, 30) then
      raise exception 'Limite diário de conclusões atingido.' using errcode = 'P0001';
    end if;
  end if;

  insert into public.ad_distributions
    (ad_id, store_id, event, watched_seconds, viewer_ref, audience_ref, session_token)
  values
    (p_ad_id, v_store, v_event, v_watched, p_viewer_ref, v_audience_ref, p_session_token)
  on conflict do nothing
  returning id into v_distribution_id;

  if v_distribution_id is null then
    return;
  end if;

  if v_event in ('complete', 'abandon', 'complaint') then
    update public.ad_distributions
    set closed_at = now()
    where id = v_start.id;
  end if;

  if v_event = 'complete' then
    select * into v_profile
    from public.profiles
    where viewer_ref = p_viewer_ref
    limit 1;

    -- Sem KYC aprovado o evento fica registado para métricas, mas não gera
    -- recompensa financeira.
    if v_profile.id is not null and v_profile.kyc_status = 'verified' then
      perform public._settle_completed_distribution(v_distribution_id);
    end if;
  end if;
end;
$$;


revoke all on function public.record_ad_event(uuid, text, integer, text, uuid) from public, anon;
grant execute on function public.record_ad_event(uuid, text, integer, text, uuid) to anon, authenticated;

notify pgrst, 'reload schema';
