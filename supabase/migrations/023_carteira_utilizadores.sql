-- TikTok CashPay — 023 — Carteira de utilizadores, levantamentos e compras
-- Regras definidas: utilizadores normais, limite de 100 USD por levantamento,
-- sem taxa, decisão em até 48 horas e moeda da conta definida no registo.
-- Os saldos continuam derivados de registos; nenhum saldo é editado à mão.

-- Moeda do perfil -----------------------------------------------------------

create or replace function public.currency_for_country(p_country text)
returns text
language sql
immutable
as $$
  select case lower(trim(coalesce(p_country, '')))
    when 'angola' then 'AOA'
    when 'moçambique' then 'MZN'
    when 'mocambique' then 'MZN'
    when 'portugal' then 'EUR'
    when 'brasil' then 'BRL'
    when 'cabo verde' then 'CVE'
    else 'USD'
  end;
$$;

alter table public.profiles add column if not exists currency text;
update public.profiles
set currency = public.currency_for_country(country)
where currency is null or trim(currency) = '';
alter table public.profiles alter column currency set default 'AOA';
alter table public.profiles alter column currency set not null;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_country text := coalesce(new.raw_user_meta_data ->> 'country', 'Angola');
begin
  insert into public.profiles (id, full_name, email, country, currency)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    coalesce(new.email, ''),
    v_country,
    public.currency_for_country(v_country)
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

-- Configuração e câmbios ----------------------------------------------------

create table if not exists public.finance_settings (
  id integer primary key default 1 check (id = 1),
  withdrawal_limit_usd numeric(14, 2) not null default 100 check (withdrawal_limit_usd > 0),
  withdrawal_fee_pct numeric(5, 2) not null default 0 check (withdrawal_fee_pct between 0 and 100),
  withdrawal_sla_hours integer not null default 48 check (withdrawal_sla_hours between 1 and 720),
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);

insert into public.finance_settings (id)
values (1)
on conflict (id) do nothing;

-- Taxas de referência configuráveis. 1 USD = units_per_usd unidades da moeda.
create table if not exists public.currency_rates (
  currency text primary key,
  units_per_usd numeric(18, 6) not null check (units_per_usd > 0),
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);

insert into public.currency_rates (currency, units_per_usd)
values
  ('USD', 1),
  ('AOA', 920),
  ('EUR', 0.92),
  ('BRL', 5.45),
  ('MZN', 63.9),
  ('CVE', 92.5)
on conflict (currency) do nothing;

create or replace function public._units_per_usd(p_currency text)
returns numeric
language sql
stable
security definer
set search_path = public
as $$
  select units_per_usd from public.currency_rates where currency = upper(trim(p_currency));
$$;

create or replace function public._amount_to_usd(p_amount numeric, p_currency text)
returns numeric
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_rate numeric;
begin
  select public._units_per_usd(p_currency) into v_rate;
  if v_rate is null or v_rate <= 0 then
    raise exception 'Câmbio não configurado para %.', p_currency using errcode = 'P0001';
  end if;
  return round(p_amount / v_rate, 2);
end;
$$;

revoke all on function public._units_per_usd(text) from public;
revoke all on function public._amount_to_usd(numeric, text) from public;

-- Contas financeiras por moeda ---------------------------------------------

alter table public.financial_accounts drop constraint if exists financial_accounts_kind_check;
alter table public.financial_accounts
  add constraint financial_accounts_kind_check
  check (kind in ('vault', 'revenue', 'expense', 'clearing', 'liability'));

insert into public.financial_accounts (code, name, kind, currency)
select v.code, v.name, v.kind, c.currency
from (values
  ('platform_profit', 'Lucro da plataforma', 'vault'),
  ('payment_reserve', 'Reserva para pagamentos', 'vault'),
  ('platform_revenue', 'Receita da plataforma', 'revenue'),
  ('platform_expense', 'Despesas da plataforma', 'expense'),
  ('user_wallet_liability', 'Valores devidos a utilizadores', 'liability')
) as v(code, name, kind)
cross join (values ('USD'), ('AOA'), ('EUR'), ('BRL'), ('MZN'), ('CVE')) as c(currency)
on conflict (code, currency) do nothing;

