-- TikTok CashPay — 002 — Segurança: funções de apoio, RLS e privilégios
-- Todas as escritas passam por RPC (SECURITY DEFINER). O cliente só lê.

create or replace function public.has_role(p_user uuid, p_role public.app_role)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.user_roles where user_id = p_user and role = p_role);
$$;

create or replace function public.is_staff(p_user uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.user_roles where user_id = p_user);
$$;

create or replace function public.is_store_member(p_store uuid, p_user uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.stores s where s.id = p_store and s.owner_id = p_user
    union all
    select 1 from public.store_members m where m.store_id = p_store and m.user_id = p_user
  );
$$;

grant execute on function public.has_role(uuid, public.app_role) to authenticated;
grant execute on function public.is_staff(uuid) to authenticated;
grant execute on function public.is_store_member(uuid, uuid) to authenticated;

alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.stores enable row level security;
alter table public.store_members enable row level security;
alter table public.platform_bank_accounts enable row level security;
alter table public.store_payout_accounts enable row level security;
alter table public.store_join_payments enable row level security;
alter table public.ads enable row level security;
alter table public.ad_reviews enable row level security;
alter table public.store_sales enable row level security;
alter table public.distribution_rules enable row level security;
alter table public.ad_distributions enable row level security;
alter table public.ad_metrics enable row level security;
alter table public.audit_logs enable row level security;

-- profiles -------------------------------------------------------------------

drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own on public.profiles
  for select to authenticated
  using (id = auth.uid());

drop policy if exists profiles_select_staff on public.profiles;
create policy profiles_select_staff on public.profiles
  for select to authenticated
  using (public.is_staff(auth.uid()));

drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- user_roles -----------------------------------------------------------------

drop policy if exists user_roles_select_own on public.user_roles;
create policy user_roles_select_own on public.user_roles
  for select to authenticated
  using (user_id = auth.uid());

drop policy if exists user_roles_select_staff on public.user_roles;
create policy user_roles_select_staff on public.user_roles
  for select to authenticated
  using (public.is_staff(auth.uid()));

-- stores ---------------------------------------------------------------------

drop policy if exists stores_select_public on public.stores;
create policy stores_select_public on public.stores
  for select to anon, authenticated
  using (status = 'active');

drop policy if exists stores_select_owner on public.stores;
create policy stores_select_owner on public.stores
  for select to authenticated
  using (owner_id = auth.uid() or public.is_store_member(id, auth.uid()));

drop policy if exists stores_select_staff on public.stores;
create policy stores_select_staff on public.stores
  for select to authenticated
  using (public.is_staff(auth.uid()));

-- store_members --------------------------------------------------------------

drop policy if exists store_members_select_own on public.store_members;
create policy store_members_select_own on public.store_members
  for select to authenticated
  using (user_id = auth.uid() or public.is_store_member(store_id, auth.uid()));

drop policy if exists store_members_select_staff on public.store_members;
create policy store_members_select_staff on public.store_members
  for select to authenticated
  using (public.is_staff(auth.uid()));

-- platform_bank_accounts -----------------------------------------------------

drop policy if exists platform_bank_staff on public.platform_bank_accounts;
create policy platform_bank_staff on public.platform_bank_accounts
  for select to authenticated
  using (public.is_staff(auth.uid()));

-- store_payout_accounts ------------------------------------------------------

drop policy if exists payout_select_owner on public.store_payout_accounts;
create policy payout_select_owner on public.store_payout_accounts
  for select to authenticated
  using (public.is_store_member(store_id, auth.uid()));

drop policy if exists payout_select_staff on public.store_payout_accounts;
create policy payout_select_staff on public.store_payout_accounts
  for select to authenticated
  using (public.is_staff(auth.uid()));

-- store_join_payments --------------------------------------------------------

drop policy if exists join_select_own on public.store_join_payments;
create policy join_select_own on public.store_join_payments
  for select to authenticated
  using (requested_by = auth.uid() or public.is_store_member(store_id, auth.uid()));

