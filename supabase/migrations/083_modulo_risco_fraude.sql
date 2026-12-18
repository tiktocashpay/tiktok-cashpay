-- 083: módulo de risco e fraude
-- Contas sob vigilância guardam apenas o hash SHA-256 do identificador.
-- O painel calcula um retrato dos últimos dias a partir dos dados financeiros
-- já existentes, sem copiar saldos nem duplicar o razão.

create table if not exists public.fraud_watch_accounts (
  id uuid primary key default gen_random_uuid(),
  label text not null,
  account_hash text not null unique,
  account_masked text not null,
  bank_name text not null default '',
  country text not null default '',
  currency text not null default 'AOA',
  risk_level text not null default 'high'
    check (risk_level in ('low', 'medium', 'high', 'critical')),
  status text not null default 'active'
    check (status in ('active', 'inactive')),
  notes text not null default '',
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint fraud_watch_account_hash_format check (account_hash ~ '^[a-f0-9]{64}$')
);

create index if not exists fraud_watch_status_idx
  on public.fraud_watch_accounts (status, risk_level);
create index if not exists fraud_watch_hash_idx
  on public.fraud_watch_accounts (account_hash);

drop trigger if exists set_updated_at on public.fraud_watch_accounts;
create trigger set_updated_at
  before update on public.fraud_watch_accounts
  for each row execute function public.set_updated_at();

alter table public.fraud_watch_accounts enable row level security;

drop policy if exists fraud_watch_select_finance on public.fraud_watch_accounts;
create policy fraud_watch_select_finance on public.fraud_watch_accounts
  for select to authenticated
  using (public.can_finance(auth.uid()));

revoke insert, update, delete on public.fraud_watch_accounts from anon, authenticated;
grant select on public.fraud_watch_accounts to authenticated;

-- CRUD com auditoria ---------------------------------------------------------

create or replace function public.admin_save_fraud_watch_account(
  p_id uuid,
  p_label text,
  p_account_hash text,
  p_account_masked text,
  p_bank_name text,
  p_country text,
  p_currency text,
  p_risk_level text,
  p_notes text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid := p_id;
  v_hash text := lower(trim(p_account_hash));
  v_before jsonb;
begin
  if not public.can_finance(auth.uid()) then
    raise exception 'Sem permissão financeira.' using errcode = '42501';
  end if;
  if coalesce(trim(p_label), '') = '' then
    raise exception 'Indique um nome para a conta.' using errcode = '22023';
  end if;
  if p_account_hash is null or v_hash !~ '^[a-f0-9]{64}$' then
    raise exception 'O identificador da conta tem de ser um hash SHA-256.' using errcode = '22023';
  end if;
  if p_risk_level is null or p_risk_level not in ('low', 'medium', 'high', 'critical') then
    raise exception 'Nível de risco inválido.' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.fraud_watch_accounts f
    where f.account_hash = v_hash and (v_id is null or f.id <> v_id)
  ) then
    raise exception 'Esta conta já está sob vigilância.' using errcode = '23505';
  end if;

  if v_id is null then
    insert into public.fraud_watch_accounts (
      label, account_hash, account_masked, bank_name, country, currency, risk_level, notes, created_by
    ) values (
      trim(p_label), v_hash, trim(coalesce(p_account_masked, '')), trim(coalesce(p_bank_name, '')),
      trim(coalesce(p_country, '')), upper(trim(coalesce(p_currency, 'AOA'))), p_risk_level,
      trim(coalesce(p_notes, '')), auth.uid()
    )
    returning id into v_id;
  else
    select to_jsonb(f) into v_before from public.fraud_watch_accounts f where f.id = v_id;
    if v_before is null then
      raise exception 'Conta sob vigilância não encontrada.' using errcode = 'P0002';
    end if;
    update public.fraud_watch_accounts
    set label = trim(p_label),
        account_hash = v_hash,
        account_masked = trim(coalesce(p_account_masked, '')),
        bank_name = trim(coalesce(p_bank_name, '')),
        country = trim(coalesce(p_country, '')),
        currency = upper(trim(coalesce(p_currency, 'AOA'))),
        risk_level = p_risk_level,
        notes = trim(coalesce(p_notes, ''))
    where id = v_id;
  end if;

  perform public.write_audit(
    case when p_id is null then 'fraud_watch.created' else 'fraud_watch.updated' end,
    'fraud_watch_accounts',
    v_id,
    'Conta sob vigilância',
    v_before,
    jsonb_build_object('label', trim(p_label), 'account_masked', trim(coalesce(p_account_masked, '')), 'risk_level', p_risk_level)
  );
  return v_id;
