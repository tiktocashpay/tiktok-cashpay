-- 136: aporte de capital e transferência para a reserva, com rollback.
\set ON_ERROR_STOP on

begin;

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
values (
  '00000000-0000-0000-0000-000000001360',
  'capital-finance@example.test',
  now(),
  '{"full_name":"Capital Finance","country":"Angola","currency":"AOA","terms_accepted":true,"age_confirmed":true}'::jsonb
)
on conflict (id) do nothing;

insert into public.user_roles (user_id, role)
values ('00000000-0000-0000-0000-000000001360', 'finance')
on conflict (user_id, role) do nothing;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000001360', false);
select set_config('request.jwt.claims', '{"aal":"aal2","sub":"00000000-0000-0000-0000-000000001360"}', false);

do $$
declare
  v_before numeric;
  v_after numeric;
  v_profit_before numeric;
  v_profit_after numeric;
begin
  select public._account_balance(id) into v_before
  from public.financial_accounts where code = 'payment_reserve' and currency = 'AOA';
  select public._account_balance(id) into v_profit_before
  from public.financial_accounts where code = 'platform_profit' and currency = 'AOA';

  perform public.admin_record_capital_contribution(
    123.45, 'AOA', 'TESTE 136', 'Aporte de teste com rollback');
  perform public.admin_transfer_to_reserve(123.45, 'Teste 136', 'AOA');

  select public._account_balance(id) into v_after
  from public.financial_accounts where code = 'payment_reserve' and currency = 'AOA';
  select public._account_balance(id) into v_profit_after
  from public.financial_accounts where code = 'platform_profit' and currency = 'AOA';

  assert v_after = v_before + 123.45, 'reserva não recebeu o aporte';
  assert v_profit_after = v_profit_before, 'lucro devia voltar ao valor inicial';
  assert exists (
    select 1 from public.capital_contributions
    where reference = 'TESTE 136' and amount = 123.45 and currency = 'AOA'
  ), 'aporte não registado';
end $$;

rollback;

select 'TikTok CashPay 136 APORTES DE CAPITAL: OK' as resultado;