alter table public.financial_transactions drop constraint if exists financial_transactions_kind_check;
alter table public.financial_transactions
  add constraint financial_transactions_kind_check
  check (kind in (
    'subscription_confirmed', 'reserve_transfer', 'obligation_paid', 'adjustment',
    'company_revenue', 'purchase_confirmed', 'user_earning', 'withdrawal_paid'
  ));

-- Carteira ------------------------------------------------------------------

create table if not exists public.user_earnings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  amount numeric(14, 2) not null check (amount > 0),
  currency text not null,
  status text not null default 'approved' check (status in ('pending', 'approved', 'cancelled')),
  source_type text not null default 'manual',
  source_id uuid,
  description text not null,
  created_by uuid references public.profiles (id) on delete set null,
  approved_by uuid references public.profiles (id) on delete set null,
  approved_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists user_earnings_user_idx
  on public.user_earnings (user_id, created_at desc);
create index if not exists user_earnings_status_idx
  on public.user_earnings (status, created_at desc);

create table if not exists public.user_withdrawals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  amount numeric(14, 2) not null check (amount > 0),
  currency text not null,
  amount_usd numeric(14, 2) not null check (amount_usd > 0),
  fee_amount numeric(14, 2) not null default 0 check (fee_amount >= 0),
  status text not null default 'requested'
    check (status in ('requested', 'under_review', 'approved', 'paid', 'rejected', 'cancelled')),
  payout_method text not null,
  payout_details text not null,
  requested_at timestamptz not null default now(),
  due_at timestamptz not null,
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  paid_at timestamptz,
  payment_reference text,
  decision_reason text,
  suspicion boolean not null default false,
  suspicion_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists user_withdrawals_user_idx
  on public.user_withdrawals (user_id, created_at desc);
create index if not exists user_withdrawals_status_idx
  on public.user_withdrawals (status, due_at);

drop trigger if exists set_updated_at on public.user_withdrawals;
create trigger set_updated_at
  before update on public.user_withdrawals
  for each row execute function public.set_updated_at();

-- Receita de empresas e compras na plataforma -------------------------------

