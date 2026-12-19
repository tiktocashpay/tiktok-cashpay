-- 090: política de vídeo TikTok/YouTube e feed apenas com inventário pago.
-- Remove o Vimeo do contrato público e impede que anúncios legados de loja,
-- sem pacote confirmado, entrem no feed. Anúncios externos pagos e anúncios
-- da casa continuam elegíveis pelas regras existentes.

create or replace function public.is_supported_video_url(p_url text)
returns boolean
language plpgsql
immutable
set search_path = public, pg_temp
as $$
declare
  v_url text := trim(coalesce(p_url, ''));
  v_rest text;
  v_host text;
  v_path text;
begin
  if v_url !~* '^https?://' then
    return false;
  end if;

  v_rest := regexp_replace(v_url, '^https?://', '', 'i');
  v_host := lower(split_part(v_rest, '/', 1));
  v_host := split_part(v_host, ':', 1);
  v_path := case
    when position('/' in v_rest) > 0 then substring(v_rest from position('/' in v_rest))
    else ''
  end;

  if v_host in ('youtube.com', 'www.youtube.com', 'm.youtube.com') then
    return v_url ~* '[?&]v=[A-Za-z0-9_-]{6,}'
      or v_path ~* '^/(embed|shorts|live)/[A-Za-z0-9_-]{6,}';
  end if;
  if v_host in ('youtu.be', 'www.youtu.be') then
    return v_path ~* '^/[A-Za-z0-9_-]{6,}';
  end if;
  if v_host in ('tiktok.com', 'www.tiktok.com', 'm.tiktok.com') then
    return v_path ~* '^/@[^/]+/video/[0-9]{10,25}'
      or v_path ~* '^/v/[0-9]{10,25}\.html'
      or v_path ~* '^/(embed/v2|player/v1)/[0-9]{10,25}';
  end if;
  return v_path ~* '\.(mp4|webm|ogv)(\?[^[:space:]]*)?$';
end;
$$;

create or replace function public.validate_supported_video_url()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if not public.is_supported_video_url(new.video_url) then
    raise exception 'Link de vídeo não suportado. Use TikTok, YouTube ou MP4/WebM/OGV.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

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
      and (pkg.id is not null or a.is_external or s.is_house)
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

notify pgrst, 'reload schema';
