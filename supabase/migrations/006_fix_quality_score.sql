-- A qualidade usada na distribuição passa a descontar reclamações, igual à fórmula
-- partilhada pela aplicação (conclusões/inícios menos 2x reclamações/inícios).

create or replace function public.next_ad(p_viewer_ref text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_rules public.distribution_rules;
  v_ad_id uuid;
begin
  if coalesce(trim(p_viewer_ref), '') = '' then
    raise exception 'Identificador de audiência ausente.' using errcode = 'P0001';
  end if;
  select * into v_rules from public.distribution_rules where id = 1;

  with candidates as (
    select
      a.id,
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
      ), 'epoch'::timestamptz) as last_served
    from public.ads a
    join public.stores s on s.id = a.store_id
    left join public.ad_metrics m on m.ad_id = a.id
    where a.status = 'active'
      and s.status = 'active'
      and (
        select count(*)
        from public.ad_distributions d
        where d.ad_id = a.id and d.viewer_ref = p_viewer_ref and d.event = 'start'
          and d.created_at > now() - interval '1 hour'
      ) < v_rules.frequency_cap_per_hour
  )
  select id into v_ad_id
  from candidates
  order by (quality >= v_rules.min_quality_score) desc, quality desc, store_impressions asc, last_served asc, random()
  limit 1;

  if v_ad_id is null then
    return jsonb_build_object('ad', null, 'reason', 'Sem anúncios elegíveis ou limite de frequência atingido.');
  end if;

  insert into public.ad_distributions (ad_id, store_id, event, watched_seconds, viewer_ref)
  select a.id, a.store_id, 'start', 0, p_viewer_ref from public.ads a where a.id = v_ad_id;

  return jsonb_build_object('ad', public._ad_json(v_ad_id), 'reason', 'Selecionado por qualidade e frequência.');
end;
$$;

grant execute on function public.next_ad(text) to anon, authenticated;
