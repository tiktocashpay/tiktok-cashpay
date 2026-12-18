-- 086: índices para o fluxo de distribuição em escala e next_ad sargable.
-- Substitui os filtros por data local que impediam o uso dos índices por
-- created_at. Mantém a mesma janela diária de Africa/Luanda.


create index if not exists distributions_event_created_idx
  on public.ad_distributions (event, created_at desc);

create index if not exists distributions_store_event_created_idx
  on public.ad_distributions (store_id, event, created_at desc);

create index if not exists distributions_ad_viewer_event_created_idx
  on public.ad_distributions (ad_id, viewer_ref, event, created_at desc);

create index if not exists distributions_viewer_event_created_idx
  on public.ad_distributions (viewer_ref, event, created_at desc);

create index if not exists package_purchases_available_idx
  on public.package_purchases (ad_id, expires_at)
  where status = 'confirmed' and views_remaining > 0;

create index if not exists ads_active_store_idx
  on public.ads (store_id)
  where status = 'active';


-- Contador diário por loja. Sem este agregado, next_ad teria de varrer todas
-- as distribuições do dia em cada chamada.

create table if not exists public.distribution_daily_counters (
  day date not null,
  store_id uuid not null references public.stores (id) on delete cascade,
  starts bigint not null default 0 check (starts >= 0),
  primary key (day, store_id)
);

create or replace function public.bump_distribution_daily_counter()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_day date;
  v_store uuid;
  v_delta integer;
begin
  if tg_op = 'INSERT' then
    if new.event <> 'start' then
      return new;
    end if;
    v_day := (new.created_at at time zone 'Africa/Luanda')::date;
    v_store := new.store_id;
    v_delta := 1;
  elsif tg_op = 'DELETE' then
    if old.event <> 'start' then
      return old;
    end if;
    v_day := (old.created_at at time zone 'Africa/Luanda')::date;
    v_store := old.store_id;
    v_delta := -1;
  else
    return coalesce(new, old);
  end if;

  insert into public.distribution_daily_counters (day, store_id, starts)
  values (v_day, v_store, greatest(0, v_delta))
  on conflict (day, store_id)
  do update set starts = greatest(0, public.distribution_daily_counters.starts + v_delta);
  return coalesce(new, old);
end;
$$;

drop trigger if exists bump_distribution_daily_counter on public.ad_distributions;
create trigger bump_distribution_daily_counter
  after insert or delete on public.ad_distributions
  for each row execute function public.bump_distribution_daily_counter();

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
  v_today date := (now() at time zone 'Africa/Luanda')::date;
  v_day_start timestamptz;
  v_day_end timestamptz;
  v_total_today bigint;
  v_house_today bigint;
  v_prefer_house boolean;
  v_token uuid;
begin
  if coalesce(trim(p_viewer_ref), '') = '' then
    raise exception 'Identificador de audiência ausente.' using errcode = 'P0001';
  end if;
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
      s.daily_start_cap
    from public.ads a
    join public.stores s on s.id = a.store_id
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
      and (s.is_house or s.subscription_expires_at is null or s.subscription_expires_at > now())
      and (
        select count(*)
        from public.ad_distributions d
        where d.ad_id = a.id and d.viewer_ref = p_viewer_ref and d.event = 'start'
          and d.created_at > now() - interval '1 hour'
      ) < v_rules.frequency_cap_per_hour
      and coalesce(sd.starts_today, 0) < s.daily_start_cap
  )
  select id, package_purchase_id into v_ad_id, v_package_id
  from candidates
  order by (package_purchase_id is not null) desc,
           (is_external) desc,
           (is_house = v_prefer_house) desc,
           (quality >= v_rules.min_quality_score) desc,
           quality desc,
           store_impressions asc,
           last_served asc,
           random()
  limit 1;

  if v_ad_id is null then
    return jsonb_build_object('ad', null, 'reason', 'Sem anúncios elegíveis ou limite diário atingido.');
  end if;

  insert into public.ad_distributions (ad_id, store_id, event, watched_seconds, viewer_ref, package_purchase_id)
  select a.id, a.store_id, 'start', 0, p_viewer_ref, v_package_id
  from public.ads a
  where a.id = v_ad_id
  returning session_token into v_token;

  if v_package_id is not null then
    update public.package_purchases
    set views_remaining = greatest(0, views_remaining - 1)
    where id = v_package_id;
  end if;

  return jsonb_build_object(
    'ad', public._ad_json(v_ad_id),
    'distribution_token', v_token,
    'reason', case when v_package_id is not null
      then 'Selecionado com visualizações de pacote.'
      when exists (select 1 from public.ads a where a.id = v_ad_id and a.is_external)
        then 'Anúncio externo aprovado após o anúncio pago.'
      else 'Selecionado por qualidade, frequência e quota diária.'
    end
  );
end;
$$;

grant execute on function public.next_ad(text) to anon, authenticated;
