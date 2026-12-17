-- 064: funções internas não devem ser executáveis por visitantes anónimos.

\set ON_ERROR_STOP on

do $$
begin
  assert not has_function_privilege('anon', 'public.admin_overview()', 'EXECUTE'),
    'anon não executa admin_overview';
  assert not has_function_privilege('anon', 'public.admin_grant_role(text,public.app_role)', 'EXECUTE'),
    'anon não executa admin_grant_role';
  assert not has_function_privilege('anon', 'public.write_audit(text,text,uuid,text,jsonb,jsonb)', 'EXECUTE'),
    'anon não executa write_audit';
  assert not has_function_privilege('anon', 'public._settle_completed_distribution(uuid)', 'EXECUTE'),
    'anon não executa a liquidação interna';

  assert has_function_privilege('authenticated', 'public.admin_overview()', 'EXECUTE'),
    'staff autenticado mantém admin_overview';
  assert has_function_privilege('anon', 'public.next_ad(text)', 'EXECUTE'),
    'leitor público mantém next_ad';
  assert has_function_privilege('anon', 'public.record_ad_event(uuid,text,integer,text,uuid)', 'EXECUTE'),
    'leitor público mantém record_ad_event';
  assert has_function_privilege('anon', 'public.public_platform_terms()', 'EXECUTE'),
    'termos públicos mantêm-se disponíveis';
end
$$;

select 'TikTok CashPay 064 AUDIT PRIVILEGES: OK' as resultado;