create table if not exists public.company_revenues (
  id uuid primary key default gen_random_uuid(),
  company_name text not null,
  amount numeric(14, 2) not null check (amount > 0),
  currency text not null,
  amount_usd numeric(14, 2) not null check (amount_usd > 0),
  reference text not null default '',
  received_on date not null default current_date,
  notes text not null default '',
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists company_revenues_created_idx
  on public.company_revenues (created_at desc);

create table if not exists public.platform_purchases (
  id uuid primary key default gen_random_uuid(),
  buyer_id uuid not null references public.profiles (id) on delete restrict,
  kind text not null check (kind in ('ad', 'subscription')),
  amount numeric(14, 2) not null check (amount > 0),
  currency text not null,
  amount_usd numeric(14, 2) not null check (amount_usd > 0),
  status text not null default 'confirmed' check (status in ('pending', 'confirmed', 'cancelled')),
  reference text not null default '',
  notes text not null default '',
  created_by uuid references public.profiles (id) on delete set null,
  confirmed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists platform_purchases_buyer_idx
  on public.platform_purchases (buyer_id, created_at desc);
create index if not exists platform_purchases_created_idx
  on public.platform_purchases (created_at desc);

-- Saldo derivado ------------------------------------------------------------

create or replace function public._user_wallet_balance(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_profile public.profiles;
  v_pending numeric := 0;
  v_approved numeric := 0;
  v_reserved numeric := 0;
  v_paid numeric := 0;
begin
  select * into v_profile from public.profiles where id = p_user_id;
  if v_profile.id is null then
    raise exception 'Utilizador não encontrado.' using errcode = 'P0001';
  end if;

  select coalesce(sum(amount), 0) into v_pending
  from public.user_earnings
  where user_id = p_user_id and currency = v_profile.currency and status = 'pending';

  select coalesce(sum(amount), 0) into v_approved
  from public.user_earnings
  where user_id = p_user_id and currency = v_profile.currency and status = 'approved';

  select coalesce(sum(amount), 0) into v_reserved
  from public.user_withdrawals
  where user_id = p_user_id and currency = v_profile.currency
    and status in ('requested', 'under_review', 'approved');

  select coalesce(sum(amount), 0) into v_paid
  from public.user_withdrawals
  where user_id = p_user_id and currency = v_profile.currency and status = 'paid';

  return jsonb_build_object(
    'currency', v_profile.currency,
    'pending', v_pending,
    'approved', v_approved,
    'reserved', v_reserved,
    'paid', v_paid,
    'available', greatest(0, v_approved - v_reserved - v_paid)
  );
end;
$$;

revoke all on function public._user_wallet_balance(uuid) from public;

-- Carteira do utilizador ----------------------------------------------------

create or replace function public.my_wallet()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles;
  v_settings public.finance_settings;
  v_is_store boolean;
begin
  if v_uid is null then
    raise exception 'Sessão necessária.' using errcode = '42501';
  end if;

  select * into v_profile from public.profiles where id = v_uid;
  if v_profile.id is null then
    raise exception 'Perfil não encontrado.' using errcode = 'P0001';
  end if;
  select * into v_settings from public.finance_settings where id = 1;

  v_is_store := exists (select 1 from public.stores where owner_id = v_uid)
    or exists (select 1 from public.store_members where user_id = v_uid);

  return jsonb_build_object(
    'currency', v_profile.currency,
    'limit_usd', v_settings.withdrawal_limit_usd,
    'fee_pct', v_settings.withdrawal_fee_pct,
    'sla_hours', v_settings.withdrawal_sla_hours,
    'units_per_usd', public._units_per_usd(v_profile.currency),
    'can_request', not v_is_store and not public.can_finance(v_uid),
    'balance', public._user_wallet_balance(v_uid),
    'earnings', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', e.id,
        'amount', e.amount,
        'currency', e.currency,
        'status', e.status,
        'description', e.description,
        'source_type', e.source_type,
        'created_at', e.created_at
      ) order by e.created_at desc)
      from public.user_earnings e
      where e.user_id = v_uid
    ), '[]'::jsonb),
    'withdrawals', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', w.id,
        'amount', w.amount,
        'currency', w.currency,
        'amount_usd', w.amount_usd,
        'fee_amount', w.fee_amount,
        'status', w.status,
        'payout_method', w.payout_method,
        'payout_details', w.payout_details,
        'requested_at', w.requested_at,
        'due_at', w.due_at,
        'paid_at', w.paid_at,
        'payment_reference', w.payment_reference,
        'decision_reason', w.decision_reason
      ) order by w.created_at desc)
      from public.user_withdrawals w
      where w.user_id = v_uid
    ), '[]'::jsonb)
  );
end;
$$;

grant execute on function public.my_wallet() to authenticated;

create or replace function public.request_user_withdrawal(
  p_amount numeric,
  p_method text,
  p_details text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles;
  v_settings public.finance_settings;
  v_balance jsonb;
  v_amount_usd numeric;
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'Sessão necessária.' using errcode = '42501';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'Indique um valor positivo.' using errcode = 'P0001';
  end if;
  if length(trim(coalesce(p_method, ''))) < 3 then
    raise exception 'Indique o método de pagamento.' using errcode = 'P0001';
  end if;
  if length(trim(coalesce(p_details, ''))) < 5 then
    raise exception 'Indique os dados de pagamento.' using errcode = 'P0001';
  end if;

  select * into v_profile from public.profiles where id = v_uid for update;
  if v_profile.id is null then
    raise exception 'Perfil não encontrado.' using errcode = 'P0001';
  end if;
  if public.can_finance(v_uid) then
    raise exception 'Apenas utilizadores normais podem pedir levantamento.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.stores where owner_id = v_uid)
     or exists (select 1 from public.store_members where user_id = v_uid) then
    raise exception 'Apenas utilizadores normais podem pedir levantamento.' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.user_withdrawals
    where user_id = v_uid and status in ('requested', 'under_review', 'approved')
  ) then
    raise exception 'Já existe um levantamento em processamento.' using errcode = 'P0001';
  end if;

  select * into v_settings from public.finance_settings where id = 1;
  v_amount_usd := public._amount_to_usd(p_amount, v_profile.currency);
  if v_amount_usd > v_settings.withdrawal_limit_usd then
    raise exception 'O limite por levantamento é de % USD.', v_settings.withdrawal_limit_usd using errcode = 'P0001';
  end if;

  v_balance := public._user_wallet_balance(v_uid);
  if p_amount > coalesce((v_balance ->> 'available')::numeric, 0) then
    raise exception 'Saldo disponível insuficiente.' using errcode = 'P0001';
  end if;

  insert into public.user_withdrawals
    (user_id, amount, currency, amount_usd, fee_amount, status, payout_method, payout_details, due_at)
  values
    (v_uid, p_amount, v_profile.currency, v_amount_usd, 0, 'requested',
     trim(p_method), trim(p_details),
     now() + make_interval(hours => v_settings.withdrawal_sla_hours))
  returning id into v_id;

  perform public.write_audit(
    'wallet.withdrawal_requested',
    'user_withdrawals',
    v_id,
    'Pedido de levantamento',
    null,
    jsonb_build_object('amount', p_amount, 'currency', v_profile.currency, 'amount_usd', v_amount_usd)
  );
  return v_id;
