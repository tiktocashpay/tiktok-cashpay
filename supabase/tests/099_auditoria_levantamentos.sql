-- 099: auditoria do endurecimento dos levantamentos.
\set ON_ERROR_STOP on

begin;

select set_config('request.jwt.claims', '{"aal":"aal2"}', false);

do $$
begin
  assert not has_function_privilege('anon', 'public.request_user_withdrawal(numeric, text, text)', 'EXECUTE'),
    'anon pede levantamentos';
  assert not has_function_privilege('anon', 'public.admin_pay_user_withdrawal(uuid, text, text)', 'EXECUTE'),
    'anon paga levantamentos';
  assert not has_function_privilege('anon', 'public.admin_review_user_withdrawal(uuid, text, text)', 'EXECUTE'),
    'anon revê levantamentos';
end $$;

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
values
  ('00000000-0000-0000-0000-000000000501', 'lev-admin@example.test', now(),
   '{"full_name":"Lev Admin","country":"Angola","currency":"CVE","terms_accepted":true,"age_confirmed":true}'::jsonb),
  ('00000000-0000-0000-0000-000000000502', 'lev-a@example.test', now(),
   '{"full_name":"Lev A","country":"Angola","currency":"CVE","terms_accepted":true,"age_confirmed":true}'::jsonb),
  ('00000000-0000-0000-0000-000000000503', 'lev-b@example.test', now(),
   '{"full_name":"Lev B","country":"Angola","currency":"CVE","terms_accepted":true,"age_confirmed":true}'::jsonb),
  ('00000000-0000-0000-0000-000000000504', 'lev-sem-kyc@example.test', now(),
   '{"full_name":"Lev Sem KYC","country":"Angola","currency":"CVE","terms_accepted":true,"age_confirmed":true}'::jsonb)
on conflict (id) do nothing;

update public.profiles
set created_at = now() - interval '11 minutes',
    terms_accepted_at = now(),
    age_confirmed_at = now(),
    kyc_status = case when id = '00000000-0000-0000-0000-000000000504' then 'unverified' else 'verified' end
where id in (
  '00000000-0000-0000-0000-000000000501',
  '00000000-0000-0000-0000-000000000502',
  '00000000-0000-0000-0000-000000000503',
  '00000000-0000-0000-0000-000000000504'
);

insert into public.user_roles (user_id, role)
values ('00000000-0000-0000-0000-000000000501', 'admin');

insert into public.user_earnings (user_id, amount, currency, status, description)
values
  ('00000000-0000-0000-0000-000000000502', 100, 'CVE', 'approved', 'Ganho de teste A'),
  ('00000000-0000-0000-0000-000000000503', 50, 'CVE', 'approved', 'Ganho de teste B'),
  ('00000000-0000-0000-0000-000000000504', 10, 'CVE', 'approved', 'Ganho de teste sem KYC');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000504', false);
do $$
declare
  v_blocked boolean := false;
begin
  begin
    perform public.request_user_withdrawal(10, 'Transferência bancária', 'AO06000000000000000000504');
  exception when others then
    v_blocked := true;
  end;
  if not v_blocked then raise exception 'pedido sem KYC foi aceite'; end if;
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000502', false);
do $$
declare
  v_id uuid;
  v_withdrawal public.user_withdrawals;
begin
  v_id := public.request_user_withdrawal(50.126, 'Transferência bancária', 'AO06000000000000000000502');
  select * into v_withdrawal from public.user_withdrawals where id = v_id;
  if v_withdrawal.amount <> 50.13 then raise exception 'valor não foi arredondado: %', v_withdrawal.amount; end if;
  perform set_config('test.withdrawal_a', v_id::text, false);
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000503', false);
do $$
declare
  v_id uuid;
begin
  v_id := public.request_user_withdrawal(50, 'Transferência bancária', 'AO06000000000000000000503');
  perform set_config('test.withdrawal_b', v_id::text, false);
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000501', false);
do $$
declare
  v_blocked boolean := false;
begin
  perform public.admin_review_user_withdrawal(
    current_setting('test.withdrawal_a')::uuid, 'approved', 'Aprovado no teste 099.');

  begin
    perform public.admin_pay_user_withdrawal(
      current_setting('test.withdrawal_a')::uuid, 'TRF-A-099', 'Sem reserva.');
  exception when others then
    v_blocked := true;
  end;
  if not v_blocked then raise exception 'pagamento sem reserva foi aceite'; end if;

  perform public.admin_record_company_revenue(
    'Empresa 099', 200, 'CVE', 'REF-099', 'Receita para financiar a reserva.');
  perform public.admin_transfer_to_reserve(200, 'Reserva do teste 099.', 'CVE');

  perform public.admin_pay_user_withdrawal(
    current_setting('test.withdrawal_a')::uuid, 'TRF-A-099', 'Pago no teste 099.');
end $$;

do $$
declare
  v_withdrawal public.user_withdrawals;
begin
  select * into v_withdrawal from public.user_withdrawals
  where id = current_setting('test.withdrawal_a')::uuid;
  if v_withdrawal.status <> 'paid' then raise exception 'levantamento A não ficou pago'; end if;
  if v_withdrawal.payment_reference <> 'TRF-A-099' then raise exception 'referência A não guardada'; end if;
end $$;

-- O saldo do utilizador foi reduzido depois do pedido: não pode ser pago.
delete from public.user_earnings
where user_id = '00000000-0000-0000-0000-000000000503';

do $$
declare
  v_blocked boolean := false;
begin
  perform public.admin_review_user_withdrawal(
    current_setting('test.withdrawal_b')::uuid, 'approved', 'Aprovado para testar saldo.');

  begin
    perform public.admin_pay_user_withdrawal(
      current_setting('test.withdrawal_b')::uuid, 'TRF-B-099', 'Saldo removido.');
  exception when others then
    v_blocked := true;
  end;
  if not v_blocked then raise exception 'pagamento sem saldo aprovado foi aceite'; end if;
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000501', false);
do $$
declare
  v_blocked boolean := false;
begin
  begin
    perform public.admin_pay_user_withdrawal(
      current_setting('test.withdrawal_a')::uuid, 'TRF-A-099', 'Repetição.');
  exception when others then
    v_blocked := true;
  end;
  if not v_blocked then raise exception 'pagamento repetido foi aceite'; end if;
end $$;

rollback;
