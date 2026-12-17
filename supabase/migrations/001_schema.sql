-- TikTok CashPay — 001 — Esquema base
-- Modelo de dados do documento 06 (Arquitetura Supabase).
-- Idempotente: pode ser executado mais de uma vez.

create extension if not exists pgcrypto;

do $$
begin
  if not exists (select 1 from pg_type where typname = 'store_status') then
    create type public.store_status as enum
      ('draft', 'payment_pending', 'under_review', 'active', 'suspended', 'rejected', 'closed');
  end if;
  if not exists (select 1 from pg_type where typname = 'join_status') then
    create type public.join_status as enum
      ('initiated', 'proof_submitted', 'under_review', 'confirmed', 'rejected', 'refunded');
  end if;
  if not exists (select 1 from pg_type where typname = 'ad_status') then
    create type public.ad_status as enum
      ('draft', 'submitted', 'under_review', 'approved', 'active', 'paused', 'rejected', 'archived');
  end if;
  if not exists (select 1 from pg_type where typname = 'payout_status') then
    create type public.payout_status as enum
      ('draft', 'submitted', 'under_review', 'verified', 'rejected', 'disabled');
  end if;
  if not exists (select 1 from pg_type where typname = 'sale_status') then
    create type public.sale_status as enum
      ('created', 'awaiting_payment', 'payment_reported', 'confirmed', 'cancelled', 'disputed');
  end if;
  if not exists (select 1 from pg_type where typname = 'bank_status') then
    create type public.bank_status as enum ('active', 'inactive');
  end if;
  if not exists (select 1 from pg_type where typname = 'app_role') then
    create type public.app_role as enum ('admin', 'finance', 'moderator', 'support');
  end if;
  if not exists (select 1 from pg_type where typname = 'distribution_event') then
    create type public.distribution_event as enum ('start', 'complete', 'abandon', 'complaint');
  end if;
end
$$;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Perfis -------------------------------------------------------------------

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  email text not null,
  country text not null default 'Angola',
  phone text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists profiles_email_idx on public.profiles (lower(email));

create table if not exists public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  role public.app_role not null,
  created_at timestamptz not null default now(),
  unique (user_id, role)
);

create index if not exists user_roles_user_idx on public.user_roles (user_id);

-- Lojas --------------------------------------------------------------------

