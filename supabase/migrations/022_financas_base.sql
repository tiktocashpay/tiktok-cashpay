-- TikTok CashPay — 022 — Fundação financeira
-- Dois cofres separados, razão de lançamentos imutável e obrigações por loja.
-- Os saldos são sempre derivados de lançamentos; não são editáveis à mão.

-- Contas --------------------------------------------------------------------

create table if not exists public.financial_accounts (
  id uuid primary key default gen_random_uuid(),
  code text not null,
  name text not null,
  kind text not null check (kind in ('vault', 'revenue', 'expense', 'clearing')),
  currency text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (code, currency)
);

insert into public.financial_accounts (code, name, kind, currency)
values
  ('platform_profit', 'Lucro da plataforma', 'vault', 'USD'),
  ('payment_reserve', 'Reserva para pagamentos', 'vault', 'USD'),
  ('platform_revenue', 'Receita de assinaturas', 'revenue', 'USD'),
  ('platform_expense', 'Despesas da plataforma', 'expense', 'USD')
on conflict (code, currency) do nothing;

-- Transações e lançamentos --------------------------------------------------

create table if not exists public.financial_transactions (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in (
    'subscription_confirmed', 'reserve_transfer', 'obligation_paid', 'adjustment'
  )),
  reference_type text,
  reference_id uuid,
  description text not null default '',
  currency text not null,
  created_by uuid references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  idempotency_key text unique
);

create index if not exists financial_transactions_created_idx
  on public.financial_transactions (created_at desc);

create table if not exists public.financial_ledger_entries (
  id uuid primary key default gen_random_uuid(),
  transaction_id uuid not null references public.financial_transactions (id) on delete restrict,
  account_id uuid not null references public.financial_accounts (id) on delete restrict,
  direction text not null check (direction in ('debit', 'credit')),
  amount numeric(14, 2) not null check (amount > 0),
  currency text not null,
  created_at timestamptz not null default now(),
  unique (transaction_id, account_id, direction)
);

create index if not exists financial_entries_transaction_idx
  on public.financial_ledger_entries (transaction_id);
create index if not exists financial_entries_account_idx
  on public.financial_ledger_entries (account_id, created_at desc);

-- Obrigações financeiras das lojas ------------------------------------------

