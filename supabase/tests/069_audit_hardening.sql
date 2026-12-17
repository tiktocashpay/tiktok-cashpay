-- 069: valida view invoker, revogação de triggers e search_path.

\set ON_ERROR_STOP on

do $$
declare
  v_options text[];
begin
  select c.reloptions into v_options
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relname = 'v_public_stores';
  assert v_options @> array['security_invoker=true'], 'v_public_stores deve ser security_invoker';
  assert has_table_privilege('anon', 'public.v_public_stores', 'SELECT'), 'anon mantém leitura pública';
end
$$;

do $$
begin
  assert not has_function_privilege('anon', 'public.enforce_withdrawal_kyc()', 'EXECUTE'), 'trigger KYC não executável por anon';
  assert not has_function_privilege('anon', 'public.affiliate_commission_on_withdrawal()', 'EXECUTE'), 'trigger afiliado não executável por anon';
  assert not has_function_privilege('anon', 'public.set_withdrawal_suspicion()', 'EXECUTE'), 'trigger suspeita não executável por anon';
end
$$;

do $$
declare
  v_path text;
begin
  select array_to_string(proconfig, ',') into v_path from pg_proc where oid = 'public.currency_for_country(text)'::regprocedure;
  assert v_path like '%search_path=%', 'currency_for_country com search_path fixo';
  select array_to_string(proconfig, ',') into v_path from pg_proc where oid = 'public.is_supported_video_url(text)'::regprocedure;
  assert v_path like '%search_path=%', 'is_supported_video_url com search_path fixo';
  select array_to_string(proconfig, ',') into v_path from pg_proc where oid = 'public.validate_supported_video_url()'::regprocedure;
  assert v_path like '%search_path=%', 'validate_supported_video_url com search_path fixo';
end
$$;

select 'TikTok CashPay 069 AUDIT HARDENING: OK' as resultado;
