-- TikTok CashPay — 071 — Participação no banco de pacotes e declaração de rendimentos
-- Produto separado dos planos de loja e dos pacotes de anúncios. Reutiliza a
-- carteira, o razão financeiro imutável e a auditoria. O limiar de 420% é um
-- limiar de declaração, não um teto de retorno; os retornos são variáveis e
-- têm de ser financiados por receita real.

alter table public.finance_settings
  add column if not exists participation_enabled boolean not null default false,
  add column if not exists declaration_enabled boolean not null default false,
  add column if not exists participation_requires_kyc boolean not null default true,
  add column if not exists declaration_threshold_pct numeric(6, 2) not null default 420
    check (declaration_threshold_pct > 0),
  add column if not exists declaration_fee_pct numeric(5, 2) not null default 15
    check (declaration_fee_pct between 0 and 100),
  add column if not exists declaration_bonus_pct numeric(5, 2) not null default 18
    check (declaration_bonus_pct between 0 and 100),
  add column if not exists declaration_near_limit_pct numeric(5, 2) not null default 80
    check (declaration_near_limit_pct between 0 and 100),
  add column if not exists declaration_period_days integer not null default 7
    check (declaration_period_days between 1 and 31);

-- Catálogo ------------------------------------------------------------------

create table if not exists public.participation_plans (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  description text not null default '',
  price_usd numeric(14, 2) not null check (price_usd > 0),
  currency text not null default 'USD',
  participation_pct numeric(5, 2) not null default 0
    check (participation_pct between 0 and 100),
  declaration_threshold_pct numeric(6, 2) not null default 420
    check (declaration_threshold_pct > 0),
  declaration_fee_pct numeric(5, 2) not null default 15
    check (declaration_fee_pct between 0 and 100),
  declaration_bonus_pct numeric(5, 2) not null default 18
    check (declaration_bonus_pct between 0 and 100),
  ad_limit integer not null default 0 check (ad_limit >= 0),
  daily_start_cap integer not null default 0 check (daily_start_cap >= 0),
  duration_days integer not null default 365 check (duration_days > 0),
  terms_version text not null default '2026-12-15',
  is_active boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists participation_plans_active_idx
  on public.participation_plans (is_active, sort_order, price_usd);

drop trigger if exists set_updated_at on public.participation_plans;
create trigger set_updated_at
  before update on public.participation_plans
  for each row execute function public.set_updated_at();

alter table public.participation_plans enable row level security;

drop policy if exists participation_plans_select_public on public.participation_plans;
create policy participation_plans_select_public on public.participation_plans
  for select to anon, authenticated
  using (is_active);

drop policy if exists participation_plans_select_staff on public.participation_plans;
create policy participation_plans_select_staff on public.participation_plans
  for select to authenticated
  using (public.is_staff(auth.uid()));

revoke all on public.participation_plans from anon, authenticated;
grant select on public.participation_plans to anon, authenticated;

-- Compras e pagamentos ------------------------------------------------------

create table if not exists public.participation_purchases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  plan_id uuid not null references public.participation_plans (id) on delete restrict,
  plan_code text not null,
  plan_name text not null,
  amount_usd numeric(14, 2) not null check (amount_usd > 0),
  amount_local numeric(14, 2) not null check (amount_local > 0),
  local_currency text not null,
  exchange_rate numeric(18, 8) not null check (exchange_rate > 0),
  status text not null default 'pending_payment'
    check (status in ('pending_payment', 'active', 'completed', 'cancelled', 'suspended')),
  return_accrued numeric(14, 2) not null default 0 check (return_accrued >= 0),
  declaration_threshold_pct numeric(6, 2) not null,
  declaration_fee_pct numeric(5, 2) not null,
  declaration_bonus_pct numeric(5, 2) not null,
  declaration_near_limit_pct numeric(5, 2) not null default 80,
  threshold_amount numeric(14, 2) not null check (threshold_amount > 0),
  ad_limit integer not null default 0 check (ad_limit >= 0),
  daily_start_cap integer not null default 0 check (daily_start_cap >= 0),
  duration_days integer not null check (duration_days > 0),
  terms_version text not null,
  accepted_at timestamptz not null default now(),
  started_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists participation_purchases_user_idx
  on public.participation_purchases (user_id, created_at desc);
create index if not exists participation_purchases_status_idx
  on public.participation_purchases (status, created_at desc);

drop trigger if exists set_updated_at on public.participation_purchases;
create trigger set_updated_at
  before update on public.participation_purchases
  for each row execute function public.set_updated_at();

create table if not exists public.participation_payments (
  id uuid primary key default gen_random_uuid(),
  purchase_id uuid not null unique references public.participation_purchases (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  amount numeric(14, 2) not null check (amount > 0),
  currency text not null,
  method text not null default 'transfer',
  reference text not null default '',
  paid_on date not null,
  proof_path text not null,
  status text not null default 'submitted'
    check (status in ('submitted', 'confirmed', 'rejected')),
  review_reason text,
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists participation_payments_status_idx
  on public.participation_payments (status, created_at desc);

drop trigger if exists set_updated_at on public.participation_payments;
create trigger set_updated_at
  before update on public.participation_payments
  for each row execute function public.set_updated_at();

alter table public.participation_purchases enable row level security;
alter table public.participation_payments enable row level security;

drop policy if exists participation_purchases_select_own on public.participation_purchases;
create policy participation_purchases_select_own on public.participation_purchases
  for select to authenticated
  using (user_id = auth.uid() or public.is_staff(auth.uid()));

drop policy if exists participation_payments_select_own on public.participation_payments;
create policy participation_payments_select_own on public.participation_payments
  for select to authenticated
  using (user_id = auth.uid() or public.can_finance(auth.uid()));

revoke all on public.participation_purchases from anon, authenticated;
revoke all on public.participation_payments from anon, authenticated;
grant select on public.participation_purchases to authenticated;
grant select on public.participation_payments to authenticated;

-- Retornos ------------------------------------------------------------------

create table if not exists public.participation_returns (
  id uuid primary key default gen_random_uuid(),
  purchase_id uuid not null references public.participation_purchases (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  amount numeric(14, 2) not null check (amount > 0),
  currency text not null,
  source_type text not null default 'manual'
    check (source_type in ('manual', 'pool', 'adjustment')),
  source_id uuid,
  period_start date,
  period_end date,
  description text not null default '',
  earning_id uuid unique references public.user_earnings (id) on delete set null,
  idempotency_key text unique,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists participation_returns_purchase_idx
  on public.participation_returns (purchase_id, created_at desc);
create index if not exists participation_returns_user_idx
  on public.participation_returns (user_id, created_at desc);

alter table public.participation_returns enable row level security;

drop policy if exists participation_returns_select_own on public.participation_returns;
create policy participation_returns_select_own on public.participation_returns
  for select to authenticated
  using (user_id = auth.uid() or public.can_finance(auth.uid()));

revoke all on public.participation_returns from anon, authenticated;
grant select on public.participation_returns to authenticated;

-- Declarações ---------------------------------------------------------------

create table if not exists public.declaration_records (
  id uuid primary key default gen_random_uuid(),
  purchase_id uuid not null references public.participation_purchases (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  period_start date not null,
  period_end date not null,
  revision integer not null default 1 check (revision > 0),
  transactions_total numeric(14, 2) not null check (transactions_total >= 0),
  fee_pct numeric(5, 2) not null check (fee_pct between 0 and 100),
  fee_amount numeric(14, 2) not null check (fee_amount >= 0),
  currency text not null,
  status text not null default 'required'
    check (status in ('required', 'payment_pending', 'completed', 'rejected', 'cancelled')),
  snapshot jsonb not null default '{}'::jsonb,
  payment_id uuid,
  seal_id uuid,
  superseded_by uuid references public.declaration_records (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (purchase_id, period_start, revision)
);

create index if not exists declaration_records_user_idx
  on public.declaration_records (user_id, created_at desc);
create index if not exists declaration_records_status_idx
  on public.declaration_records (status, created_at desc);

drop trigger if exists set_updated_at on public.declaration_records;
create trigger set_updated_at
  before update on public.declaration_records
  for each row execute function public.set_updated_at();

create table if not exists public.declaration_payments (
  id uuid primary key default gen_random_uuid(),
  declaration_id uuid not null unique references public.declaration_records (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  amount numeric(14, 2) not null check (amount >= 0),
  currency text not null,
  method text not null default 'transfer',
  reference text not null default '',
  paid_on date not null,
  proof_path text not null,
  status text not null default 'submitted'
    check (status in ('submitted', 'confirmed', 'rejected')),
  review_reason text,
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists declaration_payments_status_idx
  on public.declaration_payments (status, created_at desc);

drop trigger if exists set_updated_at on public.declaration_payments;
create trigger set_updated_at
  before update on public.declaration_payments
  for each row execute function public.set_updated_at();

create table if not exists public.declaration_seals (
  id uuid primary key default gen_random_uuid(),
  declaration_id uuid not null unique references public.declaration_records (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  purchase_id uuid not null references public.participation_purchases (id) on delete cascade,
  code text not null unique,
  issued_at timestamptz not null default now(),
  valid_until timestamptz,
  status text not null default 'active'
    check (status in ('active', 'expired', 'revoked')),
  created_at timestamptz not null default now()
);

create index if not exists declaration_seals_user_idx
  on public.declaration_seals (user_id, issued_at desc);

create table if not exists public.declaration_benefits (
  id uuid primary key default gen_random_uuid(),
  declaration_id uuid not null unique references public.declaration_records (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  purchase_id uuid not null references public.participation_purchases (id) on delete cascade,
  store_id uuid references public.stores (id) on delete set null,
  bonus_pct numeric(5, 2) not null check (bonus_pct between 0 and 100),
  ad_limit_bonus integer not null default 0 check (ad_limit_bonus >= 0),
  daily_start_cap_bonus integer not null default 0 check (daily_start_cap_bonus >= 0),
  status text not null default 'pending'
    check (status in ('pending', 'applied', 'expired')),
  applied_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists declaration_benefits_user_idx
  on public.declaration_benefits (user_id, created_at desc);

alter table public.declaration_records enable row level security;
alter table public.declaration_payments enable row level security;
alter table public.declaration_seals enable row level security;
alter table public.declaration_benefits enable row level security;

drop policy if exists declaration_records_select_own on public.declaration_records;
create policy declaration_records_select_own on public.declaration_records
  for select to authenticated
  using (user_id = auth.uid() or public.can_finance(auth.uid()));

drop policy if exists declaration_payments_select_own on public.declaration_payments;
create policy declaration_payments_select_own on public.declaration_payments
  for select to authenticated
  using (user_id = auth.uid() or public.can_finance(auth.uid()));

drop policy if exists declaration_seals_select_own on public.declaration_seals;
create policy declaration_seals_select_own on public.declaration_seals
  for select to authenticated
  using (user_id = auth.uid() or public.can_finance(auth.uid()));

drop policy if exists declaration_benefits_select_own on public.declaration_benefits;
create policy declaration_benefits_select_own on public.declaration_benefits
  for select to authenticated
  using (user_id = auth.uid() or public.can_finance(auth.uid()));

revoke all on public.declaration_records from anon, authenticated;
revoke all on public.declaration_payments from anon, authenticated;
revoke all on public.declaration_seals from anon, authenticated;
revoke all on public.declaration_benefits from anon, authenticated;
grant select on public.declaration_records to authenticated;
grant select on public.declaration_payments to authenticated;
grant select on public.declaration_seals to authenticated;
grant select on public.declaration_benefits to authenticated;

-- Comprovativos -------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('participation-proofs', 'participation-proofs', false, 5242880,
   array['application/pdf', 'image/jpeg', 'image/png']),
  ('declaration-proofs', 'declaration-proofs', false, 5242880,
   array['application/pdf', 'image/jpeg', 'image/png'])
on conflict (id) do nothing;

drop policy if exists participation_proofs_insert_own on storage.objects;
create policy participation_proofs_insert_own on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'participation-proofs'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists participation_proofs_select_own_or_finance on storage.objects;
create policy participation_proofs_select_own_or_finance on storage.objects
  for select to authenticated
  using (
    bucket_id = 'participation-proofs'
    and ((storage.foldername(name))[1] = auth.uid()::text or public.can_finance(auth.uid()))
  );

drop policy if exists declaration_proofs_insert_own on storage.objects;
create policy declaration_proofs_insert_own on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'declaration-proofs'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists declaration_proofs_select_own_or_finance on storage.objects;
create policy declaration_proofs_select_own_or_finance on storage.objects
  for select to authenticated
  using (
    bucket_id = 'declaration-proofs'
    and ((storage.foldername(name))[1] = auth.uid()::text or public.can_finance(auth.uid()))
  );

-- Leitura pública -----------------------------------------------------------

create or replace function public.public_participation_plans()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((
    select jsonb_agg(to_jsonb(p) order by p.sort_order, p.price_usd)
    from public.participation_plans p
    where p.is_active
  ), '[]'::jsonb);
$$;

revoke all on function public.public_participation_plans() from public;
grant execute on function public.public_participation_plans() to anon, authenticated;

create or replace function public.public_platform_terms()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'auto_reward_enabled', fs.auto_reward_enabled,
    'reward_per_complete_usd', fs.reward_per_complete_usd,
    'store_charge_per_complete_usd', fs.store_charge_per_complete_usd,
    'withdrawal_limit_usd', fs.withdrawal_limit_usd,
    'withdrawal_fee_pct', fs.withdrawal_fee_pct,
    'withdrawal_sla_hours', fs.withdrawal_sla_hours,
    'min_watch_seconds', fs.min_watch_seconds,
    'terms_version', ps.terms_version,
    'privacy_version', ps.privacy_version,
    'kyc_required_for_withdrawal', true,
    'email_confirmation_required', ps.require_email_confirmation,
    'community_required', ps.community_required,
    'community_min_members', ps.community_min_members,
    'participation_enabled', fs.participation_enabled,
    'declaration_enabled', fs.declaration_enabled,
    'participation_requires_kyc', fs.participation_requires_kyc,
    'declaration_threshold_pct', fs.declaration_threshold_pct,
    'declaration_fee_pct', fs.declaration_fee_pct,
    'declaration_bonus_pct', fs.declaration_bonus_pct,
    'declaration_near_limit_pct', fs.declaration_near_limit_pct,
    'declaration_period_days', fs.declaration_period_days
  )
  from public.finance_settings fs
  cross join public.platform_settings ps
  where fs.id = 1 and ps.id = 1;
$$;

revoke all on function public.public_platform_terms() from public;
grant execute on function public.public_platform_terms() to anon, authenticated;

-- Configuração --------------------------------------------------------------

create or replace function public.admin_declaration_settings()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_finance public.finance_settings;
begin
  if not public.can_finance(auth.uid()) then
    raise exception 'Sem permissão financeira.' using errcode = '42501';
  end if;
  select * into v_finance from public.finance_settings where id = 1;
  return jsonb_build_object(
    'participation_enabled', v_finance.participation_enabled,
    'declaration_enabled', v_finance.declaration_enabled,
    'participation_requires_kyc', v_finance.participation_requires_kyc,
    'declaration_threshold_pct', v_finance.declaration_threshold_pct,
    'declaration_fee_pct', v_finance.declaration_fee_pct,
    'declaration_bonus_pct', v_finance.declaration_bonus_pct,
    'declaration_near_limit_pct', v_finance.declaration_near_limit_pct,
    'declaration_period_days', v_finance.declaration_period_days,
    'updated_at', v_finance.updated_at
  );
end;
$$;

revoke all on function public.admin_declaration_settings() from public;
grant execute on function public.admin_declaration_settings() to authenticated;

create or replace function public.admin_update_declaration_settings(
  p_participation_enabled boolean,
  p_declaration_enabled boolean,
  p_requires_kyc boolean,
  p_threshold_pct numeric,
  p_fee_pct numeric,
  p_bonus_pct numeric,
  p_near_limit_pct numeric,
  p_period_days integer
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_before jsonb;
begin
  if not public.can_finance(auth.uid()) then
    raise exception 'Sem permissão financeira.' using errcode = '42501';
  end if;
  if p_threshold_pct is null or p_threshold_pct <= 0 then
    raise exception 'O limiar tem de ser positivo.' using errcode = 'P0001';
  end if;
  if p_fee_pct is null or p_fee_pct < 0 or p_fee_pct > 100 then
    raise exception 'A taxa tem de estar entre 0 e 100.' using errcode = 'P0001';
  end if;
  if p_bonus_pct is null or p_bonus_pct < 0 or p_bonus_pct > 100 then
    raise exception 'O bónus tem de estar entre 0 e 100.' using errcode = 'P0001';
  end if;
  if p_near_limit_pct is null or p_near_limit_pct < 0 or p_near_limit_pct > 100 then
    raise exception 'O aviso prévio tem de estar entre 0 e 100.' using errcode = 'P0001';
  end if;
  if p_period_days is null or p_period_days < 1 or p_period_days > 31 then
    raise exception 'O período tem de estar entre 1 e 31 dias.' using errcode = 'P0001';
  end if;

  select to_jsonb(f) into v_before from public.finance_settings f where id = 1;
  update public.finance_settings
  set participation_enabled = coalesce(p_participation_enabled, false),
      declaration_enabled = coalesce(p_declaration_enabled, false),
      participation_requires_kyc = coalesce(p_requires_kyc, true),
      declaration_threshold_pct = p_threshold_pct,
      declaration_fee_pct = p_fee_pct,
      declaration_bonus_pct = p_bonus_pct,
      declaration_near_limit_pct = p_near_limit_pct,
      declaration_period_days = p_period_days,
      updated_by = auth.uid(),
      updated_at = now()
  where id = 1;

  perform public.write_audit(
    'finance.declaration_settings', 'finance_settings', null,
    'Configuração de participação e declaração atualizada', v_before,
    jsonb_build_object(
      'participation_enabled', coalesce(p_participation_enabled, false),
      'declaration_enabled', coalesce(p_declaration_enabled, false),
      'requires_kyc', coalesce(p_requires_kyc, true),
      'threshold_pct', p_threshold_pct,
      'fee_pct', p_fee_pct,
      'bonus_pct', p_bonus_pct,
      'near_limit_pct', p_near_limit_pct,
      'period_days', p_period_days
    )
  );
end;
$$;

revoke all on function public.admin_update_declaration_settings(boolean, boolean, boolean, numeric, numeric, numeric, numeric, integer) from public;
grant execute on function public.admin_update_declaration_settings(boolean, boolean, boolean, numeric, numeric, numeric, numeric, integer) to authenticated;

-- Catálogo admin ------------------------------------------------------------

create or replace function public.admin_participation_plans()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.can_finance(auth.uid()) then
    raise exception 'Sem permissão financeira.' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(to_jsonb(p) order by p.sort_order, p.price_usd)
    from public.participation_plans p
  ), '[]'::jsonb);
end;
$$;

revoke all on function public.admin_participation_plans() from public;
grant execute on function public.admin_participation_plans() to authenticated;

create or replace function public.admin_save_participation_plan(
  p_id uuid,
  p_code text,
  p_name text,
  p_description text,
  p_price_usd numeric,
  p_participation_pct numeric,
  p_threshold_pct numeric,
  p_fee_pct numeric,
  p_bonus_pct numeric,
  p_ad_limit integer,
  p_daily_start_cap integer,
  p_duration_days integer,
  p_terms_version text,
  p_is_active boolean,
  p_sort_order integer
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text := lower(trim(coalesce(p_code, '')));
  v_row public.participation_plans;
  v_before jsonb;
begin
  if not public.can_finance(auth.uid()) then
    raise exception 'Sem permissão financeira.' using errcode = '42501';
  end if;
  if v_code !~ '^[a-z0-9_]{3,40}$' then
    raise exception 'Código inválido. Use letras minúsculas, números e _.' using errcode = 'P0001';
  end if;
  if length(trim(coalesce(p_name, ''))) < 3 then
    raise exception 'Indique o nome do plano.' using errcode = 'P0001';
  end if;
  if p_price_usd is null or p_price_usd <= 0 then
    raise exception 'O valor de aquisição tem de ser positivo.' using errcode = 'P0001';
  end if;
  if p_participation_pct is null or p_participation_pct < 0 or p_participation_pct > 100 then
    raise exception 'A percentagem de participação tem de estar entre 0 e 100.' using errcode = 'P0001';
  end if;
  if p_threshold_pct is null or p_threshold_pct <= 0 then
    raise exception 'O limiar tem de ser positivo.' using errcode = 'P0001';
  end if;
  if p_fee_pct is null or p_fee_pct < 0 or p_fee_pct > 100 then
    raise exception 'A taxa tem de estar entre 0 e 100.' using errcode = 'P0001';
  end if;
  if p_bonus_pct is null or p_bonus_pct < 0 or p_bonus_pct > 100 then
    raise exception 'O bónus tem de estar entre 0 e 100.' using errcode = 'P0001';
  end if;
  if p_duration_days is null or p_duration_days <= 0 then
    raise exception 'A duração tem de ser positiva.' using errcode = 'P0001';
  end if;
  if p_ad_limit is not null and p_ad_limit < 0 then
    raise exception 'O limite de anúncios não pode ser negativo.' using errcode = 'P0001';
  end if;
  if p_daily_start_cap is not null and p_daily_start_cap < 0 then
    raise exception 'O limite diário não pode ser negativo.' using errcode = 'P0001';
  end if;

  if p_id is null then
    insert into public.participation_plans
      (code, name, description, price_usd, participation_pct, declaration_threshold_pct,
       declaration_fee_pct, declaration_bonus_pct, ad_limit, daily_start_cap,
       duration_days, terms_version, is_active, sort_order)
    values
      (v_code, trim(p_name), trim(coalesce(p_description, '')), p_price_usd, p_participation_pct,
       p_threshold_pct, p_fee_pct, p_bonus_pct, coalesce(p_ad_limit, 0),
       coalesce(p_daily_start_cap, 0), p_duration_days,
       coalesce(nullif(trim(p_terms_version), ''), '2026-12-15'),
       coalesce(p_is_active, false), coalesce(p_sort_order, 0))
    returning * into v_row;

    perform public.write_audit(
      'participation_plan.created', 'participation_plans', v_row.id,
      'Plano de participação criado', null, to_jsonb(v_row)
    );
    return to_jsonb(v_row);
  end if;

  select * into v_row from public.participation_plans where id = p_id for update;
  if v_row.id is null then
    raise exception 'Plano não encontrado.' using errcode = 'P0001';
  end if;
  v_before := to_jsonb(v_row);

  update public.participation_plans
  set code = v_code,
      name = trim(p_name),
      description = trim(coalesce(p_description, '')),
      price_usd = p_price_usd,
      participation_pct = p_participation_pct,
      declaration_threshold_pct = p_threshold_pct,
      declaration_fee_pct = p_fee_pct,
      declaration_bonus_pct = p_bonus_pct,
      ad_limit = coalesce(p_ad_limit, 0),
      daily_start_cap = coalesce(p_daily_start_cap, 0),
      duration_days = p_duration_days,
      terms_version = coalesce(nullif(trim(p_terms_version), ''), '2026-12-15'),
      is_active = coalesce(p_is_active, false),
      sort_order = coalesce(p_sort_order, 0)
  where id = p_id
  returning * into v_row;

  perform public.write_audit(
    'participation_plan.updated', 'participation_plans', v_row.id,
    'Plano de participação atualizado', v_before, to_jsonb(v_row)
  );
  return to_jsonb(v_row);
end;
$$;

revoke all on function public.admin_save_participation_plan(uuid, text, text, text, numeric, numeric, numeric, numeric, numeric, integer, integer, integer, text, boolean, integer) from public;
grant execute on function public.admin_save_participation_plan(uuid, text, text, text, numeric, numeric, numeric, numeric, numeric, integer, integer, integer, text, boolean, integer) to authenticated;

-- Cálculos ------------------------------------------------------------------

create or replace function public._participation_declaration_status(p_purchase_id uuid)
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_purchase public.participation_purchases;
  v_latest text;
begin
  select * into v_purchase from public.participation_purchases where id = p_purchase_id;
  if v_purchase.id is null then
    return 'not_eligible';
  end if;

  select status into v_latest
  from public.declaration_records
  where purchase_id = p_purchase_id
  order by created_at desc
  limit 1;

  if v_latest = 'completed' then
    return 'completed';
  elsif v_latest = 'payment_pending' then
    return 'payment_pending';
  elsif v_latest = 'required' then
    return 'required';
  end if;

  if v_purchase.return_accrued >= v_purchase.threshold_amount then
    return 'required';
  elsif v_purchase.return_accrued >= round(v_purchase.threshold_amount * v_purchase.declaration_near_limit_pct / 100, 2) then
    return 'near_limit';
  end if;
  return 'not_eligible';
end;
$$;

revoke all on function public._participation_declaration_status(uuid) from public;

create or replace function public._participation_weekly_total(
  p_user_id uuid,
  p_currency text,
  p_start date,
  p_end date
)
returns numeric
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(sum(e.amount), 0)
  from public.user_earnings e
  where e.user_id = p_user_id
    and e.currency = p_currency
    and e.status = 'approved'
    and (e.created_at at time zone 'Africa/Luanda')::date between p_start and p_end;
$$;

revoke all on function public._participation_weekly_total(uuid, text, date, date) from public;

-- Resumo do utilizador ------------------------------------------------------

create or replace function public.my_participation_summary()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles;
  v_finance public.finance_settings;
  v_week_start date;
  v_week_end date;
  v_weekly numeric;
begin
  if v_uid is null then
    raise exception 'Sessão necessária.' using errcode = '42501';
  end if;
  select * into v_profile from public.profiles where id = v_uid;
  if v_profile.id is null then
    raise exception 'Perfil não encontrado.' using errcode = 'P0001';
  end if;
  select * into v_finance from public.finance_settings where id = 1;
  v_week_start := date_trunc('week', (now() at time zone 'Africa/Luanda'))::date;
  v_week_end := v_week_start + 6;
  v_weekly := public._participation_weekly_total(v_uid, v_profile.currency, v_week_start, v_week_end);

  return jsonb_build_object(
    'currency', v_profile.currency,
    'participation_enabled', v_finance.participation_enabled,
    'declaration_enabled', v_finance.declaration_enabled,
    'settings', jsonb_build_object(
      'threshold_pct', v_finance.declaration_threshold_pct,
      'fee_pct', v_finance.declaration_fee_pct,
      'bonus_pct', v_finance.declaration_bonus_pct,
      'near_limit_pct', v_finance.declaration_near_limit_pct,
      'period_days', v_finance.declaration_period_days
    ),
    'week', jsonb_build_object('start', v_week_start, 'end', v_week_end),
    'weekly_total', v_weekly,
    'estimated_fee', round(v_weekly * v_finance.declaration_fee_pct / 100, 2),
    'purchases', coalesce((
      select jsonb_agg(
        to_jsonb(p) || jsonb_build_object(
          'declaration_status', public._participation_declaration_status(p.id),
          'percent_achieved', round(p.return_accrued / nullif(p.threshold_amount, 0) * 100, 2),
          'remaining_to_threshold', greatest(0, p.threshold_amount - p.return_accrued),
          'latest_declaration', (
            select to_jsonb(d)
            from public.declaration_records d
            where d.purchase_id = p.id
            order by d.created_at desc
            limit 1
          )
        ) order by p.created_at desc
      )
      from public.participation_purchases p
      where p.user_id = v_uid
    ), '[]'::jsonb),
    'declarations', coalesce((
      select jsonb_agg(to_jsonb(d) order by d.created_at desc)
      from public.declaration_records d
      where d.user_id = v_uid
    ), '[]'::jsonb),
    'seals', coalesce((
      select jsonb_agg(to_jsonb(s) order by s.issued_at desc)
      from public.declaration_seals s
      where s.user_id = v_uid
    ), '[]'::jsonb),
    'benefits', coalesce((
      select jsonb_agg(to_jsonb(b) order by b.created_at desc)
      from public.declaration_benefits b
      where b.user_id = v_uid
    ), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.my_participation_summary() from public;
grant execute on function public.my_participation_summary() to authenticated;

-- Compra --------------------------------------------------------------------

create or replace function public.purchase_participation_plan(
  p_plan_id uuid,
  p_reference text,
  p_paid_on date,
  p_proof_path text,
  p_accept_terms boolean
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles;
  v_plan public.participation_plans;
  v_finance public.finance_settings;
  v_rate numeric;
  v_currency text;
  v_amount_local numeric;
  v_purchase public.participation_purchases;
begin
  if v_uid is null then
    raise exception 'Sessão necessária.' using errcode = '42501';
  end if;
  select * into v_finance from public.finance_settings where id = 1;
  if not v_finance.participation_enabled then
    raise exception 'A participação está temporariamente indisponível.' using errcode = 'P0001';
  end if;
  if not coalesce(p_accept_terms, false) then
    raise exception 'Aceite os termos da participação antes de continuar.' using errcode = 'P0001';
  end if;

  select * into v_profile from public.profiles where id = v_uid;
  if v_profile.id is null then
    raise exception 'Perfil não encontrado.' using errcode = 'P0001';
  end if;
  if v_finance.participation_requires_kyc and v_profile.kyc_status <> 'verified' then
    raise exception 'A verificação de identidade tem de estar aprovada.' using errcode = 'P0001';
  end if;
  if v_profile.terms_accepted_at is null or v_profile.age_confirmed_at is null then
    raise exception 'Aceite os termos e confirme a idade antes de continuar.' using errcode = 'P0001';
  end if;

  select * into v_plan from public.participation_plans where id = p_plan_id and is_active;
  if v_plan.id is null then
    raise exception 'Plano de participação indisponível.' using errcode = 'P0001';
  end if;
  if length(trim(coalesce(p_reference, ''))) < 4 then
    raise exception 'Indique a referência da transferência.' using errcode = 'P0001';
  end if;
  if p_paid_on is null or p_paid_on > current_date then
    raise exception 'Indique uma data de transferência válida.' using errcode = 'P0001';
  end if;
  if coalesce(trim(p_proof_path), '') = '' then
    raise exception 'Anexe o comprovativo.' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.participation_purchases
    where user_id = v_uid and plan_id = p_plan_id and status = 'pending_payment'
  ) then
    raise exception 'Já tem uma compra pendente para este plano.' using errcode = 'P0001';
  end if;

  v_currency := upper(coalesce(nullif(trim(v_profile.currency), ''), public.currency_for_country(v_profile.country), 'USD'));
  select units_per_usd into v_rate from public.currency_rates where currency = v_currency;
  if v_rate is null or v_rate <= 0 then
    v_currency := 'USD';
    v_rate := 1;
  end if;
  v_amount_local := round(v_plan.price_usd * v_rate, 2);

  insert into public.participation_purchases
    (user_id, plan_id, plan_code, plan_name, amount_usd, amount_local, local_currency,
     exchange_rate, status, declaration_threshold_pct, declaration_fee_pct,
     declaration_bonus_pct, declaration_near_limit_pct, threshold_amount,
     ad_limit, daily_start_cap, duration_days, terms_version, accepted_at)
  values
    (v_uid, v_plan.id, v_plan.code, v_plan.name, v_plan.price_usd, v_amount_local, v_currency,
     v_rate, 'pending_payment', v_plan.declaration_threshold_pct, v_plan.declaration_fee_pct,
     v_plan.declaration_bonus_pct, v_finance.declaration_near_limit_pct,
     round(v_amount_local * v_plan.declaration_threshold_pct / 100, 2),
     v_plan.ad_limit, v_plan.daily_start_cap, v_plan.duration_days, v_plan.terms_version, now())
  returning * into v_purchase;

  insert into public.participation_payments
    (purchase_id, user_id, amount, currency, method, reference, paid_on, proof_path, status)
  values
    (v_purchase.id, v_uid, v_amount_local, v_currency, 'transfer', trim(p_reference),
     p_paid_on, trim(p_proof_path), 'submitted');

  perform public.write_audit(
    'participation.purchase_submitted', 'participation_purchases', v_purchase.id,
    trim(p_reference), null, to_jsonb(v_purchase)
  );
  return to_jsonb(v_purchase);
end;
$$;

revoke all on function public.purchase_participation_plan(uuid, text, date, text, boolean) from public;
grant execute on function public.purchase_participation_plan(uuid, text, date, text, boolean) to authenticated;

create or replace function public.admin_review_participation_payment(
  p_payment_id uuid,
  p_decision text,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_payment public.participation_payments;
  v_purchase public.participation_purchases;
  v_before jsonb;
begin
  if not public.can_finance(auth.uid()) then
    raise exception 'Sem permissão financeira.' using errcode = '42501';
  end if;
  if p_decision not in ('confirmed', 'rejected') then
    raise exception 'Decisão inválida.' using errcode = 'P0001';
  end if;
  if p_decision = 'rejected' and length(trim(coalesce(p_reason, ''))) < 3 then
    raise exception 'Indique o motivo da rejeição.' using errcode = 'P0001';
  end if;

  select * into v_payment from public.participation_payments where id = p_payment_id for update;
  if v_payment.id is null then
    raise exception 'Pagamento não encontrado.' using errcode = 'P0001';
  end if;
  if v_payment.status <> 'submitted' then
    raise exception 'Este pagamento já foi decidido.' using errcode = 'P0001';
  end if;

  select * into v_purchase from public.participation_purchases where id = v_payment.purchase_id for update;
  v_before := jsonb_build_object('payment', v_payment.status, 'purchase', v_purchase.status);

  update public.participation_payments
  set status = p_decision,
      review_reason = nullif(trim(coalesce(p_reason, '')), ''),
      reviewed_by = auth.uid(),
      reviewed_at = now()
  where id = p_payment_id;

  if p_decision = 'confirmed' then
    update public.participation_purchases
    set status = 'active',
        started_at = coalesce(started_at, now()),
        expires_at = coalesce(expires_at, now() + make_interval(days => duration_days))
    where id = v_purchase.id;
  else
    update public.participation_purchases
    set status = 'cancelled'
    where id = v_purchase.id;
  end if;

  perform public.write_audit(
    'participation.payment_' || p_decision, 'participation_payments', p_payment_id,
    trim(coalesce(p_reason, '')), v_before,
    jsonb_build_object('payment', p_decision, 'purchase_id', v_purchase.id)
  );
end;
$$;

revoke all on function public.admin_review_participation_payment(uuid, text, text) from public;
grant execute on function public.admin_review_participation_payment(uuid, text, text) to authenticated;

-- Crédito de retorno --------------------------------------------------------

create or replace function public.admin_credit_participation_return(
  p_purchase_id uuid,
  p_amount numeric,
  p_description text,
  p_idempotency_key text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_purchase public.participation_purchases;
  v_existing public.participation_returns;
  v_return public.participation_returns;
  v_earning_id uuid;
begin
  if not public.can_finance(auth.uid()) then
    raise exception 'Sem permissão financeira.' using errcode = '42501';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'Indique um valor positivo.' using errcode = 'P0001';
  end if;

  if coalesce(trim(p_idempotency_key), '') <> '' then
    select * into v_existing from public.participation_returns where idempotency_key = trim(p_idempotency_key);
    if v_existing.id is not null then
      return to_jsonb(v_existing);
    end if;
  end if;

  select * into v_purchase from public.participation_purchases where id = p_purchase_id for update;
  if v_purchase.id is null then
    raise exception 'Compra de participação não encontrada.' using errcode = 'P0001';
  end if;
  if v_purchase.status <> 'active' then
    raise exception 'A compra não está ativa.' using errcode = 'P0001';
  end if;

  insert into public.participation_returns
    (purchase_id, user_id, amount, currency, source_type, description,
     idempotency_key, created_by)
  values
    (v_purchase.id, v_purchase.user_id, p_amount, v_purchase.local_currency, 'manual',
     coalesce(nullif(trim(p_description), ''), 'Retorno de participação'),
     nullif(trim(p_idempotency_key), ''), auth.uid())
  returning * into v_return;

  insert into public.user_earnings
    (user_id, amount, currency, status, source_type, source_id, description,
     created_by, approved_by, approved_at)
  values
    (v_purchase.user_id, p_amount, v_purchase.local_currency, 'approved',
     'participation_return', v_return.id,
     coalesce(nullif(trim(p_description), ''), 'Retorno de participação'),
     auth.uid(), auth.uid(), now())
  returning id into v_earning_id;

  update public.participation_returns set earning_id = v_earning_id where id = v_return.id;
  update public.participation_purchases
  set return_accrued = return_accrued + p_amount
  where id = v_purchase.id;

  perform public._post_financial_transaction(
    'adjustment', 'participation_returns', v_return.id,
    'Retorno de participação', v_purchase.local_currency,
    'participation_return:' || v_return.id::text || ':liability',
    'platform_expense', 'user_wallet_liability', p_amount
  );

  perform public.write_audit(
    'participation.return_credited', 'participation_returns', v_return.id,
    coalesce(p_description, ''), null,
    jsonb_build_object('purchase_id', v_purchase.id, 'amount', p_amount,
      'currency', v_purchase.local_currency)
  );

  return to_jsonb(v_return) || jsonb_build_object('earning_id', v_earning_id);
end;
$$;

revoke all on function public.admin_credit_participation_return(uuid, numeric, text, text) from public;
grant execute on function public.admin_credit_participation_return(uuid, numeric, text, text) to authenticated;

-- Declaração ----------------------------------------------------------------

create or replace function public.submit_participation_declaration(
  p_purchase_id uuid,
  p_period_start date,
  p_period_end date,
  p_reference text,
  p_paid_on date,
  p_proof_path text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_purchase public.participation_purchases;
  v_finance public.finance_settings;
  v_days integer;
  v_total numeric;
  v_fee numeric;
  v_revision integer;
  v_declaration public.declaration_records;
  v_payment public.declaration_payments;
begin
  if v_uid is null then
    raise exception 'Sessão necessária.' using errcode = '42501';
  end if;
  select * into v_finance from public.finance_settings where id = 1;
  if not v_finance.declaration_enabled then
    raise exception 'A declaração está temporariamente indisponível.' using errcode = 'P0001';
  end if;

  select * into v_purchase
  from public.participation_purchases
  where id = p_purchase_id and user_id = v_uid
  for update;
  if v_purchase.id is null then
    raise exception 'Compra de participação não encontrada.' using errcode = 'P0001';
  end if;
  if v_purchase.status <> 'active' then
    raise exception 'A compra não está ativa.' using errcode = 'P0001';
  end if;
  if v_purchase.return_accrued < v_purchase.threshold_amount then
    raise exception 'A declaração ainda não é obrigatória para esta compra.' using errcode = 'P0001';
  end if;

  v_days := coalesce(v_finance.declaration_period_days, 7);
  if p_period_start is null or p_period_end is null
     or p_period_end <> p_period_start + (v_days - 1) then
    raise exception 'O período tem de ter exatamente % dias.', v_days using errcode = 'P0001';
  end if;
  if p_period_end > (now() at time zone 'Africa/Luanda')::date then
    raise exception 'O período não pode terminar no futuro.' using errcode = 'P0001';
  end if;
  if length(trim(coalesce(p_reference, ''))) < 4 then
    raise exception 'Indique a referência do pagamento.' using errcode = 'P0001';
  end if;
  if p_paid_on is null or p_paid_on > current_date then
    raise exception 'Indique uma data de pagamento válida.' using errcode = 'P0001';
  end if;
  if coalesce(trim(p_proof_path), '') = '' then
    raise exception 'Anexe o comprovativo.' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.declaration_records
    where purchase_id = p_purchase_id and period_start = p_period_start
      and status in ('payment_pending', 'completed')
  ) then
    raise exception 'Já existe uma declaração para este período.' using errcode = 'P0001';
  end if;

  v_total := public._participation_weekly_total(v_uid, v_purchase.local_currency, p_period_start, p_period_end);
  if v_total <= 0 then
    raise exception 'Não há transações aprovadas neste período.' using errcode = 'P0001';
  end if;
  v_fee := round(v_total * v_purchase.declaration_fee_pct / 100, 2);
  v_revision := coalesce((
    select max(revision) from public.declaration_records
    where purchase_id = p_purchase_id and period_start = p_period_start
  ), 0) + 1;

  insert into public.declaration_records
    (purchase_id, user_id, period_start, period_end, revision, transactions_total,
     fee_pct, fee_amount, currency, status, snapshot)
  values
    (p_purchase_id, v_uid, p_period_start, p_period_end, v_revision, v_total,
     v_purchase.declaration_fee_pct, v_fee, v_purchase.local_currency, 'payment_pending',
     jsonb_build_object(
       'period_start', p_period_start,
       'period_end', p_period_end,
       'weekly_total', v_total,
       'fee_pct', v_purchase.declaration_fee_pct,
       'fee_amount', v_fee,
       'earnings', coalesce((
         select jsonb_agg(jsonb_build_object(
           'id', e.id, 'amount', e.amount, 'currency', e.currency,
           'source_type', e.source_type, 'description', e.description,
           'created_at', e.created_at
         ) order by e.created_at)
         from public.user_earnings e
         where e.user_id = v_uid
           and e.currency = v_purchase.local_currency
           and e.status = 'approved'
           and (e.created_at at time zone 'Africa/Luanda')::date between p_period_start and p_period_end
       ), '[]'::jsonb)
     ))
  returning * into v_declaration;

  insert into public.declaration_payments
    (declaration_id, user_id, amount, currency, method, reference, paid_on, proof_path, status)
  values
    (v_declaration.id, v_uid, v_fee, v_purchase.local_currency, 'transfer',
     trim(p_reference), p_paid_on, trim(p_proof_path), 'submitted')
  returning * into v_payment;

  update public.declaration_records set payment_id = v_payment.id where id = v_declaration.id;
  v_declaration.payment_id := v_payment.id;

  perform public.write_audit(
    'declaration.submitted', 'declaration_records', v_declaration.id,
    trim(p_reference), null,
    jsonb_build_object('purchase_id', p_purchase_id, 'period_start', p_period_start,
      'period_end', p_period_end, 'transactions_total', v_total, 'fee_amount', v_fee)
  );

  return to_jsonb(v_declaration) || jsonb_build_object('payment', to_jsonb(v_payment));
end;
$$;

revoke all on function public.submit_participation_declaration(uuid, date, date, text, date, text) from public;
grant execute on function public.submit_participation_declaration(uuid, date, date, text, date, text) to authenticated;

create or replace function public.admin_review_declaration_payment(
  p_declaration_id uuid,
  p_decision text,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_declaration public.declaration_records;
  v_payment public.declaration_payments;
  v_purchase public.participation_purchases;
  v_plan public.participation_plans;
  v_seal_id uuid;
  v_store_id uuid;
  v_ad_bonus integer;
  v_cap_bonus integer;
  v_before jsonb;
begin
  if not public.can_finance(auth.uid()) then
    raise exception 'Sem permissão financeira.' using errcode = '42501';
  end if;
  if p_decision not in ('confirmed', 'rejected') then
    raise exception 'Decisão inválida.' using errcode = 'P0001';
  end if;
  if p_decision = 'rejected' and length(trim(coalesce(p_reason, ''))) < 3 then
    raise exception 'Indique o motivo da rejeição.' using errcode = 'P0001';
  end if;

  select * into v_declaration from public.declaration_records where id = p_declaration_id for update;
  if v_declaration.id is null then
    raise exception 'Declaração não encontrada.' using errcode = 'P0001';
  end if;
  if v_declaration.status <> 'payment_pending' then
    raise exception 'Esta declaração não está pendente.' using errcode = 'P0001';
  end if;
  select * into v_payment from public.declaration_payments where declaration_id = p_declaration_id for update;
  if v_payment.id is null or v_payment.status <> 'submitted' then
    raise exception 'Pagamento da declaração não está pendente.' using errcode = 'P0001';
  end if;

  select * into v_purchase from public.participation_purchases where id = v_declaration.purchase_id;
  select * into v_plan from public.participation_plans where id = v_purchase.plan_id;
  v_before := jsonb_build_object('declaration', v_declaration.status, 'payment', v_payment.status);

  update public.declaration_payments
  set status = p_decision,
      review_reason = nullif(trim(coalesce(p_reason, '')), ''),
      reviewed_by = auth.uid(),
      reviewed_at = now()
  where id = v_payment.id;

  if p_decision = 'confirmed' then
    update public.declaration_records
    set status = 'completed'
    where id = p_declaration_id;

    insert into public.declaration_seals
      (declaration_id, user_id, purchase_id, code, issued_at, valid_until, status)
    values
      (p_declaration_id, v_declaration.user_id, v_declaration.purchase_id,
       'SELO-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)),
       now(), now() + interval '365 days', 'active')
    returning id into v_seal_id;

    update public.declaration_records set seal_id = v_seal_id where id = p_declaration_id;

    select id into v_store_id
    from public.stores
    where owner_id = v_declaration.user_id and status = 'active'
    order by created_at
    limit 1;

    v_ad_bonus := floor(coalesce(v_plan.ad_limit, 0) * v_purchase.declaration_bonus_pct / 100)::integer;
    v_cap_bonus := floor(coalesce(v_plan.daily_start_cap, 0) * v_purchase.declaration_bonus_pct / 100)::integer;

    insert into public.declaration_benefits
      (declaration_id, user_id, purchase_id, store_id, bonus_pct,
       ad_limit_bonus, daily_start_cap_bonus, status, expires_at)
    values
      (p_declaration_id, v_declaration.user_id, v_declaration.purchase_id, v_store_id,
       v_purchase.declaration_bonus_pct, v_ad_bonus, v_cap_bonus, 'pending',
       now() + interval '30 days')
    on conflict (declaration_id) do nothing;

    if v_declaration.fee_amount > 0 then
      perform public._post_financial_transaction(
        'adjustment', 'declaration_payments', v_payment.id,
        'Taxa de declaração', v_declaration.currency,
        'declaration_fee:' || v_payment.id::text || ':revenue',
        'platform_profit', 'platform_revenue', v_declaration.fee_amount
      );
    end if;
  else
    update public.declaration_records
    set status = 'required'
    where id = p_declaration_id;
  end if;

  perform public.write_audit(
    'declaration.' || p_decision, 'declaration_records', p_declaration_id,
    trim(coalesce(p_reason, '')), v_before,
    jsonb_build_object('declaration', p_decision, 'payment_id', v_payment.id,
      'seal_id', v_seal_id)
  );
end;
$$;

revoke all on function public.admin_review_declaration_payment(uuid, text, text) from public;
grant execute on function public.admin_review_declaration_payment(uuid, text, text) to authenticated;

-- Visão administrativa ------------------------------------------------------

create or replace function public.admin_participation_overview()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.can_finance(auth.uid()) then
    raise exception 'Sem permissão financeira.' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'purchase_id', p.id,
      'user_id', p.user_id,
      'user_name', pr.full_name,
      'user_email', pr.email,
      'plan_code', p.plan_code,
      'plan_name', p.plan_name,
      'amount_local', p.amount_local,
      'currency', p.local_currency,
      'return_accrued', p.return_accrued,
      'threshold_amount', p.threshold_amount,
      'percent_achieved', round(p.return_accrued / nullif(p.threshold_amount, 0) * 100, 2),
      'declaration_status', public._participation_declaration_status(p.id),
      'status', p.status,
      'created_at', p.created_at,
      'latest_declaration', (
        select to_jsonb(d) from public.declaration_records d
        where d.purchase_id = p.id order by d.created_at desc limit 1
      ),
      'latest_payment', (
        select to_jsonb(dp) from public.declaration_payments dp
        where dp.user_id = p.user_id
          and dp.declaration_id in (select id from public.declaration_records where purchase_id = p.id)
        order by dp.created_at desc limit 1
      ),
      'latest_seal', (
        select to_jsonb(s) from public.declaration_seals s
        where s.purchase_id = p.id order by s.issued_at desc limit 1
      ),
      'latest_benefit', (
        select to_jsonb(b) from public.declaration_benefits b
        where b.purchase_id = p.id order by b.created_at desc limit 1
      )
    ) order by p.created_at desc)
    from public.participation_purchases p
    join public.profiles pr on pr.id = p.user_id
  ), '[]'::jsonb);
end;
$$;

revoke all on function public.admin_participation_overview() from public;
grant execute on function public.admin_participation_overview() to authenticated;

notify pgrst, 'reload schema';
