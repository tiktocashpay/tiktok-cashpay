-- TikTok CashPay — 017 — Assinatura semestral, rotação de contas e distribuição diária
-- Regras comerciais internas. Os campos de estratégia não são expostos nas
-- vistas públicas nem nos RPCs usados pelo frontend do lojista.

-- Planos -------------------------------------------------------------------

create table if not exists public.subscription_plans (
  code text primary key,
  name text not null,
  price_usd numeric(10, 2) not null default 25 check (price_usd > 0),
  period_months integer not null default 6 check (period_months between 1 and 24),
  daily_start_cap integer not null default 50 check (daily_start_cap between 1 and 100000),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

insert into public.subscription_plans (code, name, price_usd, period_months, daily_start_cap)
values ('loja_semestral', 'Loja Semestral', 25, 6, 50)
on conflict (code) do nothing;

alter table public.subscription_plans enable row level security;
drop policy if exists plans_select_authenticated on public.subscription_plans;
create policy plans_select_authenticated on public.subscription_plans
  for select to authenticated
  using (true);
revoke insert, update, delete on public.subscription_plans from anon, authenticated;
grant select on public.subscription_plans to authenticated;

-- Lojas --------------------------------------------------------------------

alter table public.stores
  add column if not exists plan_code text references public.subscription_plans (code),
  add column if not exists subscription_started_at timestamptz,
  add column if not exists subscription_expires_at timestamptz,
  add column if not exists daily_start_cap integer not null default 50,
  add column if not exists is_house boolean not null default false;

alter table public.stores alter column plan_code set default 'loja_semestral';
update public.stores set plan_code = 'loja_semestral' where plan_code is null;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'stores_daily_start_cap_check') then
    alter table public.stores
      add constraint stores_daily_start_cap_check
      check (daily_start_cap between 1 and 100000);
  end if;
end
$$;

-- Assinaturas e pagamentos --------------------------------------------------

alter table public.store_join_payments
  add column if not exists plan_code text references public.subscription_plans (code),
  add column if not exists period_months integer not null default 6,
  add column if not exists period_start date,
  add column if not exists period_end date;

alter table public.store_join_payments alter column plan_code set default 'loja_semestral';
update public.store_join_payments set plan_code = 'loja_semestral' where plan_code is null;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'join_period_months_check') then
    alter table public.store_join_payments
      add constraint join_period_months_check
      check (period_months between 1 and 24);
  end if;
end
$$;