create table if not exists public.store_financial_obligations (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores (id) on delete cascade,
  kind text not null check (kind in ('user_payout', 'platform_fee', 'adjustment')),
  amount numeric(14, 2) not null check (amount > 0),
  currency text not null default 'AOA',
  status text not null default 'pending' check (status in ('pending', 'approved', 'paid', 'cancelled')),
  due_date date,
  description text not null,
  source_type text,
  source_id uuid,
  created_by uuid references public.profiles (id) on delete set null,
  approved_by uuid references public.profiles (id) on delete set null,
  paid_at timestamptz,
  payment_reference text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists store_obligations_store_idx
  on public.store_financial_obligations (store_id, status, due_date);
create index if not exists store_obligations_status_idx
  on public.store_financial_obligations (status, created_at desc);

drop trigger if exists set_updated_at on public.store_financial_obligations;
create trigger set_updated_at
  before update on public.store_financial_obligations
  for each row execute function public.set_updated_at();

-- Integridade do razão -------------------------------------------------------

create or replace function public.assert_financial_transaction_balanced()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_transaction uuid := coalesce(new.transaction_id, old.transaction_id);
  v_sum numeric;
begin
  select coalesce(sum(case when direction = 'debit' then amount else -amount end), 0)
  into v_sum
  from public.financial_ledger_entries
  where transaction_id = v_transaction;

  if v_sum <> 0 then
    raise exception 'Lançamento financeiro desequilibrado (%).', v_sum using errcode = 'P0001';
  end if;
  return null;
end;
$$;

create or replace function public.prevent_financial_mutation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  raise exception 'Lançamentos financeiros são imutáveis.' using errcode = 'P0001';
end;
$$;

drop trigger if exists financial_entries_balanced on public.financial_ledger_entries;
create constraint trigger financial_entries_balanced
  after insert or update or delete on public.financial_ledger_entries
  deferrable initially deferred
  for each row execute function public.assert_financial_transaction_balanced();

drop trigger if exists financial_entries_immutable on public.financial_ledger_entries;
create trigger financial_entries_immutable
  before update or delete on public.financial_ledger_entries
  for each row execute function public.prevent_financial_mutation();

drop trigger if exists financial_transactions_immutable on public.financial_transactions;
create trigger financial_transactions_immutable
  before update or delete on public.financial_transactions
  for each row execute function public.prevent_financial_mutation();

-- RPC interna de lançamento --------------------------------------------------

create or replace function public._post_financial_transaction(
  p_kind text,
  p_reference_type text,
  p_reference_id uuid,
  p_description text,
  p_currency text,
  p_idempotency_key text,
  p_debit_code text,
  p_credit_code text,
  p_amount numeric
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_transaction uuid;
  v_debit uuid;
  v_credit uuid;
begin
  if p_amount is null or p_amount <= 0 then
    raise exception 'Valor financeiro inválido.' using errcode = 'P0001';
  end if;

  select id into v_debit
  from public.financial_accounts
  where code = p_debit_code and currency = p_currency and is_active;
  select id into v_credit
  from public.financial_accounts
  where code = p_credit_code and currency = p_currency and is_active;
  if v_debit is null or v_credit is null then
    raise exception 'Conta financeira inexistente para %.', p_currency using errcode = 'P0001';
  end if;

  insert into public.financial_transactions
    (kind, reference_type, reference_id, description, currency, created_by, idempotency_key)
  values
    (p_kind, p_reference_type, p_reference_id, coalesce(p_description, ''), p_currency, auth.uid(), p_idempotency_key)
  on conflict (idempotency_key) do nothing
  returning id into v_transaction;

  if v_transaction is null then
    return null;
  end if;

  insert into public.financial_ledger_entries
    (transaction_id, account_id, direction, amount, currency)
  values
    (v_transaction, v_debit, 'debit', p_amount, p_currency),
    (v_transaction, v_credit, 'credit', p_amount, p_currency);

  return v_transaction;
end;
$$;

revoke all on function public._post_financial_transaction(text, text, uuid, text, text, text, text, text, numeric) from public;

create or replace function public._account_balance(p_account_id uuid)
returns numeric
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(sum(case when direction = 'debit' then amount else -amount end), 0)
  from public.financial_ledger_entries
  where account_id = p_account_id;
$$;

revoke all on function public._account_balance(uuid) from public;
revoke all on function public.assert_financial_transaction_balanced() from public;
revoke all on function public.prevent_financial_mutation() from public;

-- Receita de assinatura confirmada ------------------------------------------

create or replace function public.post_subscription_revenue()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'confirmed' and (tg_op = 'INSERT' or old.status is distinct from 'confirmed') then
    perform public._post_financial_transaction(
      'subscription_confirmed',
      'store_join_payments',
      new.id,
      'Assinatura semestral confirmada',
      'USD',
      'join_payment:' || new.id::text || ':revenue',
      'platform_profit',
      'platform_revenue',
      new.amount_usd
    );
  end if;
  return new;
end;
$$;

drop trigger if exists post_subscription_revenue on public.store_join_payments;
create trigger post_subscription_revenue
  after insert or update of status on public.store_join_payments
  for each row execute function public.post_subscription_revenue();

revoke all on function public.post_subscription_revenue() from public;

-- Backfill de assinaturas já confirmadas.
do $$
declare
  v_payment record;
begin
  for v_payment in
    select id, amount_usd from public.store_join_payments where status = 'confirmed'
  loop
    perform public._post_financial_transaction(
      'subscription_confirmed',
      'store_join_payments',
      v_payment.id,
      'Assinatura semestral confirmada',
      'USD',
      'join_payment:' || v_payment.id::text || ':revenue',
      'platform_profit',
      'platform_revenue',
      v_payment.amount_usd
    );
  end loop;
end
$$;

-- RLS -----------------------------------------------------------------------

alter table public.financial_accounts enable row level security;
alter table public.financial_transactions enable row level security;
alter table public.financial_ledger_entries enable row level security;
alter table public.store_financial_obligations enable row level security;

drop policy if exists financial_accounts_finance on public.financial_accounts;
create policy financial_accounts_finance on public.financial_accounts
  for select to authenticated
  using (public.can_finance(auth.uid()));

drop policy if exists financial_transactions_finance on public.financial_transactions;
create policy financial_transactions_finance on public.financial_transactions
  for select to authenticated
  using (public.can_finance(auth.uid()));

drop policy if exists financial_entries_finance on public.financial_ledger_entries;
create policy financial_entries_finance on public.financial_ledger_entries
  for select to authenticated
  using (public.can_finance(auth.uid()));

drop policy if exists store_obligations_scope on public.store_financial_obligations;
create policy store_obligations_scope on public.store_financial_obligations
  for select to authenticated
  using (public.can_finance(auth.uid()) or public.is_store_member(store_id, auth.uid()));

revoke all on public.financial_accounts from anon, authenticated;
revoke all on public.financial_transactions from anon, authenticated;
revoke all on public.financial_ledger_entries from anon, authenticated;
revoke all on public.store_financial_obligations from anon, authenticated;

grant select on public.financial_accounts to authenticated;
grant select on public.financial_transactions to authenticated;
grant select on public.financial_ledger_entries to authenticated;
grant select on public.store_financial_obligations to authenticated;

-- Resumo financeiro do admin -------------------------------------------------

create or replace function public.admin_finance_summary()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.can_finance(auth.uid()) then
    raise exception 'Sem permissão financeira.' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'vaults', coalesce((
      select jsonb_agg(jsonb_build_object(
        'code', a.code,
        'name', a.name,
        'currency', a.currency,
        'balance', public._account_balance(a.id)
      ) order by a.code)
      from public.financial_accounts a
      where a.kind = 'vault' and a.is_active
    ), '[]'::jsonb),
    'subscriptions', jsonb_build_object(
      'confirmed_count', (select count(*) from public.store_join_payments where status = 'confirmed'),
      'confirmed_usd', (select coalesce(sum(amount_usd), 0) from public.store_join_payments where status = 'confirmed')
    ),
    'stores', coalesce((
      select jsonb_agg(jsonb_build_object(
        'store_id', s.id,
        'store_name', s.name,
        'status', s.status::text,
        'sales', coalesce((
          select jsonb_agg(jsonb_build_object(
            'currency', x.currency,
            'confirmed_total', x.confirmed_total,
            'confirmed_count', x.confirmed_count
          ) order by x.currency)
          from (
            select currency, sum(amount) as confirmed_total, count(*) as confirmed_count
            from public.store_sales
            where store_id = s.id and status = 'confirmed'
            group by currency
          ) x
        ), '[]'::jsonb),
        'obligations', coalesce((
          select jsonb_agg(jsonb_build_object(
            'currency', x.currency,
            'pending_total', x.pending_total,
            'paid_total', x.paid_total,
            'pending_count', x.pending_count,
            'paid_count', x.paid_count
          ) order by x.currency)
          from (
            select
              currency,
              sum(case when status in ('pending', 'approved') then amount else 0 end) as pending_total,
              sum(case when status = 'paid' then amount else 0 end) as paid_total,
              count(*) filter (where status in ('pending', 'approved')) as pending_count,
              count(*) filter (where status = 'paid') as paid_count
            from public.store_financial_obligations
            where store_id = s.id
            group by currency
          ) x
        ), '[]'::jsonb),
        'subscription_confirmed_usd', coalesce((
          select sum(amount_usd) from public.store_join_payments
          where store_id = s.id and status = 'confirmed'
        ), 0)
      ) order by s.name)
      from public.stores s
    ), '[]'::jsonb),
    'movements', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', t.id,
        'kind', t.kind,
        'description', t.description,
        'reference_type', t.reference_type,
        'reference_id', t.reference_id,
        'currency', t.currency,
        'amount', (
          select max(e.amount) from public.financial_ledger_entries e
          where e.transaction_id = t.id and e.direction = 'debit'
        ),
        'debit_account', (
          select a.name from public.financial_ledger_entries e
          join public.financial_accounts a on a.id = e.account_id
          where e.transaction_id = t.id and e.direction = 'debit'
          limit 1
        ),
        'credit_account', (
          select a.name from public.financial_ledger_entries e
          join public.financial_accounts a on a.id = e.account_id
          where e.transaction_id = t.id and e.direction = 'credit'
          limit 1
        ),
        'created_at', t.created_at,
        'created_by_name', p.full_name
      ) order by t.created_at desc)
      from (
        select * from public.financial_transactions
        order by created_at desc
        limit 50
      ) t
      left join public.profiles p on p.id = t.created_by
    ), '[]'::jsonb),
    'obligations', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', o.id,
        'store_id', o.store_id,
        'store_name', s.name,
        'kind', o.kind,
        'amount', o.amount,
        'currency', o.currency,
        'status', o.status,
        'due_date', o.due_date,
        'description', o.description,
        'payment_reference', o.payment_reference,
        'created_at', o.created_at,
        'paid_at', o.paid_at
      ) order by o.created_at desc)
      from (
        select * from public.store_financial_obligations
        order by created_at desc
        limit 50
      ) o
      join public.stores s on s.id = o.store_id
    ), '[]'::jsonb)
  );
