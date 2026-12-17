-- 065: garante contas financeiras para todas as moedas publicadas.
-- Sem estas contas, conclusões e levantamentos em GBP/NGN/KES/etc. falham
-- com "Conta financeira inexistente", apesar de a moeda estar disponível no registo.

create or replace function public.seed_currency_financial_accounts()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.financial_accounts (code, name, kind, currency)
  values
    ('platform_profit', 'Lucro da plataforma', 'vault', new.currency),
    ('payment_reserve', 'Reserva para pagamentos', 'vault', new.currency),
    ('platform_revenue', 'Receita da plataforma', 'revenue', new.currency),
    ('platform_expense', 'Despesas da plataforma', 'expense', new.currency),
    ('user_wallet_liability', 'Saldo devido a utilizadores', 'liability', new.currency)
  on conflict (code, currency) do nothing;
  return new;
end;
$$;

insert into public.financial_accounts (code, name, kind, currency)
select v.code, v.name, v.kind, c.currency
from (
  values
    ('platform_profit', 'Lucro da plataforma', 'vault'),
    ('payment_reserve', 'Reserva para pagamentos', 'vault'),
    ('platform_revenue', 'Receita da plataforma', 'revenue'),
    ('platform_expense', 'Despesas da plataforma', 'expense'),
    ('user_wallet_liability', 'Saldo devido a utilizadores', 'liability')
) as v(code, name, kind)
cross join (select distinct currency from public.currency_rates) as c
on conflict (code, currency) do nothing;

drop trigger if exists seed_currency_financial_accounts on public.currency_rates;
create trigger seed_currency_financial_accounts
  after insert or update of currency on public.currency_rates
  for each row execute function public.seed_currency_financial_accounts();

notify pgrst, 'reload schema';
