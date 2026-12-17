-- TikTok CashPay — 028 — Planos de loja e catálogo de pacotes de anúncios
-- O admin define planos e pacotes; as lojas revendem os pacotes. Os valores
-- comerciais são editáveis e não são fixados no código do frontend.

-- Planos de assinatura -------------------------------------------------------

alter table public.subscription_plans
  add column if not exists description text not null default '',
  add column if not exists ad_limit integer not null default 3 check (ad_limit between 1 and 1000),
  add column if not exists retention_pct numeric(5, 2) not null default 50 check (retention_pct between 0 and 100),
  add column if not exists priority integer not null default 0 check (priority between 0 and 100),
  add column if not exists max_stores integer not null default 1 check (max_stores between 1 and 100),
  add column if not exists features jsonb not null default '[]'::jsonb,
  add column if not exists is_featured boolean not null default false;

drop policy if exists plans_select_public on public.subscription_plans;
create policy plans_select_public on public.subscription_plans
  for select to anon, authenticated
  using (is_active or public.can_finance());

grant select on public.subscription_plans to anon;

-- Catálogo de pacotes --------------------------------------------------------

create table if not exists public.ad_packages (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  description text not null default '',
  price_amount numeric(14, 2) not null default 0 check (price_amount >= 0),
  currency text not null default 'AOA',
  total_views integer not null default 0 check (total_views >= 0),
  daily_views integer not null default 0 check (daily_views >= 0),
  duration_days integer not null default 7 check (duration_days between 1 and 365),
  reward_per_view_usd numeric(14, 4) not null default 0 check (reward_per_view_usd >= 0),
  is_active boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists ad_packages_active_idx on public.ad_packages (is_active, sort_order);

drop trigger if exists set_updated_at on public.ad_packages;
create trigger set_updated_at
  before update on public.ad_packages
  for each row execute function public.set_updated_at();

alter table public.ad_packages enable row level security;
drop policy if exists packages_select_public on public.ad_packages;
create policy packages_select_public on public.ad_packages
  for select to anon, authenticated
  using (is_active or public.can_finance());

revoke insert, update, delete on public.ad_packages from anon, authenticated;
grant select on public.ad_packages to anon, authenticated;

-- Oferta de revenda por loja -------------------------------------------------

create table if not exists public.store_package_offers (
  store_id uuid not null references public.stores (id) on delete cascade,
  package_id uuid not null references public.ad_packages (id) on delete cascade,
  resale_amount numeric(14, 2) not null check (resale_amount > 0),
  currency text not null default 'AOA',
  commission_pct numeric(5, 2) not null default 0 check (commission_pct between 0 and 100),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (store_id, package_id)
);

create index if not exists store_package_offers_store_idx
  on public.store_package_offers (store_id, is_active);

drop trigger if exists set_updated_at on public.store_package_offers;
create trigger set_updated_at
  before update on public.store_package_offers
  for each row execute function public.set_updated_at();

alter table public.store_package_offers enable row level security;
drop policy if exists offers_select_public on public.store_package_offers;
create policy offers_select_public on public.store_package_offers
  for select to anon, authenticated
  using (is_active);

drop policy if exists offers_select_store on public.store_package_offers;
create policy offers_select_store on public.store_package_offers
  for select to authenticated
  using (public.is_store_member(store_id) or public.can_finance());

revoke insert, update, delete on public.store_package_offers from anon, authenticated;
grant select on public.store_package_offers to anon, authenticated;

-- Sementes editáveis ---------------------------------------------------------

insert into public.ad_packages (code, name, description, price_amount, currency, duration_days, sort_order)
values
  ('starter', 'Starter', 'Pacote de entrada.', 500, 'AOA', 7, 10),
  ('basic', 'Basic', 'Pacote básico.', 1000, 'AOA', 7, 20),
  ('standard', 'Standard', 'Pacote standard.', 3000, 'AOA', 7, 30),
  ('advanced', 'Advanced', 'Pacote avançado.', 5000, 'AOA', 7, 40),
  ('premium', 'Premium', 'Pacote premium.', 10000, 'AOA', 7, 50),
  ('gold', 'Gold', 'Pacote gold.', 15000, 'AOA', 7, 60),
  ('vip', 'VIP', 'Pacote VIP.', 20000, 'AOA', 7, 70)
on conflict (code) do nothing;

-- RPCs administrativas -------------------------------------------------------

create or replace function public.admin_plans()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.can_finance() then
    raise exception 'Sem permissão financeira.' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(to_jsonb(p) order by p.price_usd, p.code)
    from public.subscription_plans p
  ), '[]'::jsonb);