end;
$$;

grant execute on function public.admin_finance_summary() to authenticated;

-- Transferência entre cofres -------------------------------------------------

create or replace function public.admin_transfer_to_reserve(
  p_amount numeric,
  p_reason text,
  p_currency text default 'USD'
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profit public.financial_accounts;
  v_transaction uuid;
begin
  if not public.can_finance(auth.uid()) then
    raise exception 'Sem permissão financeira.' using errcode = '42501';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'Indique um valor positivo.' using errcode = 'P0001';
  end if;
  if length(trim(coalesce(p_reason, ''))) < 3 then
    raise exception 'Indique o motivo da transferência.' using errcode = 'P0001';
  end if;

  select * into v_profit
  from public.financial_accounts
  where code = 'platform_profit' and currency = p_currency and is_active;
  if v_profit.id is null then
    raise exception 'Cofre de lucro inexistente para %.', p_currency using errcode = 'P0001';
  end if;
  if public._account_balance(v_profit.id) < p_amount then
    raise exception 'Saldo insuficiente no cofre de lucro.' using errcode = 'P0001';
  end if;

  v_transaction := public._post_financial_transaction(
    'reserve_transfer',
    'manual',
    null,
    trim(p_reason),
    p_currency,
    'reserve_transfer:' || gen_random_uuid()::text,
    'payment_reserve',
    'platform_profit',
    p_amount
  );

  perform public.write_audit(
    'finance.reserve_transfer',
    'financial_transactions',
    v_transaction,
    trim(p_reason),
    null,
    jsonb_build_object('amount', p_amount, 'currency', p_currency)
  );
end;
$$;

grant execute on function public.admin_transfer_to_reserve(numeric, text, text) to authenticated;

-- Obrigações por loja --------------------------------------------------------

create or replace function public.admin_create_store_obligation(
  p_store_id uuid,
  p_kind text,
  p_amount numeric,
  p_currency text,
  p_due_date date,
  p_description text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_store public.stores;
  v_id uuid;
begin
  if not public.can_finance(auth.uid()) then
    raise exception 'Sem permissão financeira.' using errcode = '42501';
  end if;
  if p_kind not in ('user_payout', 'platform_fee', 'adjustment') then
    raise exception 'Tipo de obrigação inválido.' using errcode = 'P0001';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'Indique um valor positivo.' using errcode = 'P0001';
  end if;
  if length(trim(coalesce(p_description, ''))) < 3 then
    raise exception 'Descreva a obrigação.' using errcode = 'P0001';
  end if;

  select * into v_store from public.stores where id = p_store_id;
  if v_store.id is null then
    raise exception 'Loja não encontrada.' using errcode = 'P0001';
  end if;

  insert into public.store_financial_obligations
    (store_id, kind, amount, currency, due_date, description, created_by)
  values
    (p_store_id, p_kind, p_amount, coalesce(nullif(trim(p_currency), ''), 'AOA'), p_due_date, trim(p_description), auth.uid())
  returning id into v_id;

  perform public.write_audit(
    'finance.obligation_created',
    'store_financial_obligations',
    v_id,
    trim(p_description),
    null,
    jsonb_build_object('store_id', p_store_id, 'kind', p_kind, 'amount', p_amount, 'currency', p_currency)
  );
  return v_id;
end;
$$;

grant execute on function public.admin_create_store_obligation(uuid, text, numeric, text, date, text) to authenticated;

create or replace function public.admin_set_store_obligation_status(
  p_id uuid,
  p_status text,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_obligation public.store_financial_obligations;
begin
  if not public.can_finance(auth.uid()) then
    raise exception 'Sem permissão financeira.' using errcode = '42501';
  end if;
  if p_status not in ('pending', 'approved', 'paid', 'cancelled') then
    raise exception 'Estado inválido.' using errcode = 'P0001';
  end if;
  if length(trim(coalesce(p_reason, ''))) < 3 then
    raise exception 'Indique o motivo da alteração.' using errcode = 'P0001';
  end if;

  select * into v_obligation
  from public.store_financial_obligations
  where id = p_id
  for update;
  if v_obligation.id is null then
    raise exception 'Obrigação não encontrada.' using errcode = 'P0001';
  end if;
  if p_status = 'approved' and v_obligation.status <> 'pending' then
    raise exception 'Só uma obrigação pendente pode ser aprovada.' using errcode = 'P0001';
  end if;
  if p_status = 'paid' and v_obligation.status not in ('approved', 'paid') then
    raise exception 'A obrigação tem de ser aprovada antes de ser paga.' using errcode = 'P0001';
  end if;
  if p_status = 'cancelled' and v_obligation.status not in ('pending', 'approved') then
    raise exception 'Só uma obrigação pendente ou aprovada pode ser cancelada.' using errcode = 'P0001';
  end if;

  update public.store_financial_obligations
  set status = p_status,
      approved_by = case when p_status = 'approved' then auth.uid() else approved_by end,
      paid_at = case when p_status = 'paid' then now() else paid_at end
  where id = p_id;

  perform public.write_audit(
    'finance.obligation_' || p_status,
    'store_financial_obligations',
    p_id,
    trim(p_reason),
    jsonb_build_object('status', v_obligation.status),
    jsonb_build_object('status', p_status)
  );
end;
$$;

grant execute on function public.admin_set_store_obligation_status(uuid, text, text) to authenticated;

-- Finanças da loja -----------------------------------------------------------

create or replace function public.store_finance(p_store_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_store public.stores;
begin
  if not (public.is_store_member(p_store_id, auth.uid()) or public.can_finance(auth.uid())) then
    raise exception 'Sem permissão para esta loja.' using errcode = '42501';
  end if;

  select * into v_store from public.stores where id = p_store_id;
  if v_store.id is null then
    raise exception 'Loja não encontrada.' using errcode = 'P0001';
  end if;

  return jsonb_build_object(
    'store_id', v_store.id,
    'store_name', v_store.name,
    'status', v_store.status::text,
    'sales', coalesce((
      select jsonb_agg(jsonb_build_object(
        'currency', x.currency,
        'confirmed_total', x.confirmed_total,
        'confirmed_count', x.confirmed_count
      ) order by x.currency)
      from (
        select currency, sum(amount) as confirmed_total, count(*) as confirmed_count
        from public.store_sales
        where store_id = v_store.id and status = 'confirmed'
        group by currency
      ) x
    ), '[]'::jsonb),
    'subscriptions', jsonb_build_object(
      'confirmed_count', (
        select count(*) from public.store_join_payments
        where store_id = v_store.id and status = 'confirmed'
      ),
      'confirmed_usd', (
        select coalesce(sum(amount_usd), 0) from public.store_join_payments
        where store_id = v_store.id and status = 'confirmed'
      ),
      'payments', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', j.id,
          'amount_usd', j.amount_usd,
          'currency', j.currency,
          'reference', j.reference,
          'paid_on', j.paid_on,
          'status', j.status::text,
          'period_start', j.period_start,
          'period_end', j.period_end,
          'created_at', j.created_at
        ) order by j.created_at desc)
        from public.store_join_payments j
        where j.store_id = v_store.id
      ), '[]'::jsonb)
    ),
    'obligations', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', o.id,
        'store_id', o.store_id,
        'store_name', v_store.name,
        'kind', o.kind,
        'amount', o.amount,
        'currency', o.currency,
        'status', o.status,
        'due_date', o.due_date,
        'description', o.description,
        'payment_reference', o.payment_reference,
        'created_at', o.created_at,
        'paid_at', o.paid_at
      ) order by o.created_at desc)
      from public.store_financial_obligations o
      where o.store_id = v_store.id
    ), '[]'::jsonb)
  );
end;
$$;

grant execute on function public.store_finance(uuid) to authenticated;
