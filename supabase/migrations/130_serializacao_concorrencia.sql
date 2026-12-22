-- 130: serializa a distribuição por espectador e a reivindicação do
-- importador por utilizador. O next_ad passa a adquirir um advisory lock
-- transacional por viewer e a revalidar a frequência depois dos bloqueios de
-- loja/pacote. O claim_ad_import_job adquire o mesmo tipo de lock por
-- utilizador antes de contar trabalhos ativos.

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
begin
  if coalesce(trim(p_viewer_ref), '') = '' then
    raise exception 'Identificador de audiência ausente.' using errcode = 'P0001';
  end if;

  -- Serializa todos os pedidos do mesmo espectador. Sem isto, duas chamadas
  -- concorrentes podiam passar a verificação de frequência antes de qualquer
  -- INSERT e entregar o mesmo anúncio acima do limite.
  perform pg_advisory_xact_lock(hashtextextended('next_ad:' || p_viewer_ref, 0));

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
          where d.ad_id = a.id and d.viewer_ref = p_viewer_ref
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
          where d.ad_id = a.id and d.viewer_ref = p_viewer_ref and d.event = 'start'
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
        and d.viewer_ref = p_viewer_ref
        and d.event = 'start'
        and d.created_at > now() - interval '1 hour'
    ) >= v_rules.frequency_cap_per_hour then
      v_excluded_ads := array_append(v_excluded_ads, v_ad_id);
      continue;
    end if;

    insert into public.ad_distributions (ad_id, store_id, event, watched_seconds, viewer_ref, package_purchase_id)
    values (v_ad_id, v_store_id, 'start', 0, p_viewer_ref, v_package_id)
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

create or replace function public.claim_ad_import_job(p_job_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_row public.ad_import_jobs;
  v_token uuid := gen_random_uuid();
  v_active integer;
  v_max_attempts constant integer := 3;
begin
  if v_user is null then
    raise exception 'Sessão necessária.' using errcode = '42501';
  end if;
  if not public.can_use_ad_importer(v_user) then
    raise exception 'O importador IA está disponível para administração e planos com anúncios externos.'
      using errcode = '42501';
  end if;

  -- O lock por utilizador tem de ser adquirido antes da contagem. Duas
  -- chamadas concorrentes deixam de poder contar zero trabalhos ativos e
  -- reivindicar jobs diferentes em paralelo.
  perform pg_advisory_xact_lock(hashtextextended(v_user::text, 0));

  select count(*) into v_active
  from public.ad_import_jobs
  where created_by = v_user
    and status = 'processing'
    and coalesce(processing_started_at, updated_at) > now() - interval '5 minutes';

  if v_active > 0 then
    raise exception 'Já tem uma importação em processamento. Aguarde a conclusão.'
      using errcode = 'P0001';
  end if;

  select * into v_row
  from public.ad_import_jobs
  where id = p_job_id
  for update;

  if v_row.id is null then
    raise exception 'Importação não encontrada.' using errcode = 'P0001';
  end if;
  if v_row.created_by <> v_user and not public.is_staff(v_user) then
    raise exception 'Sem permissão para esta importação.' using errcode = '42501';
  end if;
  if v_row.status in ('completed', 'approved', 'rejected') then
    raise exception 'Esta importação já foi concluída.' using errcode = 'P0001';
  end if;
  if v_row.status = 'processing'
     and coalesce(v_row.processing_started_at, v_row.updated_at) > now() - interval '5 minutes' then
    raise exception 'Esta importação já está a ser processada.' using errcode = 'P0001';
  end if;
  if v_row.attempts >= v_max_attempts then
    raise exception 'Limite de tentativas desta importação atingido.' using errcode = 'P0001';
  end if;
  if v_row.status = 'failed'
     and coalesce(v_row.processing_started_at, v_row.updated_at) > now() - interval '30 seconds' then
    raise exception 'Aguarde 30 segundos antes de tentar novamente.' using errcode = 'P0001';
  end if;

  update public.ad_import_jobs
  set status = 'processing',
      processing_token = v_token,
      processing_started_at = now(),
      attempts = attempts + 1,
      updated_at = now(),
      error = null
  where id = p_job_id
  returning * into v_row;

  perform public.write_audit('ad_import.claimed', 'ad_import_jobs', v_row.id, null, null,
    jsonb_build_object('attempt', v_row.attempts));

  return to_jsonb(v_row);
end;
$$;

revoke all on function public.claim_ad_import_job(uuid) from public, anon;
grant execute on function public.claim_ad_import_job(uuid) to authenticated;

notify pgrst, 'reload schema';
