-- 067: RPCs de equipa exigem aal2, não apenas o gate visual.

\set ON_ERROR_STOP on

insert into auth.users (id, email, raw_user_meta_data) values
  ('99999999-9999-9999-9999-999999999999', 'mfa-admin@test.ao',
   '{"full_name":"MFA Admin","country":"Reino Unido","currency":"GBP"}')
on conflict (id) do nothing;

insert into public.user_roles (user_id, role)
values ('99999999-9999-9999-9999-999999999999', 'admin')
on conflict (user_id, role) do nothing;

select set_config('request.jwt.claim.sub', '99999999-9999-9999-9999-999999999999', false);
select set_config('request.jwt.claims', '{"sub":"99999999-9999-9999-9999-999999999999","role":"authenticated","aal":"aal1"}', false);
set role authenticated;

do $$
begin
  assert not public.has_mfa(), 'sessão aal1 não tem MFA';
  assert not public.is_admin(), 'admin em aal1 fica bloqueado';
  assert not public.can_finance(), 'financeiro em aal1 fica bloqueado';
  begin
    perform public.admin_kyc_queue();
    assert false, 'RPC administrativa deve falhar em aal1';
  exception when others then
    null;
  end;
end
$$;

reset role;

select set_config('request.jwt.claims', '{"sub":"99999999-9999-9999-9999-999999999999","role":"authenticated","aal":"aal2"}', false);
set role authenticated;

do $$
begin
  assert public.has_mfa(), 'sessão aal2 tem MFA';
  assert public.is_admin(), 'admin em aal2 entra';
  assert public.can_finance(), 'financeiro em aal2 entra';
  perform public.admin_kyc_queue();
end
$$;

reset role;

select 'TikTok CashPay 067 MFA SERVER: OK' as resultado;
