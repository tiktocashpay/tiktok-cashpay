-- TikTok CashPay — 043 — Gestão de publicidade externa: esquema
-- O gestor é uma loja ativa com plano elegível. As empresas externas pedem
-- publicidade pelo link público da loja e pagam diretamente ao gestor.

-- Limites por plano ---------------------------------------------------------

alter table public.subscription_plans
  add column if not exists external_ad_limit integer not null default 0
    check (external_ad_limit between 0 and 1000),
  add column if not exists external_redotpay boolean not null default false;

update public.subscription_plans
set external_ad_limit = case code
      when 'loja_semestral' then 0
      when 'plano_2' then 5
      when 'plano_3' then 15
      when 'plano_4' then 30
      else external_ad_limit
    end,
    external_redotpay = (code = 'plano_4')
where external_ad_limit = 0 and external_redotpay = false;

-- Prazos operacionais -------------------------------------------------------

alter table public.platform_settings
  add column if not exists store_request_hours integer not null default 48
    check (store_request_hours between 1 and 720),
  add column if not exists external_ad_review_hours integer not null default 24
    check (external_ad_review_hours between 1 and 720),
  add column if not exists external_payment_confirm_hours integer not null default 48
    check (external_payment_confirm_hours between 1 and 720),
  add column if not exists external_payment_suspension_days integer not null default 10
    check (external_payment_suspension_days between 1 and 90);

alter table public.store_join_payments
  add column if not exists review_due_at timestamptz;

create or replace function public.set_join_review_due_at()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_hours integer;
begin
  select store_request_hours into v_hours from public.platform_settings where id = 1;
  if tg_op = 'INSERT' or (
    new.status in ('proof_submitted', 'under_review')
    and old.status is distinct from new.status
  ) then
    new.review_due_at := now() + make_interval(hours => coalesce(v_hours, 48));
  end if;
  return new;
end;
$$;

drop trigger if exists set_join_review_due_at on public.store_join_payments;
create trigger set_join_review_due_at
  before insert or update of status on public.store_join_payments
  for each row execute function public.set_join_review_due_at();

update public.store_join_payments p
set review_due_at = coalesce(p.updated_at, p.created_at, now())
  + make_interval(hours => coalesce((select store_request_hours from public.platform_settings where id = 1), 48))
where p.status in ('proof_submitted', 'under_review')
  and p.review_due_at is null;

-- Anúncios externos --------------------------------------------------------

alter table public.ads
  add column if not exists is_external boolean not null default false,
  add column if not exists external_company_name text,
  add column if not exists external_request_id uuid;

create index if not exists ads_external_idx
  on public.ads (is_external, status, created_at desc);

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
  ) as metrics,
  a.is_external, a.external_company_name, a.external_request_id
from public.ads a
join public.stores s on s.id = a.store_id
left join public.ad_metrics m on m.ad_id = a.id;

create or replace view public.v_public_ads
with (security_invoker = true) as
select * from public.v_ads_full
where status = 'active' and store_status = 'active';

grant select on public.v_ads_full to anon, authenticated;

-- Configuração do gestor ----------------------------------------------------

