-- TikTok CashPay — 077 — Verifica o perímetro RPC de anon.

do $$
begin
  assert not has_function_privilege(
    'anon',
    'public.admin_review_community(uuid,text,integer,text)',
    'EXECUTE'
  ), 'admin_review_community não deve ser executável por anon';

  assert not has_function_privilege(
    'anon',
    'public.admin_save_store_coupon(uuid,text,text,integer,timestamp with time zone,timestamp with time zone,boolean)',
    'EXECUTE'
  ), 'admin_save_store_coupon não deve ser executável por anon';

  assert not has_function_privilege('anon', 'public.admin_store_communities()', 'EXECUTE'),
    'admin_store_communities não deve ser executável por anon';
  assert not has_function_privilege('anon', 'public.admin_store_coupon_redemptions(uuid)', 'EXECUTE'),
    'admin_store_coupon_redemptions não deve ser executável por anon';
  assert not has_function_privilege('anon', 'public.admin_store_coupons()', 'EXECUTE'),
    'admin_store_coupons não deve ser executável por anon';
  assert not has_function_privilege(
    'anon',
    'public.create_store_request_v3(text,text,text,text,text,text,text,integer,boolean,text)',
    'EXECUTE'
  ), 'create_store_request_v3 exige sessão';
  assert not has_function_privilege('anon', 'public.my_store_community(uuid)', 'EXECUTE'),
    'my_store_community exige sessão';
  assert not has_function_privilege('anon', 'public.validate_store_coupon(text)', 'EXECUTE'),
    'validate_store_coupon exige sessão';
  assert not has_function_privilege('anon', 'public.has_mfa()', 'EXECUTE'),
    'has_mfa não deve ser exposta a anon';

  assert not has_function_privilege('anon', 'public.trg_apply_declaration_benefit()', 'EXECUTE'),
    'função de trigger não deve ser RPC';
  assert not has_function_privilege('anon', 'public.trg_store_activate_benefits()', 'EXECUTE'),
    'função de trigger não deve ser RPC';

  assert has_function_privilege('anon', 'public.next_ad(text)', 'EXECUTE'),
    'next_ad continua público para a audiência';
  assert has_function_privilege(
    'anon',
    'public.record_ad_event(uuid,text,integer,text,uuid)',
    'EXECUTE'
  ), 'record_ad_event continua público para a audiência';
  assert has_function_privilege(
    'anon',
    'public.external_request_token_valid(uuid,uuid)',
    'EXECUTE'
  ), 'validação de token externo é usada pelas políticas de storage';

  assert has_function_privilege(
    'authenticated',
    'public.admin_review_community(uuid,text,integer,text)',
    'EXECUTE'
  ), 'equipa autenticada mantém a RPC';
end
$$;

do $$
declare
  v_config text[];
begin
  select p.proconfig into v_config
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public'
    and p.proname = '_validate_community_url'
    and pg_get_function_identity_arguments(p.oid) = 'p_type text, p_url text';

  assert v_config is not null and 'search_path=public' = any(v_config),
    '_validate_community_url deve ter search_path fixo';
end
$$;