create table if not exists public.store_subscriptions (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores (id) on delete cascade,
  plan_code text not null references public.subscription_plans (code),
  period_start date not null,
  period_end date not null,
  status text not null default 'active' check (status in ('active', 'expired', 'cancelled')),
  payment_id uuid references public.store_join_payments (id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists store_subscriptions_store_idx
  on public.store_subscriptions (store_id, period_end desc);

alter table public.store_subscriptions enable row level security;

drop policy if exists subscriptions_select_own on public.store_subscriptions;
create policy subscriptions_select_own on public.store_subscriptions
  for select to authenticated
  using (
    exists (
      select 1 from public.stores s
      where s.id = store_id
        and (s.owner_id = auth.uid() or public.is_store_member(s.id, auth.uid()))
    )
  );

drop policy if exists subscriptions_select_staff on public.store_subscriptions;
create policy subscriptions_select_staff on public.store_subscriptions
  for select to authenticated
  using (public.is_staff(auth.uid()));

revoke insert, update, delete on public.store_subscriptions from anon, authenticated;
grant select on public.store_subscriptions to authenticated;

-- Regras de distribuição ----------------------------------------------------

alter table public.distribution_rules
  add column if not exists house_share_pct numeric(5, 2) not null default 55;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'rules_house_share_check') then
    alter table public.distribution_rules
      add constraint rules_house_share_check
      check (house_share_pct between 50 and 95);
  end if;
end
$$;

create or replace function public.admin_save_distribution_rules(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.distribution_rules;
  v_before jsonb;
begin
  if not public.is_admin(auth.uid()) then
    raise exception 'Apenas administradores podem alterar regras.' using errcode = '42501';
  end if;
  if (p_payload ->> 'frequency_cap_per_hour') is not null
     and ((p_payload ->> 'frequency_cap_per_hour')::integer < 1
       or (p_payload ->> 'frequency_cap_per_hour')::integer > 20) then
    raise exception 'Limite de frequência deve estar entre 1 e 20.' using errcode = 'P0001';
  end if;
  if (p_payload ->> 'house_share_pct') is not null
     and ((p_payload ->> 'house_share_pct')::numeric < 50
       or (p_payload ->> 'house_share_pct')::numeric > 95) then
    raise exception 'Quota de inventário próprio deve estar entre 50 e 95 por cento.' using errcode = 'P0001';
  end if;

  select to_jsonb(r) into v_before from public.distribution_rules r where id = 1;

  update public.distribution_rules
  set frequency_cap_per_hour = coalesce((p_payload ->> 'frequency_cap_per_hour')::integer, frequency_cap_per_hour),
      min_quality_score = coalesce((p_payload ->> 'min_quality_score')::numeric, min_quality_score),
      max_share_per_store_pct = coalesce((p_payload ->> 'max_share_per_store_pct')::numeric, max_share_per_store_pct),
      house_share_pct = coalesce((p_payload ->> 'house_share_pct')::numeric, house_share_pct),
      updated_by = auth.uid(),
      updated_at = now()
  where id = 1
  returning * into v_row;

  perform public.write_audit('distribution_rules.updated', 'distribution_rules', null, null, v_before, to_jsonb(v_row));
  return to_jsonb(v_row);
end;
$$;

grant execute on function public.admin_save_distribution_rules(jsonb) to authenticated;

-- Vistas -------------------------------------------------------------------

create or replace view public.v_my_stores
with (security_invoker = true) as
select
  s.id, s.owner_id, p.full_name as owner_name, s.name, s.slug, s.description, s.country,
  s.status, s.ad_limit, s.created_at,
  (select count(*) from public.ads a where a.store_id = s.id and a.status = 'active') as active_ads,
  s.plan_code, s.subscription_started_at, s.subscription_expires_at
from public.stores s
join public.profiles p on p.id = s.owner_id;

create or replace view public.v_admin_stores
with (security_invoker = true) as
select
  s.id, s.owner_id, p.full_name as owner_name, s.name, s.slug, s.description, s.country,
  s.status, s.ad_limit, s.created_at,
  (select count(*) from public.ads a where a.store_id = s.id and a.status = 'active') as active_ads,
  s.plan_code, s.subscription_started_at, s.subscription_expires_at, s.daily_start_cap,
  s.is_house
from public.stores s
join public.profiles p on p.id = s.owner_id;

create or replace view public.v_join_payments
with (security_invoker = true) as
select
  j.id, j.store_id, s.name as store_name, j.requested_by, j.amount_usd, j.currency,
  j.reference, j.paid_on, j.proof_path, j.bank_account_id, j.status, j.review_reason,
  j.reviewed_by, rp.full_name as reviewed_by_name, j.reviewed_at, j.created_at,
  j.plan_code, j.period_months, j.period_start, j.period_end
from public.store_join_payments j
join public.stores s on s.id = j.store_id
left join public.profiles rp on rp.id = j.reviewed_by;

-- O JSON devolvido às lojas não inclui o marcador interno nem o limite diário.
create or replace function public._store_json(p_store_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select to_jsonb(v) - 'is_house' - 'daily_start_cap' from public.v_admin_stores v where v.id = p_store_id;
$$;

-- Conta de destino ----------------------------------------------------------
-- A função pública devolve apenas a conta do dia, nunca a lista completa.

create or replace function public.public_join_bank_accounts(p_country text default null, p_currency text default null)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with ranked as (
    select
      id, country, bank_name, account_holder, currency, account_number, instructions, is_preferred, status,
      row_number() over (order by is_preferred desc, created_at, id) - 1 as idx,
      count(*) over () as total
    from public.platform_bank_accounts
    where status = 'active'
      and (p_country is null or country = p_country)
      and (p_currency is null or currency = p_currency)
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', r.id, 'country', r.country, 'bank_name', r.bank_name, 'account_holder', r.account_holder,
    'currency', r.currency, 'account_number', r.account_number, 'instructions', r.instructions,
    'is_preferred', r.is_preferred, 'status', r.status
  )), '[]'::jsonb)
  from ranked r
  where r.total > 0
    and r.idx = ((current_date - date '2026-01-01') % r.total);
$$;

grant execute on function public.public_join_bank_accounts(text, text) to anon, authenticated;

create or replace function public.public_join_bank_availability(p_country text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.platform_bank_accounts
    where status = 'active' and country = p_country
  );
$$;

grant execute on function public.public_join_bank_availability(text) to anon, authenticated;

create or replace function public.join_payment_bank_account(p_store_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_bank public.platform_bank_accounts;
begin
  if not public.is_store_member(p_store_id, auth.uid()) then
    raise exception 'Sem permissão para esta loja.' using errcode = '42501';
  end if;

  select b.* into v_bank
  from public.store_join_payments j
  join public.platform_bank_accounts b on b.id = j.bank_account_id
  where j.store_id = p_store_id and b.status = 'active'
  limit 1;

  if v_bank.id is null then
    return null;
  end if;

  return jsonb_build_object(
    'id', v_bank.id,
    'country', v_bank.country,
    'bank_name', v_bank.bank_name,
    'account_holder', v_bank.account_holder,
    'currency', v_bank.currency,
    'account_number', v_bank.account_number,
    'instructions', v_bank.instructions,
    'is_preferred', v_bank.is_preferred,
    'status', v_bank.status
  );
end;
$$;

grant execute on function public.join_payment_bank_account(uuid) to authenticated;

-- Pedido de loja ------------------------------------------------------------

create or replace function public.create_store_request(p_name text, p_description text, p_country text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_slug text;
  v_store public.stores;
  v_plan public.subscription_plans;
  v_bank_id uuid;
  v_bank_count integer;
  v_bank_index integer;
begin
  if v_user is null then
    raise exception 'Sessão necessária.' using errcode = '42501';
  end if;
  if length(trim(coalesce(p_name, ''))) < 3 then
    raise exception 'Indique o nome da loja (mínimo 3 caracteres).' using errcode = 'P0001';
  end if;
  if length(trim(coalesce(p_description, ''))) < 20 then
    raise exception 'Descreva a loja com pelo menos 20 caracteres.' using errcode = 'P0001';
  end if;
  if coalesce(p_country, '') = '' then
    raise exception 'Selecione o país.' using errcode = 'P0001';
  end if;

  select * into v_plan
  from public.subscription_plans
  where code = 'loja_semestral' and is_active;

  if v_plan.code is null then
    raise exception 'O plano de assinatura não está disponível.' using errcode = 'P0001';
  end if;

  select count(*) into v_bank_count
  from public.platform_bank_accounts
  where status = 'active' and country = p_country;

  if v_bank_count = 0 then
    raise exception 'Ainda não há conta bancária ativa para este país. A equipa tem de configurar os dados antes da assinatura.'
      using errcode = 'P0001';
  end if;

  v_bank_index := ((current_date - date '2026-01-01') % v_bank_count);

  select b.id into v_bank_id
  from (
    select id, row_number() over (order by is_preferred desc, created_at, id) - 1 as idx
    from public.platform_bank_accounts
    where status = 'active' and country = p_country
  ) b
  where b.idx = v_bank_index
  limit 1;

  v_slug := trim(both '-' from regexp_replace(
    lower(translate(trim(p_name), 'áàâãäéèêëíìîïóòôõöúùûüçÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇ', 'aaaaaeeeeiiiiooooouuuucAAAAAEEEEIIIIOOOOOUUUUC')),
    '[^a-z0-9]+', '-', 'g'));

  if exists (select 1 from public.stores where slug = v_slug) then
    raise exception 'Já existe uma loja com este nome. Escolha outro.' using errcode = '23505';
  end if;
  if exists (select 1 from public.stores where owner_id = v_user and status <> 'closed') then
    raise exception 'Já tem uma loja em processo.' using errcode = 'P0001';
  end if;

  insert into public.stores
    (owner_id, name, slug, description, country, status, ad_limit, plan_code, daily_start_cap)
  values
    (v_user, trim(p_name), v_slug, trim(p_description), p_country, 'payment_pending', 3,
     v_plan.code, v_plan.daily_start_cap)
  returning * into v_store;

  insert into public.store_join_payments
    (store_id, requested_by, amount_usd, currency, status, bank_account_id, plan_code, period_months)
  values
    (v_store.id, v_user, v_plan.price_usd, 'USD', 'initiated', v_bank_id, v_plan.code, v_plan.period_months);

  perform public.write_audit(
    'store.requested', 'stores', v_store.id, null, null,
    jsonb_build_object('status', v_store.status, 'name', v_store.name)
  );

  return public._store_json(v_store.id);
end;
$$;

grant execute on function public.create_store_request(text, text, text) to authenticated;

-- Comprovativo --------------------------------------------------------------

create or replace function public.submit_join_proof(
  p_store_id uuid,
  p_reference text,
  p_paid_on date,
  p_proof_path text,
  p_bank_account_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_payment public.store_join_payments;
  v_before jsonb;
  v_bank_id uuid;
begin
  if not public.is_store_member(p_store_id, v_user) then
    raise exception 'Sem permissão para esta loja.' using errcode = '42501';
  end if;
  if length(trim(coalesce(p_reference, ''))) < 4 then
    raise exception 'Indique a referência da transferência.' using errcode = 'P0001';
  end if;
  if p_paid_on is null or p_paid_on > current_date then
    raise exception 'Indique uma data de transferência válida.' using errcode = 'P0001';
  end if;
  if coalesce(p_proof_path, '') = '' then
    raise exception 'Anexe o comprovativo.' using errcode = 'P0001';
  end if;

  select * into v_payment from public.store_join_payments where store_id = p_store_id for update;
  if v_payment.id is null then
    raise exception 'Pedido de assinatura não encontrado.' using errcode = 'P0001';
  end if;
  if v_payment.status = 'confirmed' then
    raise exception 'O pagamento já está confirmado.' using errcode = 'P0001';
  end if;

  v_bank_id := coalesce(v_payment.bank_account_id, p_bank_account_id);
  if v_bank_id is null then
    raise exception 'A conta de destino não está definida. Contacte o suporte.' using errcode = 'P0001';
  end if;
  if v_payment.bank_account_id is not null and p_bank_account_id is not null and p_bank_account_id <> v_payment.bank_account_id then
    raise exception 'A conta de destino não corresponde à conta atribuída.' using errcode = 'P0001';
  end if;
  if not exists (
    select 1 from public.platform_bank_accounts
    where id = v_bank_id and status = 'active'
  ) then
    raise exception 'A conta de destino não está ativa.' using errcode = 'P0001';
  end if;

  v_before := jsonb_build_object('status', v_payment.status, 'reference', v_payment.reference);

  update public.store_join_payments
  set reference = trim(p_reference),
      paid_on = p_paid_on,
      proof_path = p_proof_path,
      bank_account_id = v_bank_id,
      status = 'proof_submitted',
      review_reason = null
  where id = v_payment.id
  returning * into v_payment;

  update public.stores set status = 'under_review' where id = p_store_id and status in ('payment_pending', 'rejected');

  perform public.write_audit(
    'join_payment.proof_submitted', 'store_join_payments', v_payment.id, trim(p_reference), v_before,
    jsonb_build_object('status', v_payment.status, 'reference', v_payment.reference)
  );

  return to_jsonb(v_payment);
end;
$$;

grant execute on function public.submit_join_proof(uuid, text, date, text, uuid) to authenticated;

-- Revisão da assinatura -----------------------------------------------------

create or replace function public.admin_review_join(p_payment_id uuid, p_decision text, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_payment public.store_join_payments;
  v_store public.stores;
  v_before jsonb;
  v_months integer;
  v_start date;
  v_end date;
begin
  if not public.can_finance(auth.uid()) then
    raise exception 'Sem permissão financeira.' using errcode = '42501';
  end if;
  if p_decision not in ('confirmed', 'rejected') then
    raise exception 'Decisão inválida.' using errcode = 'P0001';
  end if;
  if length(trim(coalesce(p_reason, ''))) < 3 then
    raise exception 'Indique o motivo da decisão.' using errcode = 'P0001';
  end if;

  select * into v_payment from public.store_join_payments where id = p_payment_id for update;
  if v_payment.id is null then
    raise exception 'Pagamento não encontrado.' using errcode = 'P0001';
  end if;
  if v_payment.status = 'confirmed' then
    raise exception 'Este pagamento já foi confirmado.' using errcode = 'P0001';
  end if;

  select * into v_store from public.stores where id = v_payment.store_id for update;
  v_before := jsonb_build_object('payment', v_payment.status, 'store', v_store.status);

  v_months := coalesce(v_payment.period_months, 6);
  v_start := current_date;
  v_end := (current_date + (v_months || ' months')::interval)::date;

  update public.store_join_payments
  set status = p_decision::public.join_status,
      review_reason = trim(p_reason),
      reviewed_by = auth.uid(),
      reviewed_at = now(),
      period_start = case when p_decision = 'confirmed' then v_start else period_start end,
      period_end = case when p_decision = 'confirmed' then v_end else period_end end
  where id = p_payment_id;

  if p_decision = 'confirmed' then
    update public.stores
    set status = 'active',
        subscription_started_at = coalesce(subscription_started_at, now()),
        subscription_expires_at = (v_end::timestamp + time '23:59:59') at time zone 'Africa/Luanda'
    where id = v_payment.store_id;

    insert into public.store_subscriptions
      (store_id, plan_code, period_start, period_end, status, payment_id)
    values
      (v_payment.store_id, coalesce(v_payment.plan_code, 'loja_semestral'), v_start, v_end, 'active', v_payment.id);
  else
    update public.stores set status = 'rejected' where id = v_payment.store_id;
  end if;

  perform public.write_audit(
    'join_payment.' || p_decision, 'store_join_payments', p_payment_id, trim(p_reason), v_before,
    jsonb_build_object('payment', p_decision, 'store', case when p_decision = 'confirmed' then 'active' else 'rejected' end)
  );
end;
$$;

grant execute on function public.admin_review_join(uuid, text, text) to authenticated;

create or replace function public.admin_renew_subscription(
  p_store_id uuid,
  p_months integer default 6,
  p_reason text default 'Renovação semestral'
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_store public.stores;
  v_base timestamptz;
  v_end timestamptz;
begin
  if not public.can_finance(auth.uid()) then
    raise exception 'Sem permissão financeira.' using errcode = '42501';
  end if;
  if p_months is null or p_months < 1 or p_months > 24 then
    raise exception 'Período inválido (1 a 24 meses).' using errcode = 'P0001';
  end if;
  if length(trim(coalesce(p_reason, ''))) < 3 then
    raise exception 'Indique o motivo da renovação.' using errcode = 'P0001';
  end if;

  select * into v_store from public.stores where id = p_store_id for update;
  if v_store.id is null then
    raise exception 'Loja não encontrada.' using errcode = 'P0001';
  end if;
  v_base := greatest(coalesce(v_store.subscription_expires_at, now()), now());
  v_end := v_base + (p_months || ' months')::interval;

  update public.stores
  set subscription_started_at = coalesce(subscription_started_at, now()),
      subscription_expires_at = v_end,
      status = case when status in ('payment_pending', 'under_review', 'rejected') then 'active'::public.store_status else status end
  where id = p_store_id;

  insert into public.store_subscriptions
    (store_id, plan_code, period_start, period_end, status)
  values
    (p_store_id, coalesce(v_store.plan_code, 'loja_semestral'), v_base::date, v_end::date, 'active');

  perform public.write_audit(
    'subscription.renewed', 'stores', p_store_id, trim(p_reason),
    jsonb_build_object('subscription_expires_at', v_store.subscription_expires_at),
    jsonb_build_object('subscription_expires_at', v_end, 'months', p_months)
  );
end;
$$;

grant execute on function public.admin_renew_subscription(uuid, integer, text) to authenticated;

-- Lojas e distribuição interna ---------------------------------------------

create or replace function public.admin_create_house_store(
  p_name text,
  p_description text,
  p_country text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_slug text;
  v_store public.stores;
begin
  if not public.is_admin(v_user) then
    raise exception 'Apenas administradores podem criar lojas internas.' using errcode = '42501';
  end if;
  if length(trim(coalesce(p_name, ''))) < 3 then
    raise exception 'Indique o nome da loja.' using errcode = 'P0001';
  end if;
  if length(trim(coalesce(p_description, ''))) < 20 then
    raise exception 'Descreva a loja com pelo menos 20 caracteres.' using errcode = 'P0001';
  end if;

  v_slug := trim(both '-' from regexp_replace(
    lower(translate(trim(p_name), 'áàâãäéèêëíìîïóòôõöúùûüçÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇ', 'aaaaaeeeeiiiiooooouuuucAAAAAEEEEIIIIOOOOOUUUUC')),
    '[^a-z0-9]+', '-', 'g'));

  if exists (select 1 from public.stores where slug = v_slug) then
    raise exception 'Já existe uma loja com este nome.' using errcode = '23505';
  end if;

  insert into public.stores
    (owner_id, name, slug, description, country, status, ad_limit, plan_code, daily_start_cap, is_house)
  values
    (v_user, trim(p_name), v_slug, trim(p_description), coalesce(nullif(trim(p_country), ''), 'Angola'),
     'active', 100, null, 100000, true)
  returning * into v_store;

  insert into public.store_members (store_id, user_id, role)
  values (v_store.id, v_user, 'owner')
  on conflict do nothing;

  perform public.write_audit(
    'store.house_created', 'stores', v_store.id, null, null,
    jsonb_build_object('name', v_store.name)
  );

  return public._store_json(v_store.id);
end;
$$;

grant execute on function public.admin_create_house_store(text, text, text) to authenticated;

create or replace function public.admin_set_store_distribution(
  p_store_id uuid,
  p_daily_start_cap integer,
  p_is_house boolean,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_store public.stores;
begin
  if not public.is_admin(auth.uid()) then
    raise exception 'Apenas administradores podem alterar a distribuição.' using errcode = '42501';
  end if;
  if p_daily_start_cap is null or p_daily_start_cap < 1 or p_daily_start_cap > 100000 then
    raise exception 'Limite diário inválido.' using errcode = 'P0001';
  end if;
  if length(trim(coalesce(p_reason, ''))) < 3 then
    raise exception 'Indique o motivo.' using errcode = 'P0001';
  end if;

  select * into v_store from public.stores where id = p_store_id for update;
  if v_store.id is null then
    raise exception 'Loja não encontrada.' using errcode = 'P0001';
  end if;
  update public.stores
  set daily_start_cap = p_daily_start_cap,
      is_house = coalesce(p_is_house, is_house)
  where id = p_store_id;

  perform public.write_audit(
    'store.distribution_updated', 'stores', p_store_id, trim(p_reason),
    jsonb_build_object('daily_start_cap', v_store.daily_start_cap, 'is_house', v_store.is_house),
    jsonb_build_object('daily_start_cap', p_daily_start_cap, 'is_house', coalesce(p_is_house, v_store.is_house))
  );
end;
$$;

grant execute on function public.admin_set_store_distribution(uuid, integer, boolean, text) to authenticated;

-- Assinatura em anúncios e dashboard --------------------------------------

create or replace function public.store_dashboard(p_store_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_store public.stores;
  v_result jsonb;
begin
  if not public.is_store_member(p_store_id, auth.uid()) then
    raise exception 'Sem permissão para esta loja.' using errcode = '42501';
  end if;
  select * into v_store from public.stores where id = p_store_id;
  if v_store.id is null then
    raise exception 'Loja não encontrada.' using errcode = 'P0001';
  end if;

  select jsonb_build_object(
    'store', public._store_json(p_store_id),
    'ads_active', (select count(*) from public.ads where store_id = p_store_id and status = 'active'),
    'ads_pending', (select count(*) from public.ads where store_id = p_store_id and status in ('submitted', 'under_review')),
    'sales_confirmed', (select count(*) from public.store_sales where store_id = p_store_id and status = 'confirmed'),
    'sales_total', (select coalesce(sum(amount), 0) from public.store_sales where store_id = p_store_id and status = 'confirmed'),
    'currency', (select coalesce(max(currency), 'AOA') from public.store_sales where store_id = p_store_id),
    'payout_status', (select status from public.store_payout_accounts where store_id = p_store_id),
    'subscription_active', (v_store.is_house or v_store.subscription_expires_at is null or v_store.subscription_expires_at > now()),
    'subscription_started_at', v_store.subscription_started_at,
    'subscription_expires_at', v_store.subscription_expires_at
  ) into v_result;

  return v_result;
end;
$$;

grant execute on function public.store_dashboard(uuid) to authenticated;

create or replace function public.store_create_ad(
  p_store_id uuid,
  p_title text,
  p_description text,
  p_video_url text,
  p_category text,
  p_price numeric,
  p_currency text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_store public.stores;
  v_ad public.ads;
begin
  if not public.is_store_member(p_store_id, auth.uid()) then
    raise exception 'Sem permissão para esta loja.' using errcode = '42501';
  end if;
  select * into v_store from public.stores where id = p_store_id;
  if v_store.status <> 'active' then
    raise exception 'A loja precisa de estar ativa para criar anúncios.' using errcode = 'P0001';
  end if;
  if not v_store.is_house
     and v_store.subscription_expires_at is not null
     and v_store.subscription_expires_at <= now() then
    raise exception 'A assinatura da loja expirou. Renove para voltar a publicar.' using errcode = 'P0001';
  end if;
  if length(trim(coalesce(p_title, ''))) < 4 then
    raise exception 'Indique um título com pelo menos 4 caracteres.' using errcode = 'P0001';
  end if;
  if length(trim(coalesce(p_description, ''))) < 15 then
    raise exception 'Descreva a oferta com pelo menos 15 caracteres.' using errcode = 'P0001';
  end if;
  if p_video_url !~* '^https?://' then
    raise exception 'Link de vídeo inválido.' using errcode = 'P0001';
  end if;
  if coalesce(p_price, 0) < 0 then
    raise exception 'Preço inválido.' using errcode = 'P0001';
  end if;

  insert into public.ads (store_id, title, description, video_url, category, price, currency, status)
  values (p_store_id, trim(p_title), trim(p_description), trim(p_video_url), p_category, coalesce(p_price, 0), p_currency, 'draft')
  returning * into v_ad;

  perform public.write_audit('ad.created', 'ads', v_ad.id, null, null,
    jsonb_build_object('status', v_ad.status, 'title', v_ad.title));

  return public._ad_json(v_ad.id);
end;
$$;

grant execute on function public.store_create_ad(uuid, text, text, text, text, numeric, text) to authenticated;

create or replace function public.enforce_ad_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_limit integer;
  v_store_status public.store_status;
  v_is_house boolean;
  v_expires timestamptz;
  v_active integer;
begin
  if new.status = 'active' and coalesce(old.status, 'draft') <> 'active' then
    select ad_limit, status, is_house, subscription_expires_at
      into v_limit, v_store_status, v_is_house, v_expires
      from public.stores where id = new.store_id;
    if v_store_status is distinct from 'active' then
      raise exception 'A loja não está ativa.' using errcode = 'P0001';
    end if;
    if not coalesce(v_is_house, false) and v_expires is not null and v_expires <= now() then
      raise exception 'A assinatura da loja expirou. Renove para voltar a publicar.' using errcode = 'P0001';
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

-- Distribuição diária -------------------------------------------------------

create or replace function public.next_ad(p_viewer_ref text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_rules public.distribution_rules;
  v_ad_id uuid;
  v_today date := (now() at time zone 'Africa/Luanda')::date;
  v_total_today bigint;
  v_house_today bigint;
  v_prefer_house boolean;
begin
  if coalesce(trim(p_viewer_ref), '') = '' then
    raise exception 'Identificador de audiência ausente.' using errcode = 'P0001';
  end if;
  select * into v_rules from public.distribution_rules where id = 1;

  select count(*), count(*) filter (where s.is_house)
    into v_total_today, v_house_today
  from public.ad_distributions d
  join public.stores s on s.id = d.store_id
  where d.event = 'start'
    and (d.created_at at time zone 'Africa/Luanda')::date = v_today;

  v_prefer_house := v_total_today = 0
    or (v_house_today::numeric * 100 / greatest(v_total_today, 1)) < v_rules.house_share_pct;

  with candidates as (
    select
      a.id,
      greatest(0, least(1,
        coalesce(m.completions::numeric / nullif(m.impressions, 0), 0.5)
        - coalesce(m.complaints::numeric / nullif(m.impressions, 0), 0) * 2
      )) as quality,
      coalesce((
        select sum(am.impressions)
        from public.ad_metrics am
        join public.ads aa on aa.id = am.ad_id
        where aa.store_id = a.store_id
      ), 0) as store_impressions,
      coalesce((
        select max(d.created_at)
        from public.ad_distributions d
        where d.ad_id = a.id and d.viewer_ref = p_viewer_ref
      ), 'epoch'::timestamptz) as last_served,
      s.is_house,
      s.daily_start_cap
    from public.ads a
    join public.stores s on s.id = a.store_id
    left join public.ad_metrics m on m.ad_id = a.id
    where a.status = 'active'
      and s.status = 'active'
      and (s.is_house or s.subscription_expires_at is null or s.subscription_expires_at > now())
      and (
        select count(*)
        from public.ad_distributions d
        where d.ad_id = a.id and d.viewer_ref = p_viewer_ref and d.event = 'start'
          and d.created_at > now() - interval '1 hour'
      ) < v_rules.frequency_cap_per_hour
      and (
        select count(*)
        from public.ad_distributions d2
        where d2.store_id = a.store_id and d2.event = 'start'
          and (d2.created_at at time zone 'Africa/Luanda')::date = v_today
      ) < s.daily_start_cap
  )
  select id into v_ad_id
  from candidates
  order by (is_house = v_prefer_house) desc,
           (quality >= v_rules.min_quality_score) desc,
           quality desc,
           store_impressions asc,
           last_served asc,
           random()
  limit 1;

  if v_ad_id is null then
    return jsonb_build_object('ad', null, 'reason', 'Sem anúncios elegíveis ou limite diário atingido.');
  end if;

  insert into public.ad_distributions (ad_id, store_id, event, watched_seconds, viewer_ref)
  select a.id, a.store_id, 'start', 0, p_viewer_ref from public.ads a where a.id = v_ad_id;

  return jsonb_build_object('ad', public._ad_json(v_ad_id), 'reason', 'Selecionado por qualidade, frequência e quota diária.');
end;
$$;

grant execute on function public.next_ad(text) to anon, authenticated;

-- Admin: fila de assinaturas com período --------------------------------

create or replace function public.admin_join_payments()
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
      'id', j.id, 'store_id', j.store_id, 'store_name', j.store_name,
      'requested_by', j.requested_by, 'amount_usd', j.amount_usd, 'currency', j.currency,
      'reference', j.reference, 'paid_on', j.paid_on, 'proof_path', j.proof_path,
      'bank_account_id', j.bank_account_id,
      'bank_name', b.bank_name, 'bank_account_number', b.account_number,
      'bank_holder', b.account_holder, 'bank_currency', b.currency,
      'status', j.status, 'review_reason', j.review_reason,
      'reviewed_by', j.reviewed_by_name, 'reviewed_at', j.reviewed_at, 'created_at', j.created_at,
      'plan_code', j.plan_code, 'period_months', j.period_months,
      'period_start', j.period_start, 'period_end', j.period_end
    ) order by j.created_at desc)
    from public.v_join_payments j
    left join public.platform_bank_accounts b on b.id = j.bank_account_id
  ), '[]'::jsonb);
end;
$$;

grant execute on function public.admin_join_payments() to authenticated;