end;
$$;

grant execute on function public.request_user_withdrawal(numeric, text, text) to authenticated;

-- Painel administrativo da carteira ----------------------------------------

create or replace function public.admin_wallet_overview()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_settings public.finance_settings;
begin
  if not public.can_finance(auth.uid()) then
    raise exception 'Sem permissão financeira.' using errcode = '42501';
  end if;
  select * into v_settings from public.finance_settings where id = 1;

  return jsonb_build_object(
    'settings', jsonb_build_object(
      'withdrawal_limit_usd', v_settings.withdrawal_limit_usd,
      'withdrawal_fee_pct', v_settings.withdrawal_fee_pct,
      'withdrawal_sla_hours', v_settings.withdrawal_sla_hours
    ),
    'rates', coalesce((
      select jsonb_agg(jsonb_build_object('currency', currency, 'units_per_usd', units_per_usd) order by currency)
      from public.currency_rates
    ), '[]'::jsonb),
    'users', coalesce((
      select jsonb_agg(jsonb_build_object(
        'user_id', p.id,
        'full_name', p.full_name,
        'email', p.email,
        'country', p.country,
        'currency', p.currency,
        'is_store', exists (select 1 from public.stores s where s.owner_id = p.id)
          or exists (select 1 from public.store_members m where m.user_id = p.id),
        'balance', public._user_wallet_balance(p.id),
        'starts', coalesce((select count(*) from public.ad_distributions d where d.viewer_ref = p.viewer_ref and d.event = 'start'), 0),
        'completes', coalesce((select count(*) from public.ad_distributions d where d.viewer_ref = p.viewer_ref and d.event = 'complete'), 0)
      ) order by p.created_at desc)
      from public.profiles p
    ), '[]'::jsonb),
    'withdrawals', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', w.id,
        'user_id', w.user_id,
        'user_name', p.full_name,
        'user_email', p.email,
        'amount', w.amount,
        'currency', w.currency,
        'amount_usd', w.amount_usd,
        'fee_amount', w.fee_amount,
        'status', w.status,
        'payout_method', w.payout_method,
        'payout_details', w.payout_details,
        'requested_at', w.requested_at,
        'due_at', w.due_at,
        'reviewed_at', w.reviewed_at,
        'paid_at', w.paid_at,
        'payment_reference', w.payment_reference,
        'decision_reason', w.decision_reason,
        'suspicion', w.suspicion,
        'suspicion_notes', w.suspicion_notes,
        'overdue', w.status in ('requested', 'under_review', 'approved') and w.due_at < now(),
        'starts', coalesce((select count(*) from public.ad_distributions d where d.viewer_ref = p.viewer_ref and d.event = 'start'), 0),
        'completes', coalesce((select count(*) from public.ad_distributions d where d.viewer_ref = p.viewer_ref and d.event = 'complete'), 0)
      ) order by w.created_at desc)
      from public.user_withdrawals w
      join public.profiles p on p.id = w.user_id
    ), '[]'::jsonb),
    'revenues', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', r.id,
        'company_name', r.company_name,
        'amount', r.amount,
        'currency', r.currency,
        'amount_usd', r.amount_usd,
        'reference', r.reference,
        'received_on', r.received_on,
        'notes', r.notes,
        'created_at', r.created_at
      ) order by r.created_at desc)
      from public.company_revenues r
    ), '[]'::jsonb),
    'purchases', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', x.id,
        'buyer_id', x.buyer_id,
        'buyer_name', p.full_name,
        'buyer_email', p.email,
        'kind', x.kind,
        'amount', x.amount,
        'currency', x.currency,
        'amount_usd', x.amount_usd,
        'status', x.status,
        'reference', x.reference,
        'notes', x.notes,
        'created_at', x.created_at
      ) order by x.created_at desc)
      from public.platform_purchases x
      join public.profiles p on p.id = x.buyer_id
    ), '[]'::jsonb),
    'totals', jsonb_build_object(
      'liability_usd', coalesce((
        select sum(
          ((public._user_wallet_balance(p.id) ->> 'approved')::numeric
            - (public._user_wallet_balance(p.id) ->> 'paid')::numeric)
          / public._units_per_usd(p.currency)
        )
        from public.profiles p
      ), 0),
      'pending_withdrawals_usd', coalesce((
        select sum(amount_usd) from public.user_withdrawals
        where status in ('requested', 'under_review', 'approved')
      ), 0),
      'paid_withdrawals_usd', coalesce((
        select sum(amount_usd) from public.user_withdrawals where status = 'paid'
      ), 0),
      'company_revenue_usd', coalesce((select sum(amount_usd) from public.company_revenues), 0),
      'purchases_usd', coalesce((select sum(amount_usd) from public.platform_purchases where status = 'confirmed'), 0)
    )
  );