drop policy if exists join_select_staff on public.store_join_payments;
create policy join_select_staff on public.store_join_payments
  for select to authenticated
  using (public.is_staff(auth.uid()));

-- ads ------------------------------------------------------------------------

drop policy if exists ads_select_public on public.ads;
create policy ads_select_public on public.ads
  for select to anon, authenticated
  using (
    status = 'active'
    and exists (select 1 from public.stores s where s.id = store_id and s.status = 'active')
  );

drop policy if exists ads_select_owner on public.ads;
create policy ads_select_owner on public.ads
  for select to authenticated
  using (public.is_store_member(store_id, auth.uid()));

drop policy if exists ads_select_staff on public.ads;
create policy ads_select_staff on public.ads
  for select to authenticated
  using (public.is_staff(auth.uid()));

-- ad_reviews -----------------------------------------------------------------

drop policy if exists ad_reviews_select_owner on public.ad_reviews;
create policy ad_reviews_select_owner on public.ad_reviews
  for select to authenticated
  using (
    exists (
      select 1 from public.ads a
      where a.id = ad_id and public.is_store_member(a.store_id, auth.uid())
    )
  );

drop policy if exists ad_reviews_select_staff on public.ad_reviews;
create policy ad_reviews_select_staff on public.ad_reviews
  for select to authenticated
  using (public.is_staff(auth.uid()));

-- store_sales ----------------------------------------------------------------

drop policy if exists sales_select_owner on public.store_sales;
create policy sales_select_owner on public.store_sales
  for select to authenticated
  using (public.is_store_member(store_id, auth.uid()));

drop policy if exists sales_select_staff on public.store_sales;
create policy sales_select_staff on public.store_sales
  for select to authenticated
  using (public.is_staff(auth.uid()));

-- distribution_rules ---------------------------------------------------------

drop policy if exists rules_select_staff on public.distribution_rules;
create policy rules_select_staff on public.distribution_rules
  for select to authenticated
  using (public.is_staff(auth.uid()));

-- ad_distributions -----------------------------------------------------------

drop policy if exists distributions_select_staff on public.ad_distributions;
create policy distributions_select_staff on public.ad_distributions
  for select to authenticated
  using (public.is_staff(auth.uid()));

-- ad_metrics -----------------------------------------------------------------

drop policy if exists metrics_select_public on public.ad_metrics;
create policy metrics_select_public on public.ad_metrics
  for select to anon, authenticated
  using (
    exists (
      select 1 from public.ads a
      join public.stores s on s.id = a.store_id
      where a.id = ad_id and a.status = 'active' and s.status = 'active'
    )
  );

drop policy if exists metrics_select_owner on public.ad_metrics;
create policy metrics_select_owner on public.ad_metrics
  for select to authenticated
  using (
    exists (
      select 1 from public.ads a
      where a.id = ad_id and public.is_store_member(a.store_id, auth.uid())
    )
  );

drop policy if exists metrics_select_staff on public.ad_metrics;
create policy metrics_select_staff on public.ad_metrics
  for select to authenticated
  using (public.is_staff(auth.uid()));

-- audit_logs -----------------------------------------------------------------

drop policy if exists audit_select_staff on public.audit_logs;
create policy audit_select_staff on public.audit_logs
  for select to authenticated
  using (public.is_staff(auth.uid()));

-- Privilégios ----------------------------------------------------------------
-- Remove escritas diretas: tudo passa por RPC auditada.

revoke insert, update, delete on all tables in schema public from anon, authenticated;
grant select on public.stores, public.ads, public.ad_metrics to anon, authenticated;
grant select on all tables in schema public to authenticated;
grant update (full_name, country, phone) on public.profiles to authenticated;

grant select on public.v_public_stores, public.v_public_ads to anon, authenticated;
grant select on public.v_ads_full, public.v_my_stores, public.v_admin_stores, public.v_join_payments to authenticated;

-- As vistas públicas expõem apenas linhas/colunas seguras (inclui nome do proprietário).
alter view public.v_public_stores set (security_invoker = off);
alter view public.v_public_ads set (security_invoker = off);
grant select on public.v_public_stores, public.v_public_ads to anon, authenticated;