end;
$$;

revoke all on function public.admin_save_fraud_watch_account(uuid, text, text, text, text, text, text, text, text) from public, anon;
grant execute on function public.admin_save_fraud_watch_account(uuid, text, text, text, text, text, text, text, text) to authenticated;

create or replace function public.admin_set_fraud_watch_status(p_id uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_before text;
begin
  if not public.can_finance(auth.uid()) then
    raise exception 'Sem permissão financeira.' using errcode = '42501';
  end if;
  if p_status is null or p_status not in ('active', 'inactive') then
    raise exception 'Estado inválido.' using errcode = '22023';
  end if;
  select status into v_before from public.fraud_watch_accounts where id = p_id for update;
  if v_before is null then
    raise exception 'Conta sob vigilância não encontrada.' using errcode = 'P0002';
  end if;
  update public.fraud_watch_accounts set status = p_status where id = p_id;
  perform public.write_audit(
    'fraud_watch.' || p_status,
    'fraud_watch_accounts',
    p_id,
    'Estado da conta sob vigilância',
    jsonb_build_object('status', v_before),
    jsonb_build_object('status', p_status)
  );
end;
$$;

revoke all on function public.admin_set_fraud_watch_status(uuid, text) from public, anon;
grant execute on function public.admin_set_fraud_watch_status(uuid, text) to authenticated;

-- Retrato de risco -----------------------------------------------------------

create or replace function public._sha256_hex(p_value text)
returns text
language sql
immutable
set search_path = public, extensions
as $$
  select encode(digest(p_value, 'sha256'), 'hex');
$$;

revoke all on function public._sha256_hex(text) from public, anon, authenticated;

create or replace function public.admin_risk_overview(p_days integer default 30)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_days integer := greatest(1, least(coalesce(p_days, 30), 90));
  v_daily jsonb;
  v_entries_24h numeric;
  v_exits_24h numeric;
  v_pending numeric;
  v_reserve numeric;
  v_hits bigint;
  v_suspicious bigint;
  v_watch bigint;
begin
  if not public.can_finance(auth.uid()) then
    raise exception 'Sem permissão financeira.' using errcode = '42501';
  end if;

  with days as (
    select generate_series(current_date - (v_days - 1), current_date, interval '1 day')::date as day
  ),
  metrics as (
    select
      d.day,
      coalesce((
        select sum(j.amount_usd) from public.store_join_payments j
        where j.status = 'confirmed' and coalesce(j.reviewed_at, j.created_at)::date = d.day
      ), 0)
      + coalesce((
        select sum(p.amount_usd)
        from public.participation_payments pp
        join public.participation_purchases p on p.id = pp.purchase_id
        where pp.status = 'confirmed' and coalesce(pp.reviewed_at, pp.created_at)::date = d.day
      ), 0)
      + coalesce((
        select sum(pl.amount_usd) from public.platform_purchases pl
        where pl.status = 'confirmed' and coalesce(pl.confirmed_at, pl.created_at)::date = d.day
      ), 0)
      + coalesce((
        select sum(cr.amount_usd) from public.company_revenues cr where cr.received_on = d.day
      ), 0) as entries_usd,
      coalesce((
        select sum(w.amount_usd) from public.user_withdrawals w
        where w.status = 'paid' and coalesce(w.paid_at, w.created_at)::date = d.day
      ), 0)
      + coalesce((
        select sum(o.amount / coalesce(r.units_per_usd, 1))
        from public.store_financial_obligations o
        left join public.currency_rates r on r.currency = o.currency
        where o.status = 'paid' and coalesce(o.paid_at, o.created_at)::date = d.day
      ), 0)
      + coalesce((
        select sum(pr.amount / coalesce(r.units_per_usd, 1))
        from public.participation_returns pr
        left join public.currency_rates r on r.currency = pr.currency
        where pr.created_at::date = d.day
      ), 0) as exits_usd,
      coalesce((
        select count(*) from public.profiles p where p.created_at::date = d.day
      ), 0) as new_users,
      coalesce((
        select count(distinct w.payout_details) from public.user_withdrawals w
        where w.created_at::date = d.day and coalesce(w.payout_details, '') <> ''
      ), 0) as unique_recipients
    from days d
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'day', m.day,
    'entries_usd', round(m.entries_usd, 2),
    'exits_usd', round(m.exits_usd, 2),
    'new_users', m.new_users,
    'unique_recipients', m.unique_recipients
  ) order by m.day), '[]'::jsonb)
  into v_daily
  from metrics m;

  select coalesce(sum(j.amount_usd), 0)
  into v_entries_24h
  from public.store_join_payments j
  where j.status = 'confirmed' and coalesce(j.reviewed_at, j.created_at) >= now() - interval '24 hours';
  v_entries_24h := v_entries_24h + coalesce((
    select sum(p.amount_usd)
    from public.participation_payments pp
    join public.participation_purchases p on p.id = pp.purchase_id
    where pp.status = 'confirmed' and coalesce(pp.reviewed_at, pp.created_at) >= now() - interval '24 hours'
  ), 0);
  v_entries_24h := v_entries_24h + coalesce((
    select sum(pl.amount_usd) from public.platform_purchases pl
    where pl.status = 'confirmed' and coalesce(pl.confirmed_at, pl.created_at) >= now() - interval '24 hours'
  ), 0);
  v_entries_24h := v_entries_24h + coalesce((
    select sum(cr.amount_usd) from public.company_revenues cr where cr.received_on >= current_date - 1
  ), 0);

  select coalesce(sum(w.amount_usd), 0)
  into v_exits_24h
  from public.user_withdrawals w
  where w.status = 'paid' and coalesce(w.paid_at, w.created_at) >= now() - interval '24 hours';
  v_exits_24h := v_exits_24h + coalesce((
    select sum(o.amount / coalesce(r.units_per_usd, 1))
    from public.store_financial_obligations o
    left join public.currency_rates r on r.currency = o.currency
    where o.status = 'paid' and coalesce(o.paid_at, o.created_at) >= now() - interval '24 hours'
  ), 0);
  v_exits_24h := v_exits_24h + coalesce((
    select sum(pr.amount / coalesce(r.units_per_usd, 1))
    from public.participation_returns pr
    left join public.currency_rates r on r.currency = pr.currency
    where pr.created_at >= now() - interval '24 hours'
  ), 0);

  select coalesce(sum(w.amount_usd), 0)
  into v_pending
  from public.user_withdrawals w
  where w.status in ('requested', 'under_review', 'approved');

  select coalesce(sum(public._account_balance(a.id) / coalesce(r.units_per_usd, 1)), 0)
  into v_reserve
  from public.financial_accounts a
  left join public.currency_rates r on r.currency = a.currency
  where a.code = 'payment_reserve' and a.is_active;

  select count(*) into v_hits
  from public.user_withdrawals w
  join public.fraud_watch_accounts f
    on f.status = 'active'
   and f.account_hash = public._sha256_hex(
     upper(regexp_replace(coalesce(w.payout_details, ''), '[^A-Za-z0-9]', '', 'g'))
   )
  where w.created_at >= now() - interval '30 days';

  select count(*) into v_suspicious
  from public.user_withdrawals w
  where w.suspicion and w.status in ('requested', 'under_review', 'approved');

  select count(*) into v_watch
  from public.fraud_watch_accounts f
  where f.status = 'active';

  return jsonb_build_object(
    'days', v_daily,
    'entries_24h_usd', round(v_entries_24h, 2),
    'exits_24h_usd', round(v_exits_24h, 2),
    'pending_withdrawals_usd', round(v_pending, 2),
    'reserve_balance_usd', round(v_reserve, 2),
    'watchlist_hits', v_hits,
    'suspicious_withdrawals', v_suspicious,
    'active_watch_accounts', v_watch,
    'generated_at', now()
  );
end;
$$;

revoke all on function public.admin_risk_overview(integer) from public, anon;
grant execute on function public.admin_risk_overview(integer) to authenticated;

notify pgrst, 'reload schema';
