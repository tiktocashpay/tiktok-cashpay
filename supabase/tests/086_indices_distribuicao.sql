-- 086: índices de escala e next_ad continuam a responder.
\set ON_ERROR_STOP on

do $$
declare
  v_result jsonb;
begin
  if to_regclass('public.distributions_event_created_idx') is null
     or to_regclass('public.distributions_store_event_created_idx') is null
     or to_regclass('public.distributions_ad_viewer_event_created_idx') is null
     or to_regclass('public.distributions_viewer_event_created_idx') is null
     or to_regclass('public.package_purchases_available_idx') is null
     or to_regclass('public.ads_active_store_idx') is null then
    raise exception 'Falta um índice da migração 086.';
  end if;

  v_result := public.next_ad('perf-viewer-086');
  if v_result is null or not (v_result ? 'ad') then
    raise exception 'next_ad não devolveu o contrato esperado: %', v_result;
  end if;
end
$$;

delete from public.ad_distributions where viewer_ref = 'perf-viewer-086';

select 'TikTok CashPay 086 ÍNDICES: OK' as resultado;
