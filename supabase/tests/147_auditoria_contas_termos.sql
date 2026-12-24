-- 147: versão de termos, conta de recebimento só do dono e grants admin.
\set ON_ERROR_STOP on

begin;

update public.platform_settings
set terms_version = '2026-12-15'
where id = 1;

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
values
  ('00000000-0000-0000-0000-000000147001', 'owner147@example.test', now(),
   '{"full_name":"Owner 147","country":"Angola","currency":"AOA","terms_accepted":true,"age_confirmed":true}'::jsonb),
  ('00000000-0000-0000-0000-000000147002', 'other147@example.test', now(),
   '{"full_name":"Other 147","country":"Angola","currency":"AOA","terms_accepted":true,"age_confirmed":true}'::jsonb)
on conflict (id) do nothing;

update public.profiles
set created_at = now() - interval '11 minutes',
    terms_accepted_at = null,
    age_confirmed_at = null
where id::text like '00000000-0000-0000-0000-000000147%';

insert into public.stores
  (id, owner_id, name, slug, description, country, status, ad_limit, daily_start_cap, subscription_amount_usd)
values
  ('00000000-0000-0000-0000-0000000147a1', '00000000-0000-0000-0000-000000147001',
   'Loja 147', 'loja-147', 'Loja do teste de contas e termos.', 'Angola', 'active', 100, 1000, 25)
on conflict (id) do nothing;

insert into public.store_members (store_id, user_id, role)
values ('00000000-0000-0000-0000-0000000147a1', '00000000-0000-0000-0000-000000147001', 'owner')
on conflict do nothing;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000147001', false);

do $$
declare
  v_blocked boolean := false;
begin
  begin
    perform public.accept_legal_terms('2025-01-01', true);
  exception when others then
    v_blocked := true;
  end;
  if not v_blocked then
    raise exception 'uma versão antiga dos termos foi aceite';
  end if;

  perform public.accept_legal_terms('2026-12-15', true);
  assert (select terms_version from public.profiles where id = '00000000-0000-0000-0000-000000147001') = '2026-12-15',
    'a versão aceite não foi registada';
  assert (select terms_accepted_at from public.profiles where id = '00000000-0000-0000-0000-000000147001') is not null,
    'a hora do aceite não foi registada';
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000147002', false);
do $$
declare
  v_blocked boolean := false;
begin
  begin
    perform public.store_submit_payout_account(
      '00000000-0000-0000-0000-0000000147a1', 'Banco Invasor', 'Invasor',
      'Angola', 'AOA', 'AO06000000000000000000147');
  exception when others then
    v_blocked := true;
  end;
  if not v_blocked then
    raise exception 'um não proprietário alterou a conta de recebimento';
  end if;
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000147001', false);
select public.store_submit_payout_account(
  '00000000-0000-0000-0000-0000000147a1', 'Banco 147', 'Owner 147',
  'Angola', 'AOA', 'AO06000000000000000000147');

do $$
begin
  assert (select status from public.store_payout_accounts where store_id = '00000000-0000-0000-0000-0000000147a1') = 'submitted',
    'o proprietário não conseguiu submeter a conta';
  assert not has_function_privilege('anon', 'public.admin_store_declarations(text)', 'EXECUTE'),
    'anon pode listar declarações';
  assert not has_function_privilege('anon', 'public.admin_fund_store_clients(uuid,numeric,text,text)', 'EXECUTE'),
    'anon pode financiar cofres';
  assert not has_function_privilege('anon', 'public.admin_pay_store_declaration(uuid,text,date)', 'EXECUTE'),
    'anon pode pagar declarações';
end $$;

rollback;

select 'TikTok CashPay 147 CONTAS E TERMOS: OK' as resultado;