end;
$$;

grant execute on function public.admin_plans() to authenticated;

create or replace function public.admin_save_plan(
  p_code text,
  p_name text,
  p_description text,
  p_price_usd numeric,
  p_period_months integer,
  p_daily_start_cap integer,
  p_ad_limit integer,
  p_retention_pct numeric,
  p_priority integer,
  p_max_stores integer,
  p_features jsonb,
  p_is_active boolean,
  p_is_featured boolean
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text := lower(trim(p_code));
  v_before jsonb;
  v_row public.subscription_plans;
begin
  if not public.can_finance() then
    raise exception 'Sem permissão financeira.' using errcode = '42501';
  end if;
  if v_code = '' or trim(coalesce(p_name, '')) = '' then
    raise exception 'Código e nome do plano são obrigatórios.' using errcode = 'P0001';
  end if;
  if p_price_usd is null or p_price_usd < 0 then
    raise exception 'Preço inválido.' using errcode = 'P0001';
  end if;
  if p_period_months is null or p_period_months < 1 or p_period_months > 24 then
    raise exception 'Período inválido.' using errcode = 'P0001';
  end if;
  if p_daily_start_cap is null or p_daily_start_cap < 1 then
    raise exception 'Limite diário inválido.' using errcode = 'P0001';
  end if;
  if p_ad_limit is null or p_ad_limit < 1 then
    raise exception 'Limite de anúncios inválido.' using errcode = 'P0001';
  end if;
  if p_retention_pct is null or p_retention_pct < 0 or p_retention_pct > 100 then
    raise exception 'Retenção inválida.' using errcode = 'P0001';
  end if;

  select to_jsonb(p) into v_before from public.subscription_plans p where p.code = v_code;

  insert into public.subscription_plans
    (code, name, description, price_usd, period_months, daily_start_cap, ad_limit,
     retention_pct, priority, max_stores, features, is_active, is_featured)
  values
    (v_code, trim(p_name), coalesce(p_description, ''), p_price_usd, p_period_months,
     p_daily_start_cap, p_ad_limit, p_retention_pct, coalesce(p_priority, 0),
     coalesce(p_max_stores, 1), coalesce(p_features, '[]'::jsonb),
     coalesce(p_is_active, true), coalesce(p_is_featured, false))
  on conflict (code) do update set
    name = excluded.name,
    description = excluded.description,
    price_usd = excluded.price_usd,
    period_months = excluded.period_months,
    daily_start_cap = excluded.daily_start_cap,
    ad_limit = excluded.ad_limit,
    retention_pct = excluded.retention_pct,
    priority = excluded.priority,
    max_stores = excluded.max_stores,
    features = excluded.features,
    is_active = excluded.is_active,
    is_featured = excluded.is_featured,
    updated_at = now()
  returning * into v_row;

  perform public.write_audit(
    'admin.plan_saved', 'subscription_plans', null,
    'Plano ' || v_code, v_before, to_jsonb(v_row)
  );
  return to_jsonb(v_row);
end;
$$;

grant execute on function public.admin_save_plan(text, text, text, numeric, integer, integer, integer, numeric, integer, integer, jsonb, boolean, boolean) to authenticated;

create or replace function public.admin_packages()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.can_finance() then
    raise exception 'Sem permissão financeira.' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(to_jsonb(p) order by p.sort_order, p.name)
    from public.ad_packages p
  ), '[]'::jsonb);
end;
$$;

grant execute on function public.admin_packages() to authenticated;