create table if not exists public.stores (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete restrict,
  name text not null,
  slug text not null unique,
  description text not null default '',
  country text not null,
  status public.store_status not null default 'draft',
  ad_limit integer not null default 3 check (ad_limit between 1 and 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists stores_owner_idx on public.stores (owner_id);
create index if not exists stores_status_idx on public.stores (status);
create index if not exists stores_country_idx on public.stores (country);

create table if not exists public.store_members (
  store_id uuid not null references public.stores (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null default 'manager' check (role in ('owner', 'manager')),
  created_at timestamptz not null default now(),
  primary key (store_id, user_id)
);

-- Bancos e adesão ----------------------------------------------------------

create table if not exists public.platform_bank_accounts (
  id uuid primary key default gen_random_uuid(),
  country text not null,
  bank_name text not null,
  account_holder text not null,
  currency text not null default 'AOA',
  account_number text not null,
  instructions text not null default '',
  is_preferred boolean not null default false,
  status public.bank_status not null default 'active',
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists platform_bank_preferred_idx
  on public.platform_bank_accounts (country, currency)
  where is_preferred and status = 'active';

create index if not exists platform_bank_country_idx on public.platform_bank_accounts (country, currency);

create table if not exists public.store_payout_accounts (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null unique references public.stores (id) on delete cascade,
  bank_name text not null,
  account_holder text not null,
  country text not null,
  currency text not null,
  account_number text not null,
  status public.payout_status not null default 'submitted',
  review_reason text,
  reviewed_by uuid references public.profiles (id),
  reviewed_at timestamptz,
  updated_at timestamptz not null default now()
);

create table if not exists public.store_join_payments (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null unique references public.stores (id) on delete cascade,
  requested_by uuid not null references public.profiles (id),
  amount_usd numeric(10, 2) not null default 25 check (amount_usd > 0),
  currency text not null default 'USD',
  reference text not null default '',
  paid_on date,
  proof_path text,
  bank_account_id uuid references public.platform_bank_accounts (id),
  status public.join_status not null default 'initiated',
  review_reason text,
  reviewed_by uuid references public.profiles (id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists join_payments_status_idx on public.store_join_payments (status);
create index if not exists join_payments_created_idx on public.store_join_payments (created_at desc);

-- Inventário ---------------------------------------------------------------

create table if not exists public.ads (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores (id) on delete cascade,
  title text not null,
  description text not null default '',
  video_url text not null,
  category text not null,
  price numeric(14, 2) not null default 0 check (price >= 0),
  currency text not null default 'AOA',
  status public.ad_status not null default 'draft',
  rejection_reason text,
  submitted_at timestamptz,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists ads_store_idx on public.ads (store_id);
create index if not exists ads_status_idx on public.ads (status);
create index if not exists ads_category_idx on public.ads (category);
create index if not exists ads_created_idx on public.ads (created_at desc);

create table if not exists public.ad_reviews (
  id uuid primary key default gen_random_uuid(),
  ad_id uuid not null references public.ads (id) on delete cascade,
  reviewer_id uuid references public.profiles (id),
  reviewer_name text not null default '',
  decision text not null check (decision in ('approved', 'rejected', 'changes_requested')),
  reason text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists ad_reviews_ad_idx on public.ad_reviews (ad_id);

create table if not exists public.store_sales (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores (id) on delete cascade,
  ad_id uuid references public.ads (id) on delete set null,
  buyer_name text not null,
  buyer_contact text not null default '',
  amount numeric(14, 2) not null check (amount > 0),
  currency text not null default 'AOA',
  status public.sale_status not null default 'created',
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists sales_store_idx on public.store_sales (store_id);
create index if not exists sales_status_idx on public.store_sales (status);

-- Distribuição e métricas --------------------------------------------------

create table if not exists public.distribution_rules (
  id integer primary key default 1 check (id = 1),
  frequency_cap_per_hour integer not null default 3 check (frequency_cap_per_hour between 1 and 20),
  min_quality_score numeric(4, 3) not null default 0.35 check (min_quality_score between 0 and 1),
  max_share_per_store_pct numeric(5, 2) not null default 45 check (max_share_per_store_pct between 10 and 100),
  updated_by uuid references public.profiles (id),
  updated_at timestamptz not null default now()
);

insert into public.distribution_rules (id)
values (1)
on conflict (id) do nothing;

create table if not exists public.ad_distributions (
  id uuid primary key default gen_random_uuid(),
  ad_id uuid not null references public.ads (id) on delete cascade,
  store_id uuid not null references public.stores (id) on delete cascade,
  event public.distribution_event not null,
  watched_seconds integer not null default 0 check (watched_seconds >= 0),
  viewer_ref text not null,
  created_at timestamptz not null default now()
);

create index if not exists distributions_ad_idx on public.ad_distributions (ad_id, created_at desc);
create index if not exists distributions_store_idx on public.ad_distributions (store_id, created_at desc);
create index if not exists distributions_viewer_idx on public.ad_distributions (viewer_ref, created_at desc);

create table if not exists public.ad_metrics (
  ad_id uuid primary key references public.ads (id) on delete cascade,
  impressions bigint not null default 0,
  starts bigint not null default 0,
  completions bigint not null default 0,
  abandonments bigint not null default 0,
  complaints bigint not null default 0,
  avg_watched_seconds numeric(8, 2) not null default 0,
  source text not null default 'player',
  updated_at timestamptz not null default now()
);

-- Auditoria ----------------------------------------------------------------

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles (id) on delete set null,
  actor_name text not null default 'sistema',
  action text not null,
  entity text not null,
  entity_id uuid,
  reason text,
  before jsonb,
  after jsonb,
  created_at timestamptz not null default now()
);

create index if not exists audit_created_idx on public.audit_logs (created_at desc);
create index if not exists audit_entity_idx on public.audit_logs (entity, entity_id);

-- Perfil criado automaticamente no registo --------------------------------

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, email, country)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'country', 'Angola')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- updated_at -----------------------------------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array[
    'profiles', 'stores', 'platform_bank_accounts', 'store_payout_accounts',
    'store_join_payments', 'ads', 'store_sales', 'distribution_rules'
  ]
  loop
    execute format('drop trigger if exists set_updated_at on public.%I', t);
    execute format(
      'create trigger set_updated_at before update on public.%I for each row execute function public.set_updated_at()',
      t
    );
  end loop;
end
$$;

-- Limite de anúncios aplicado no servidor ----------------------------------

create or replace function public.enforce_ad_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_limit integer;
  v_store_status public.store_status;
  v_active integer;
begin
  if new.status = 'active' and coalesce(old.status, 'draft') <> 'active' then
    select ad_limit, status into v_limit, v_store_status from public.stores where id = new.store_id;
    if v_store_status is distinct from 'active' then
      raise exception 'A loja não está ativa.' using errcode = 'P0001';
    end if;
    if new.status = 'active' and coalesce(old.status, 'draft') not in ('approved', 'paused') then
      raise exception 'Só anúncios aprovados podem ser ativados.' using errcode = 'P0001';
    end if;
    select count(*) into v_active
    from public.ads
    where store_id = new.store_id and status = 'active' and id <> new.id;
    if v_active >= v_limit then
      raise exception 'Limite de % anúncios ativos atingido.', v_limit using errcode = 'P0001';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists enforce_ad_limit on public.ads;
create trigger enforce_ad_limit
  before update of status on public.ads
  for each row execute function public.enforce_ad_limit();

-- Métricas agregadas a partir dos eventos -----------------------------------

create or replace function public.apply_ad_event()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count bigint;
begin
  insert into public.ad_metrics (ad_id) values (new.ad_id)
  on conflict (ad_id) do nothing;

  update public.ad_metrics
  set impressions = impressions + case when new.event = 'start' then 1 else 0 end,
      starts = starts + case when new.event = 'start' then 1 else 0 end,
      completions = completions + case when new.event = 'complete' then 1 else 0 end,
      abandonments = abandonments + case when new.event = 'abandon' then 1 else 0 end,
      complaints = complaints + case when new.event = 'complaint' then 1 else 0 end,
      updated_at = now()
  where ad_id = new.ad_id;

  if new.event = 'start' then
    update public.ad_metrics
    set avg_watched_seconds = round(
      ((avg_watched_seconds * greatest(impressions - 1, 0)) + new.watched_seconds) / greatest(impressions, 1),
      2
    )
    where ad_id = new.ad_id;
  else
    select count(*) into v_count from public.ad_distributions where ad_id = new.ad_id;
    update public.ad_metrics
    set avg_watched_seconds = round(
      ((avg_watched_seconds * greatest(v_count - 1, 0)) + new.watched_seconds) / greatest(v_count, 1),
      2
    )
    where ad_id = new.ad_id;
  end if;

  return new;
end;
$$;

drop trigger if exists apply_ad_event on public.ad_distributions;
create trigger apply_ad_event
  after insert on public.ad_distributions
  for each row execute function public.apply_ad_event();

-- Vistas --------------------------------------------------------------------

create or replace view public.v_ads_full
with (security_invoker = true) as
select
  a.id, a.store_id, a.title, a.description, a.video_url, a.category, a.price, a.currency,
  a.status, a.rejection_reason, a.submitted_at, a.approved_at, a.created_at,
  s.name as store_name, s.slug as store_slug, s.country as store_country, s.status as store_status,
  jsonb_build_object(
    'impressions', coalesce(m.impressions, 0),
    'starts', coalesce(m.starts, 0),
    'completions', coalesce(m.completions, 0),
    'abandonments', coalesce(m.abandonments, 0),
    'complaints', coalesce(m.complaints, 0),
    'avg_watched_seconds', coalesce(m.avg_watched_seconds, 0)
  ) as metrics
from public.ads a
join public.stores s on s.id = a.store_id
left join public.ad_metrics m on m.ad_id = a.id;

create or replace view public.v_public_ads
with (security_invoker = true) as
select * from public.v_ads_full
where status = 'active' and store_status = 'active';

create or replace view public.v_public_stores
with (security_invoker = true) as
select
  s.id, s.owner_id, p.full_name as owner_name, s.name, s.slug, s.description, s.country,
  s.status, s.ad_limit, s.created_at,
  (select count(*) from public.ads a where a.store_id = s.id and a.status = 'active') as active_ads
from public.stores s
join public.profiles p on p.id = s.owner_id
where s.status = 'active';

create or replace view public.v_my_stores
with (security_invoker = true) as
select
  s.id, s.owner_id, p.full_name as owner_name, s.name, s.slug, s.description, s.country,
  s.status, s.ad_limit, s.created_at,
  (select count(*) from public.ads a where a.store_id = s.id and a.status = 'active') as active_ads
from public.stores s
join public.profiles p on p.id = s.owner_id;

create or replace view public.v_admin_stores
with (security_invoker = true) as
select
  s.id, s.owner_id, p.full_name as owner_name, s.name, s.slug, s.description, s.country,
  s.status, s.ad_limit, s.created_at,
  (select count(*) from public.ads a where a.store_id = s.id and a.status = 'active') as active_ads
from public.stores s
join public.profiles p on p.id = s.owner_id;

create or replace view public.v_join_payments
with (security_invoker = true) as
select
  j.id, j.store_id, s.name as store_name, j.requested_by, j.amount_usd, j.currency,
  j.reference, j.paid_on, j.proof_path, j.bank_account_id, j.status, j.review_reason,
  j.reviewed_by, rp.full_name as reviewed_by_name, j.reviewed_at, j.created_at
from public.store_join_payments j
join public.stores s on s.id = j.store_id
left join public.profiles rp on rp.id = j.reviewed_by;