end;
$$;

grant execute on function public.admin_wallet_overview() to authenticated;

create or replace function public.admin_review_user_withdrawal(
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
  v_withdrawal public.user_withdrawals;
begin
  if not public.can_finance(auth.uid()) then
    raise exception 'Sem permissão financeira.' using errcode = '42501';
  end if;
  if p_status is null or p_status not in ('under_review', 'approved', 'rejected') then
    raise exception 'Estado inválido.' using errcode = 'P0001';
  end if;
  if length(trim(coalesce(p_reason, ''))) < 3 then
    raise exception 'Indique o motivo da decisão.' using errcode = 'P0001';
  end if;

  select * into v_withdrawal from public.user_withdrawals where id = p_id for update;
  if v_withdrawal.id is null then
    raise exception 'Levantamento não encontrado.' using errcode = 'P0001';
  end if;
  if v_withdrawal.status in ('paid', 'rejected', 'cancelled') then
    raise exception 'Este levantamento já está fechado.' using errcode = 'P0001';
  end if;
  if p_status = 'under_review' and v_withdrawal.status <> 'requested' then
    raise exception 'Só um pedido novo pode entrar em análise.' using errcode = 'P0001';
  end if;
  if p_status = 'approved' and v_withdrawal.status not in ('requested', 'under_review') then
    raise exception 'O pedido tem de estar em análise para ser aprovado.' using errcode = 'P0001';
  end if;

  update public.user_withdrawals
  set status = p_status,
      reviewed_by = auth.uid(),
      reviewed_at = now(),
      decision_reason = trim(p_reason)
  where id = p_id;

  perform public.write_audit(
    'wallet.withdrawal_' || p_status,
    'user_withdrawals',
    p_id,
    trim(p_reason),
    jsonb_build_object('status', v_withdrawal.status),
    jsonb_build_object('status', p_status)
  );
end;
$$;

grant execute on function public.admin_review_user_withdrawal(uuid, text, text) to authenticated;

create or replace function public.admin_pay_user_withdrawal(
  p_id uuid,
  p_reference text,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_withdrawal public.user_withdrawals;
  v_reserve public.financial_accounts;
begin
  if not public.can_finance(auth.uid()) then
    raise exception 'Sem permissão financeira.' using errcode = '42501';
  end if;
  if length(trim(coalesce(p_reference, ''))) < 3 then
    raise exception 'Indique a referência do pagamento.' using errcode = 'P0001';
  end if;
  if length(trim(coalesce(p_reason, ''))) < 3 then
    raise exception 'Indique o motivo/observação.' using errcode = 'P0001';
  end if;

  select * into v_withdrawal from public.user_withdrawals where id = p_id for update;
  if v_withdrawal.id is null then
    raise exception 'Levantamento não encontrado.' using errcode = 'P0001';
  end if;
  if v_withdrawal.status <> 'approved' then
    raise exception 'O levantamento tem de ser aprovado antes do pagamento.' using errcode = 'P0001';
  end if;

  select * into v_reserve
  from public.financial_accounts
  where code = 'payment_reserve' and currency = v_withdrawal.currency and is_active;
  if v_reserve.id is null then
    raise exception 'Reserva inexistente para %.', v_withdrawal.currency using errcode = 'P0001';
  end if;
  if public._account_balance(v_reserve.id) < v_withdrawal.amount then
    raise exception 'Reserva insuficiente para pagar este levantamento.' using errcode = 'P0001';
  end if;

  perform public._post_financial_transaction(
    'withdrawal_paid',
    'user_withdrawals',
    v_withdrawal.id,
    'Levantamento de utilizador pago',
    v_withdrawal.currency,
    'withdrawal:' || v_withdrawal.id::text || ':paid',
    'user_wallet_liability',
    'payment_reserve',
    v_withdrawal.amount
  );

  update public.user_withdrawals
  set status = 'paid',
      paid_at = now(),
      payment_reference = trim(p_reference),
      decision_reason = trim(p_reason)
  where id = p_id;

  perform public.write_audit(
    'wallet.withdrawal_paid',
    'user_withdrawals',
    p_id,
    trim(p_reason),
    jsonb_build_object('status', v_withdrawal.status),
    jsonb_build_object('status', 'paid', 'reference', trim(p_reference))
  );
end;
$$;

grant execute on function public.admin_pay_user_withdrawal(uuid, text, text) to authenticated;

create or replace function public.admin_declare_user_earning(
  p_user_id uuid,
  p_amount numeric,
  p_currency text,
  p_description text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile public.profiles;
  v_currency text;
  v_id uuid;
begin
  if not public.can_finance(auth.uid()) then
    raise exception 'Sem permissão financeira.' using errcode = '42501';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'Indique um valor positivo.' using errcode = 'P0001';
  end if;
  if length(trim(coalesce(p_description, ''))) < 3 then
    raise exception 'Descreva a origem do valor.' using errcode = 'P0001';
  end if;

  select * into v_profile from public.profiles where id = p_user_id;
  if v_profile.id is null then
    raise exception 'Utilizador não encontrado.' using errcode = 'P0001';
  end if;
  v_currency := upper(trim(coalesce(nullif(p_currency, ''), v_profile.currency)));
  if v_currency <> v_profile.currency then
    raise exception 'A moeda do utilizador é %.', v_profile.currency using errcode = 'P0001';
  end if;

  insert into public.user_earnings
    (user_id, amount, currency, status, source_type, description, created_by, approved_by, approved_at)
  values
    (p_user_id, p_amount, v_currency, 'approved', 'manual', trim(p_description), auth.uid(), auth.uid(), now())
  returning id into v_id;

  perform public._post_financial_transaction(
    'user_earning',
    'user_earnings',
    v_id,
    trim(p_description),
    v_currency,
    'user_earning:' || v_id::text || ':liability',
    'platform_expense',
    'user_wallet_liability',
    p_amount
  );

  perform public.write_audit(
    'wallet.earning_declared',
    'user_earnings',
    v_id,
    trim(p_description),
    null,
    jsonb_build_object('user_id', p_user_id, 'amount', p_amount, 'currency', v_currency)
  );
  return v_id;
end;
$$;

grant execute on function public.admin_declare_user_earning(uuid, numeric, text, text) to authenticated;

create or replace function public.admin_record_company_revenue(
  p_company_name text,
  p_amount numeric,
  p_currency text,
  p_reference text,
  p_notes text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_currency text := upper(trim(coalesce(p_currency, 'USD')));
  v_amount_usd numeric;
  v_id uuid;
begin
  if not public.can_finance(auth.uid()) then
    raise exception 'Sem permissão financeira.' using errcode = '42501';
  end if;
  if length(trim(coalesce(p_company_name, ''))) < 2 then
    raise exception 'Indique a empresa.' using errcode = 'P0001';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'Indique um valor positivo.' using errcode = 'P0001';
  end if;
  v_amount_usd := public._amount_to_usd(p_amount, v_currency);

  insert into public.company_revenues
    (company_name, amount, currency, amount_usd, reference, notes, created_by)
  values
    (trim(p_company_name), p_amount, v_currency, v_amount_usd, trim(coalesce(p_reference, '')),
     trim(coalesce(p_notes, '')), auth.uid())
  returning id into v_id;

  perform public._post_financial_transaction(
    'company_revenue',
    'company_revenues',
    v_id,
    'Receita de empresa: ' || trim(p_company_name),
    v_currency,
    'company_revenue:' || v_id::text || ':profit',
    'platform_profit',
    'platform_revenue',
    p_amount
  );

  perform public.write_audit(
    'wallet.company_revenue',
    'company_revenues',
    v_id,
    trim(p_company_name),
    null,
    jsonb_build_object('amount', p_amount, 'currency', v_currency, 'amount_usd', v_amount_usd)
  );
  return v_id;
end;
$$;

grant execute on function public.admin_record_company_revenue(text, numeric, text, text, text) to authenticated;

create or replace function public.admin_record_purchase(
  p_buyer_id uuid,
  p_kind text,
  p_amount numeric,
  p_currency text,
  p_reference text,
  p_notes text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_currency text := upper(trim(coalesce(p_currency, 'USD')));
  v_amount_usd numeric;
  v_id uuid;
begin
  if not public.can_finance(auth.uid()) then
    raise exception 'Sem permissão financeira.' using errcode = '42501';
  end if;
  if p_kind is null or p_kind not in ('ad', 'subscription') then
    raise exception 'Tipo de compra inválido.' using errcode = 'P0001';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'Indique um valor positivo.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.profiles where id = p_buyer_id) then
    raise exception 'Comprador não encontrado.' using errcode = 'P0001';
  end if;
  v_amount_usd := public._amount_to_usd(p_amount, v_currency);

  insert into public.platform_purchases
    (buyer_id, kind, amount, currency, amount_usd, status, reference, notes, created_by, confirmed_at)
  values
    (p_buyer_id, p_kind, p_amount, v_currency, v_amount_usd, 'confirmed',
     trim(coalesce(p_reference, '')), trim(coalesce(p_notes, '')), auth.uid(), now())
  returning id into v_id;

  perform public._post_financial_transaction(
    'purchase_confirmed',
    'platform_purchases',
    v_id,
    case when p_kind = 'ad' then 'Compra de anúncio' else 'Compra de assinatura' end,
    v_currency,
    'purchase:' || v_id::text || ':profit',
    'platform_profit',
    'platform_revenue',
    p_amount
  );

  perform public.write_audit(
    'wallet.purchase_confirmed',
    'platform_purchases',
    v_id,
    case when p_kind = 'ad' then 'Compra de anúncio' else 'Compra de assinatura' end,
    null,
    jsonb_build_object('buyer_id', p_buyer_id, 'amount', p_amount, 'currency', v_currency)
  );
  return v_id;
end;
$$;

grant execute on function public.admin_record_purchase(uuid, text, numeric, text, text, text) to authenticated;

create or replace function public.admin_set_currency_rate(
  p_currency text,
  p_units_per_usd numeric
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_currency text := upper(trim(coalesce(p_currency, '')));
begin
  if not public.can_finance(auth.uid()) then
    raise exception 'Sem permissão financeira.' using errcode = '42501';
  end if;
  if v_currency = '' then
    raise exception 'Indique a moeda.' using errcode = 'P0001';
  end if;
  if p_units_per_usd is null or p_units_per_usd <= 0 then
    raise exception 'A taxa tem de ser positiva.' using errcode = 'P0001';
  end if;

  insert into public.currency_rates (currency, units_per_usd, updated_by, updated_at)
  values (v_currency, p_units_per_usd, auth.uid(), now())
  on conflict (currency) do update
    set units_per_usd = excluded.units_per_usd,
        updated_by = auth.uid(),
        updated_at = now();

  perform public.write_audit(
    'wallet.currency_rate',
    'currency_rates',
    null,
    'Taxa de câmbio atualizada',
    null,
    jsonb_build_object('currency', v_currency, 'units_per_usd', p_units_per_usd)
  );
end;
$$;

grant execute on function public.admin_set_currency_rate(text, numeric) to authenticated;

create or replace function public.admin_update_finance_settings(
  p_limit_usd numeric,
  p_fee_pct numeric,
  p_sla_hours integer
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.can_finance(auth.uid()) then
    raise exception 'Sem permissão financeira.' using errcode = '42501';
  end if;
  if p_limit_usd is null or p_limit_usd <= 0 then
    raise exception 'O limite tem de ser positivo.' using errcode = 'P0001';
  end if;
  if p_fee_pct is null or p_fee_pct < 0 or p_fee_pct > 100 then
    raise exception 'A taxa tem de estar entre 0 e 100.' using errcode = 'P0001';
  end if;
  if p_sla_hours is null or p_sla_hours < 1 or p_sla_hours > 720 then
    raise exception 'O prazo tem de estar entre 1 e 720 horas.' using errcode = 'P0001';
  end if;

  update public.finance_settings
  set withdrawal_limit_usd = p_limit_usd,
      withdrawal_fee_pct = p_fee_pct,
      withdrawal_sla_hours = p_sla_hours,
      updated_by = auth.uid(),
      updated_at = now()
  where id = 1;

  perform public.write_audit(
    'wallet.finance_settings',
    'finance_settings',
    null,
    'Configuração de levantamentos atualizada',
    null,
    jsonb_build_object('limit_usd', p_limit_usd, 'fee_pct', p_fee_pct, 'sla_hours', p_sla_hours)
  );
end;
$$;

grant execute on function public.admin_update_finance_settings(numeric, numeric, integer) to authenticated;

-- RLS -----------------------------------------------------------------------

alter table public.finance_settings enable row level security;
alter table public.currency_rates enable row level security;
alter table public.user_earnings enable row level security;
alter table public.user_withdrawals enable row level security;
alter table public.company_revenues enable row level security;
alter table public.platform_purchases enable row level security;

drop policy if exists finance_settings_finance on public.finance_settings;
create policy finance_settings_finance on public.finance_settings
  for select to authenticated using (public.can_finance(auth.uid()));

drop policy if exists currency_rates_read on public.currency_rates;
create policy currency_rates_read on public.currency_rates
  for select to authenticated using (true);

drop policy if exists user_earnings_scope on public.user_earnings;
create policy user_earnings_scope on public.user_earnings
  for select to authenticated
  using (user_id = auth.uid() or public.can_finance(auth.uid()));

drop policy if exists user_withdrawals_scope on public.user_withdrawals;
create policy user_withdrawals_scope on public.user_withdrawals
  for select to authenticated
  using (user_id = auth.uid() or public.can_finance(auth.uid()));

drop policy if exists company_revenues_finance on public.company_revenues;
create policy company_revenues_finance on public.company_revenues
  for select to authenticated using (public.can_finance(auth.uid()));

drop policy if exists platform_purchases_finance on public.platform_purchases;
create policy platform_purchases_finance on public.platform_purchases
  for select to authenticated using (public.can_finance(auth.uid()));

revoke all on public.finance_settings from anon, authenticated;
revoke all on public.currency_rates from anon, authenticated;
revoke all on public.user_earnings from anon, authenticated;
revoke all on public.user_withdrawals from anon, authenticated;
revoke all on public.company_revenues from anon, authenticated;
revoke all on public.platform_purchases from anon, authenticated;

grant select on public.finance_settings to authenticated;
grant select on public.currency_rates to authenticated;
grant select on public.user_earnings to authenticated;
grant select on public.user_withdrawals to authenticated;
grant select on public.company_revenues to authenticated;
grant select on public.platform_purchases to authenticated;