create or replace function public.admin_save_package(
  p_id uuid,
  p_code text,
  p_name text,
  p_description text,
  p_price_amount numeric,
  p_currency text,
  p_total_views integer,
  p_daily_views integer,
  p_duration_days integer,
  p_reward_per_view_usd numeric,
  p_is_active boolean,
  p_sort_order integer
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text := lower(trim(p_code));
  v_before jsonb;
  v_row public.ad_packages;
begin
  if not public.can_finance() then
    raise exception 'Sem permissão financeira.' using errcode = '42501';
  end if;
  if v_code = '' or trim(coalesce(p_name, '')) = '' then
    raise exception 'Código e nome do pacote são obrigatórios.' using errcode = 'P0001';
  end if;
  if p_price_amount is null or p_price_amount < 0 then
    raise exception 'Preço inválido.' using errcode = 'P0001';
  end if;
  if p_total_views is null or p_total_views < 0 or p_daily_views is null or p_daily_views < 0 then
    raise exception 'Visualizações inválidas.' using errcode = 'P0001';
  end if;
  if p_daily_views > p_total_views and p_total_views > 0 then
    raise exception 'As visualizações diárias não podem exceder o total.' using errcode = 'P0001';
  end if;
  if p_duration_days is null or p_duration_days < 1 or p_duration_days > 365 then
    raise exception 'Duração inválida.' using errcode = 'P0001';
  end if;
  if p_reward_per_view_usd is null or p_reward_per_view_usd < 0 then
    raise exception 'Recompensa inválida.' using errcode = 'P0001';
  end if;

  if p_id is not null then
    select to_jsonb(p) into v_before from public.ad_packages p where p.id = p_id;
  end if;

  if p_id is null then
    insert into public.ad_packages
      (code, name, description, price_amount, currency, total_views, daily_views,
       duration_days, reward_per_view_usd, is_active, sort_order)
    values
      (v_code, trim(p_name), coalesce(p_description, ''), p_price_amount,
       upper(coalesce(p_currency, 'AOA')), p_total_views, p_daily_views,
       p_duration_days, p_reward_per_view_usd, coalesce(p_is_active, false),
       coalesce(p_sort_order, 0))
    returning * into v_row;
  else
    update public.ad_packages set
      code = v_code,
      name = trim(p_name),
      description = coalesce(p_description, ''),
      price_amount = p_price_amount,
      currency = upper(coalesce(p_currency, 'AOA')),
      total_views = p_total_views,
      daily_views = p_daily_views,
      duration_days = p_duration_days,
      reward_per_view_usd = p_reward_per_view_usd,
      is_active = coalesce(p_is_active, false),
      sort_order = coalesce(p_sort_order, 0),
      updated_at = now()
    where id = p_id
    returning * into v_row;
  end if;

  if v_row.id is null then
    raise exception 'Pacote não encontrado.' using errcode = 'P0001';
  end if;

  perform public.write_audit(
    'admin.package_saved', 'ad_packages', v_row.id,
    'Pacote ' || v_row.code, v_before, to_jsonb(v_row)
  );
  return to_jsonb(v_row);
end;
$$;

grant execute on function public.admin_save_package(uuid, text, text, text, numeric, text, integer, integer, integer, numeric, boolean, integer) to authenticated;

create or replace function public.store_save_package_offer(
  p_store_id uuid,
  p_package_id uuid,
  p_resale_amount numeric,
  p_currency text,
  p_commission_pct numeric,
  p_is_active boolean
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_before jsonb;
  v_row public.store_package_offers;
begin
  if not (public.is_store_member(p_store_id) or public.can_finance()) then
    raise exception 'Sem permissão para gerir esta loja.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.ad_packages where id = p_package_id and is_active) then
    raise exception 'Pacote indisponível.' using errcode = 'P0001';
  end if;
  if p_resale_amount is null or p_resale_amount <= 0 then
    raise exception 'Preço de revenda inválido.' using errcode = 'P0001';
  end if;
  if p_commission_pct is null or p_commission_pct < 0 or p_commission_pct > 100 then
    raise exception 'Comissão inválida.' using errcode = 'P0001';
  end if;

  select to_jsonb(o) into v_before
  from public.store_package_offers o
  where o.store_id = p_store_id and o.package_id = p_package_id;

  insert into public.store_package_offers
    (store_id, package_id, resale_amount, currency, commission_pct, is_active)
  values
    (p_store_id, p_package_id, p_resale_amount, upper(coalesce(p_currency, 'AOA')),
     p_commission_pct, coalesce(p_is_active, true))
  on conflict (store_id, package_id) do update set
    resale_amount = excluded.resale_amount,
    currency = excluded.currency,
    commission_pct = excluded.commission_pct,
    is_active = excluded.is_active,
    updated_at = now()
  returning * into v_row;

  perform public.write_audit(
    'store.package_offer_saved', 'store_package_offers', null,
    'Oferta de pacote', v_before, to_jsonb(v_row)
  );
  return to_jsonb(v_row);
end;
$$;

grant execute on function public.store_save_package_offer(uuid, uuid, numeric, text, numeric, boolean) to authenticated;
