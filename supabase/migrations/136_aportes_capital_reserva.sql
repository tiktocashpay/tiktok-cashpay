-- 136: aportes de capital dos proprietários para financiar a reserva.
-- O capital não é receita: entra no cofre de lucro com contrapartida
-- numa conta de capital, e só depois é transferido para a reserva.

alter table public.financial_accounts drop constraint if exists financial_accounts_kind_check;
alter table public.financial_accounts
  add constraint financial_accounts_kind_check
  check (kind in ('vault', 'revenue', 'expense', 'clearing', 'liability', 'equity'));

alter table public.financial_transactions drop constraint if exists financial_transactions_kind_check;
alter table public.financial_transactions
  add constraint financial_transactions_kind_check
  check (kind in (
    'subscription_confirmed', 'reserve_transfer', 'obligation_paid', 'adjustment',
    'company_revenue', 'purchase_confirmed', 'user_earning', 'withdrawal_paid',
    'capital_contribution'
  ));

insert into public.financial_accounts (code, name, kind, currency)
select 'owner_capital', 'Capital dos proprietários', 'equity', c.currency
from (select distinct currency from public.financial_accounts) c
on conflict (code, currency) do nothing;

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
    ('user_wallet_liability', 'Saldo devido a utilizadores', 'liability', new.currency),
    ('owner_capital', 'Capital dos proprietários', 'equity', new.currency)
  on conflict (code, currency) do nothing;
  return new;
end;
$$;

create table if not exists public.capital_contributions (
  id uuid primary key default gen_random_uuid(),
  amount numeric(14, 2) not null check (amount > 0),
  currency text not null,
  reference text not null,
  notes text not null default '',
  contributed_at date not null default current_date,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists capital_contributions_currency_idx
  on public.capital_contributions (currency, contributed_at desc);

alter table public.capital_contributions enable row level security;

drop policy if exists capital_contributions_select on public.capital_contributions;
create policy capital_contributions_select on public.capital_contributions
  for select to authenticated
  using (public.can_finance(auth.uid()));

revoke insert, update, delete on public.capital_contributions from anon, authenticated;
grant select on public.capital_contributions to authenticated;

create or replace function public.admin_record_capital_contribution(
  p_amount numeric,
  p_currency text,
  p_reference text,
  p_notes text default ''
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_currency text := upper(trim(coalesce(p_currency, '')));
  v_id uuid;
begin
  if not public.can_finance(auth.uid()) then
    raise exception 'Sem permissão financeira.' using errcode = '42501';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'Indique um valor positivo.' using errcode = 'P0001';
  end if;
  if length(v_currency) < 2 then
    raise exception 'Indique a moeda.' using errcode = 'P0001';
  end if;
  if length(trim(coalesce(p_reference, ''))) < 3 then
    raise exception 'Indique a referência do aporte.' using errcode = 'P0001';
  end if;
  if not exists (
    select 1 from public.financial_accounts
    where code = 'platform_profit' and currency = v_currency and is_active
  ) then
    raise exception 'Moeda sem cofres financeiros: %.', v_currency using errcode = 'P0001';
  end if;

  insert into public.capital_contributions
    (amount, currency, reference, notes, created_by)
  values
    (round(p_amount, 2), v_currency, trim(p_reference), trim(coalesce(p_notes, '')), auth.uid())
  returning id into v_id;

  perform public._post_financial_transaction(
    'capital_contribution',
    'capital_contributions',
    v_id,
    'Aporte de capital: ' || trim(p_reference),
    v_currency,
    'capital_contribution:' || v_id::text,
    'platform_profit',
    'owner_capital',
    round(p_amount, 2)
  );

  perform public.write_audit(
    'finance.capital_contribution',
    'capital_contributions',
    v_id,
    trim(p_reference),
    null,
    jsonb_build_object('amount', round(p_amount, 2), 'currency', v_currency, 'notes', trim(coalesce(p_notes, '')))
  );

  return v_id;
end;
$$;

revoke all on function public.admin_record_capital_contribution(numeric, text, text, text) from public, anon;
grant execute on function public.admin_record_capital_contribution(numeric, text, text, text) to authenticated;

notify pgrst, 'reload schema';