create table if not exists public.external_ad_manager_settings (
  store_id uuid primary key references public.stores (id) on delete cascade,
  headline text not null default 'Publicidade com alcance real',
  description text not null default '',
  benefits jsonb not null default '[]'::jsonb,
  price_amount numeric(14, 2) not null default 0 check (price_amount >= 0),
  currency text not null default 'USD',
  payment_instructions text not null default '',
  is_active boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists set_updated_at on public.external_ad_manager_settings;
create trigger set_updated_at
  before update on public.external_ad_manager_settings
  for each row execute function public.set_updated_at();

-- Métodos de recebimento do gestor -----------------------------------------

create table if not exists public.external_payout_methods (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores (id) on delete cascade,
  method text not null check (method in ('bank_transfer', 'paypal', 'redotpay', 'visa')),
  label text not null default '',
  account_holder text not null default '',
  account_number text not null default '',
  bank_name text not null default '',
  country text not null default '',
  currency text not null default 'USD',
  details jsonb not null default '{}'::jsonb,
  is_default boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists external_payout_methods_store_idx
  on public.external_payout_methods (store_id, is_active, method);
create unique index if not exists external_payout_methods_default_idx
  on public.external_payout_methods (store_id)
  where is_default and is_active;

drop trigger if exists set_updated_at on public.external_payout_methods;
create trigger set_updated_at
  before update on public.external_payout_methods
  for each row execute function public.set_updated_at();

-- Pedidos de publicidade externa -------------------------------------------

create table if not exists public.external_ad_requests (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default ('EXT-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10))),
  public_token uuid not null unique default gen_random_uuid(),
  manager_store_id uuid not null references public.stores (id) on delete cascade,
  manager_id uuid not null references public.profiles (id) on delete restrict,
  company_name text not null,
  contact_name text not null default '',
  contact_email text not null,
  contact_phone text not null default '',
  video_url text not null,
  company_description text not null default '',
  products_description text not null default '',
  benefits text not null default '',
  location text not null default '',
  extra_info text not null default '',
  amount numeric(14, 2) not null check (amount > 0),
  currency text not null default 'USD',
  status text not null default 'draft' check (status in ('draft', 'submitted', 'cancelled')),
  payment_status text not null default 'pending'
    check (payment_status in ('pending', 'declared', 'confirmed', 'rejected')),
  ad_status text not null default 'pending'
    check (ad_status in ('pending', 'approved', 'rejected')),
  payment_method_id uuid references public.external_payout_methods (id) on delete set null,
  payment_reference text,
  paid_on date,
  proof_path text,
  payment_declared_at timestamptz,
  payment_confirm_due_at timestamptz,
  review_due_at timestamptz,
  manager_confirmed_at timestamptz,
  manager_rejected_at timestamptz,
  manager_rejection_reason text,
  admin_reviewed_by uuid references public.profiles (id) on delete set null,
  admin_reviewed_at timestamptz,
  admin_rejection_reason text,
  ad_id uuid references public.ads (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists external_requests_manager_idx
  on public.external_ad_requests (manager_store_id, created_at desc);
create index if not exists external_requests_status_idx
  on public.external_ad_requests (status, payment_status, ad_status, created_at desc);
create index if not exists external_requests_code_idx
  on public.external_ad_requests (code);

drop trigger if exists set_updated_at on public.external_ad_requests;
create trigger set_updated_at
  before update on public.external_ad_requests
  for each row execute function public.set_updated_at();

-- Suspensões ---------------------------------------------------------------

create table if not exists public.user_suspensions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  reason text not null,
  starts_at timestamptz not null default now(),
  ends_at timestamptz not null,
  status text not null default 'active' check (status in ('active', 'lifted')),
  created_by uuid references public.profiles (id) on delete set null,
  lifted_by uuid references public.profiles (id) on delete set null,
  lifted_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists user_suspensions_user_idx
  on public.user_suspensions (user_id, status, ends_at desc);

-- Acesso apenas por RPC -----------------------------------------------------

alter table public.external_ad_manager_settings enable row level security;
alter table public.external_payout_methods enable row level security;
alter table public.external_ad_requests enable row level security;
alter table public.user_suspensions enable row level security;

revoke all on public.external_ad_manager_settings from anon, authenticated;
revoke all on public.external_payout_methods from anon, authenticated;
revoke all on public.external_ad_requests from anon, authenticated;
revoke all on public.user_suspensions from anon, authenticated;

-- Comprovativos -------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'external-ad-proofs', 'external-ad-proofs', false, 5242880,
  array['application/pdf', 'image/jpeg', 'image/png']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

revoke execute on function public.set_join_review_due_at() from public, anon, authenticated;
