-- TikTok CashPay — 045 — Distribuição de anúncios externos
-- Mantém os pacotes pagos primeiro e dá prioridade aos anúncios externos
-- aprovados nas chamadas seguintes do player.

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
  v_total_today bigint;
  v_house_today bigint;
  v_prefer_house boolean;
  v_token uuid;
begin
  if coalesce(trim(p_viewer_ref), '') = '' then
    raise exception 'Identificador de audiência ausente.' using errcode = 'P0001';
  end if;
  select * into v_rules from public.distribution_rules where id = 1;

  select count(*), count(*) filter (where s.is_house)
    into v_total_today, v_house_today
  from public.ad_distributions d
  join public.stores s on s.id = d.store_id
  where d.event = 'start'
    and (d.created_at at time zone 'Africa/Luanda')::date = v_today;

  v_prefer_house := v_total_today = 0
    or (v_house_today::numeric * 100 / greatest(v_total_today, 1)) < v_rules.house_share_pct;

  with candidates as (
    select
      a.id,
      pkg.id as package_purchase_id,
      a.is_external,
      greatest(0, least(1,
        coalesce(m.completions::numeric / nullif(m.impressions, 0), 0.5)
        - coalesce(m.complaints::numeric / nullif(m.impressions, 0), 0) * 2
      )) as quality,
      coalesce((
        select sum(am.impressions)
        from public.ad_metrics am
        join public.ads aa on aa.id = am.ad_id
        where aa.store_id = a.store_id
      ), 0) as store_impressions,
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
              and (d3.created_at at time zone 'Africa/Luanda')::date = v_today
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
      and (
        select count(*)
        from public.ad_distributions d2
        where d2.store_id = a.store_id and d2.event = 'start'
          and (d2.created_at at time zone 'Africa/Luanda')::date = v_today
      ) < s.daily_start_cap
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
