-- 065: todas as moedas publicadas têm as contas financeiras necessárias.

\set ON_ERROR_STOP on

do $$
declare
  v_missing integer;
begin
  select count(*)
  into v_missing
  from public.currency_rates c
  cross join (
    values
      ('platform_profit'),
      ('payment_reserve'),
      ('platform_revenue'),
      ('platform_expense'),
      ('user_wallet_liability')
  ) as v(code)
  where not exists (
    select 1
    from public.financial_accounts a
    where a.code = v.code
      and a.currency = c.currency
      and a.is_active
  );

  assert v_missing = 0, 'faltam contas financeiras para moedas publicadas';
  assert exists (
    select 1 from public.financial_accounts
    where code = 'user_wallet_liability' and currency = 'GBP' and is_active
  ), 'GBP deve ter conta de passivo';
  assert exists (
    select 1 from public.financial_accounts
    where code = 'payment_reserve' and currency = 'NGN' and is_active
  ), 'NGN deve ter reserva';
end
$$;

select 'TikTok CashPay 065 CONTAS POR MOEDA: OK' as resultado;
