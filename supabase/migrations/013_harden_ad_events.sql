-- Eventos apenas para anúncios ativos e conclusões com início registado.
create or replace function public.record_ad_event(
  p_ad_id uuid,
  p_event text,
  p_watched_seconds integer,
  p_viewer_ref text
)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_event public.distribution_event;
  v_store uuid;
  v_status public.ad_status;
begin
  begin
    v_event := p_event::public.distribution_event;
  exception when invalid_text_representation then
    raise exception 'Evento inválido.' using errcode = 'P0001';
  end;

  select store_id, status into v_store, v_status from public.ads where id = p_ad_id;
  if v_store is null then
    raise exception 'Anúncio não encontrado.' using errcode = 'P0001';
  end if;
  if v_status <> 'active' then
    raise exception 'Anúncio indisponível para distribuição.' using errcode = 'P0001';
  end if;
  if coalesce(trim(p_viewer_ref), '') = '' then
    raise exception 'Identificador de audiência ausente.' using errcode = 'P0001';
  end if;
  if v_event = 'complete' and not exists (
    select 1 from public.ad_distributions d
    where d.ad_id = p_ad_id and d.viewer_ref = p_viewer_ref and d.event = 'start'
  ) then
    raise exception 'Sem início registado para esta visualização.' using errcode = 'P0001';
  end if;

  insert into public.ad_distributions (ad_id, store_id, event, watched_seconds, viewer_ref)
  values (p_ad_id, v_store, v_event, least(3600, greatest(0, coalesce(p_watched_seconds, 0))), p_viewer_ref);
end;
$function$;
