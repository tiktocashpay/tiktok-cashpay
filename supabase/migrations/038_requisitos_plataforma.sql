-- TikTok CashPay — 038 — Regras comerciais, IBAN, bancos, afiliados e instituições
-- Consolida os requisitos de 2026-12-16: quatro planos, cooldown de pacotes,
-- IBAN por utilizador, métodos de pagamento, afiliados e informação institucional.

-- Planos de assinatura -------------------------------------------------------

insert into public.subscription_plans
  (code, name, description, price_usd, period_months, daily_start_cap, ad_limit,
   retention_pct, priority, max_stores, features, is_active, is_featured)
values
  ('loja_semestral', 'Plano mínimo', 'Entrada na plataforma, com uma loja e capacidade base.', 25, 6, 50, 3, 50, 0, 1,
   '["1 loja", "3 anúncios ativos", "50 inícios por dia", "Distribuição central TikTok CashPay"]'::jsonb, true, false),
  ('plano_2', 'Plano 2', 'Mais capacidade de anúncios e distribuição para lojas em crescimento.', 45, 6, 100, 10, 50, 10, 1,
   '["1 loja", "10 anúncios ativos", "100 inícios por dia", "Distribuição central TikTok CashPay"]'::jsonb, true, false),
  ('plano_3', 'Plano 3', 'Plano profissional para operações com maior volume.', 80, 6, 200, 25, 50, 20, 2,
   '["2 lojas", "25 anúncios ativos", "200 inícios por dia", "Distribuição central TikTok CashPay"]'::jsonb, true, false),
  ('plano_4', 'Plano 4', 'Capacidade máxima para operações de grande escala.', 100, 6, 400, 50, 50, 30, 3,
   '["3 lojas", "50 anúncios ativos", "400 inícios por dia", "Distribuição central TikTok CashPay"]'::jsonb, true, false)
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
  is_featured = excluded.is_featured;

-- Confirmação de email: o registo conclui sem confirmação enquanto não houver SMTP.
update public.platform_settings
set require_email_confirmation = false,
    updated_at = now()
where id = 1;

-- IBAN do utilizador ---------------------------------------------------------

alter table public.profiles
  add column if not exists iban text,
  add column if not exists iban_holder text,
  add column if not exists bank_name text;

alter table public.profiles
  drop constraint if exists profiles_iban_check;
alter table public.profiles
  add constraint profiles_iban_check
  check (iban is null or length(regexp_replace(iban, '\s', '', 'g')) between 15 and 34);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_country text := coalesce(new.raw_user_meta_data ->> 'country', 'Angola');
  v_currency text := upper(nullif(trim(coalesce(new.raw_user_meta_data ->> 'currency', '')), ''));
  v_iban text := nullif(upper(regexp_replace(coalesce(new.raw_user_meta_data ->> 'iban', ''), '\s', '', 'g')), '');
  v_bank text := nullif(trim(coalesce(new.raw_user_meta_data ->> 'bank_name', '')), '');
  v_holder text := nullif(trim(coalesce(new.raw_user_meta_data ->> 'iban_holder', '')), '');
  v_ref_code text := upper(nullif(trim(coalesce(new.raw_user_meta_data ->> 'referral_code', '')), ''));
  v_affiliate uuid;
begin
  insert into public.profiles (id, full_name, email, country, currency, iban, iban_holder, bank_name)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    coalesce(new.email, ''),
    v_country,
    coalesce(v_currency, public.currency_for_country(v_country)),
    v_iban,
    v_holder,
    v_bank
  )
  on conflict (id) do update set
    iban = coalesce(excluded.iban, profiles.iban),
    iban_holder = coalesce(excluded.iban_holder, profiles.iban_holder),
    bank_name = coalesce(excluded.bank_name, profiles.bank_name);

  if v_ref_code is not null then
    select ap.user_id into v_affiliate
    from public.affiliate_profiles ap
    where ap.code = v_ref_code
      and ap.user_id <> new.id;

    if v_affiliate is not null
       and (select count(*) from public.affiliate_referrals r where r.affiliate_id = v_affiliate and r.status = 'active') < 30
       and not exists (select 1 from public.affiliate_referrals r where r.referred_id = new.id) then
      insert into public.affiliate_referrals (affiliate_id, referred_id, status)
      values (v_affiliate, new.id, 'active')
      on conflict (referred_id) do nothing;
    end if;
  end if;

  return new;
end;
$$;

-- Contas bancárias TikTok CashPay: IBAN e Multicaixa ---------------------------------

alter table public.platform_bank_accounts
  add column if not exists method text not null default 'iban',
  add column if not exists label text not null default '',
  add column if not exists reserved_until timestamptz,
  add column if not exists reserved_by uuid references public.profiles (id) on delete set null,
  add column if not exists last_assigned_at timestamptz;

alter table public.platform_bank_accounts
  drop constraint if exists platform_bank_method_check;
alter table public.platform_bank_accounts
  add constraint platform_bank_method_check check (method in ('iban', 'multicaixa'));

alter table public.store_join_payments
  add column if not exists payment_method text not null default 'transfer';

create or replace function public.enforce_platform_bank_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
begin
  if new.status = 'active' then
    select count(*) into v_count
    from public.platform_bank_accounts b
    where b.country = new.country
      and b.method = new.method
      and b.status = 'active'
      and b.id is distinct from new.id;

    if v_count >= 20 then
      raise exception 'O limite é de 20 dados ativos por país e método.' using errcode = 'P0001';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists enforce_platform_bank_limit on public.platform_bank_accounts;
create trigger enforce_platform_bank_limit
  before insert or update of status, country, method on public.platform_bank_accounts
  for each row execute function public.enforce_platform_bank_limit();

create or replace function public.admin_save_bank_account(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid := nullif(p_payload ->> 'id', '')::uuid;
  v_row public.platform_bank_accounts;
  v_before jsonb;
  v_preferred boolean := coalesce((p_payload ->> 'is_preferred')::boolean, false);
  v_method text := coalesce(nullif(trim(p_payload ->> 'method'), ''), 'iban');
begin
  if not public.can_finance(auth.uid()) then
    raise exception 'Sem permissão financeira.' using errcode = '42501';
  end if;
  if v_method not in ('iban', 'multicaixa') then
    raise exception 'Método inválido.' using errcode = 'P0001';
  end if;
  if length(trim(coalesce(p_payload ->> 'bank_name', ''))) < 3 then
    raise exception 'Indique o banco ou operador.' using errcode = 'P0001';
  end if;
  if length(regexp_replace(coalesce(p_payload ->> 'account_number', ''), '\s', '', 'g')) < 8 then
    raise exception 'Indique um número de conta válido.' using errcode = 'P0001';
  end if;

  if v_preferred then
    update public.platform_bank_accounts
    set is_preferred = false
    where country = p_payload ->> 'country'
      and method = v_method
      and id is distinct from v_id;
  end if;

  if v_id is null then
    insert into public.platform_bank_accounts
      (country, bank_name, account_holder, currency, account_number, instructions,
       is_preferred, status, created_by, method, label)
    values (
      p_payload ->> 'country', trim(p_payload ->> 'bank_name'), trim(p_payload ->> 'account_holder'),
      p_payload ->> 'currency', trim(p_payload ->> 'account_number'),
      coalesce(p_payload ->> 'instructions', ''), v_preferred, 'active', auth.uid(),
      v_method, coalesce(p_payload ->> 'label', '')
    )
    returning * into v_row;
    perform public.write_audit('bank_account.created', 'platform_bank_accounts', v_row.id, null, null,
      jsonb_build_object('bank', v_row.bank_name, 'method', v_row.method, 'currency', v_row.currency));
  else
    select jsonb_build_object('bank', bank_name, 'account_number', account_number)
    into v_before from public.platform_bank_accounts where id = v_id;

    update public.platform_bank_accounts
    set country = p_payload ->> 'country',
        bank_name = trim(p_payload ->> 'bank_name'),
        account_holder = trim(p_payload ->> 'account_holder'),
        currency = p_payload ->> 'currency',
        account_number = trim(p_payload ->> 'account_number'),
        instructions = coalesce(p_payload ->> 'instructions', ''),
        is_preferred = v_preferred,
        method = v_method,
        label = coalesce(p_payload ->> 'label', '')
    where id = v_id
    returning * into v_row;

    if v_row.id is null then
      raise exception 'Conta não encontrada.' using errcode = 'P0001';
    end if;
    perform public.write_audit('bank_account.updated', 'platform_bank_accounts', v_row.id, null, v_before,
      jsonb_build_object('bank', v_row.bank_name, 'method', v_row.method, 'currency', v_row.currency));
  end if;

  return to_jsonb(v_row);
end;
$$;

grant execute on function public.admin_save_bank_account(jsonb) to authenticated;

create or replace function public.reserve_join_bank_account(
  p_store_id uuid,
  p_method text default 'iban'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_store public.stores;
  v_bank public.platform_bank_accounts;
  v_method text := lower(trim(coalesce(p_method, 'iban')));
  v_reserved_until timestamptz;
begin
  if not public.is_store_member(p_store_id, auth.uid()) then
    raise exception 'Sem permissão para esta loja.' using errcode = '42501';
  end if;
  if v_method not in ('iban', 'multicaixa') then
    raise exception 'Método de pagamento inválido.' using errcode = 'P0001';
  end if;

  select * into v_store from public.stores where id = p_store_id;
  if v_store.id is null then
    raise exception 'Loja não encontrada.' using errcode = 'P0001';
  end if;

  select b.* into v_bank
  from public.store_join_payments j
  join public.platform_bank_accounts b on b.id = j.bank_account_id
  where j.store_id = p_store_id
    and b.status = 'active'
    and b.method = v_method
    and b.reserved_until is not null
    and b.reserved_until > now()
    and b.reserved_by = auth.uid()
  limit 1;

  if v_bank.id is not null then
    return jsonb_build_object(
      'id', v_bank.id, 'country', v_bank.country, 'bank_name', v_bank.bank_name,
      'account_holder', v_bank.account_holder, 'currency', v_bank.currency,
      'account_number', v_bank.account_number, 'instructions', v_bank.instructions,
      'is_preferred', v_bank.is_preferred, 'status', v_bank.status,
      'method', v_bank.method, 'label', v_bank.label, 'reserved_until', v_bank.reserved_until
    );
  end if;

  update public.platform_bank_accounts
  set reserved_until = null, reserved_by = null
  where reserved_until is not null and reserved_until <= now();

  select b.* into v_bank
  from public.platform_bank_accounts b
  where b.country = v_store.country
    and b.method = v_method
    and b.status = 'active'
  order by b.is_preferred desc, b.last_assigned_at nulls first, b.created_at, b.id
  limit 1;

  if v_bank.id is null then
    return null;
  end if;

  v_reserved_until := now() + interval '4 minutes';
  update public.platform_bank_accounts
  set reserved_until = v_reserved_until,
      reserved_by = auth.uid(),
      last_assigned_at = now()
  where id = v_bank.id
  returning * into v_bank;

  update public.store_join_payments
  set bank_account_id = v_bank.id,
      payment_method = v_method
  where store_id = p_store_id;

  return jsonb_build_object(
    'id', v_bank.id, 'country', v_bank.country, 'bank_name', v_bank.bank_name,
    'account_holder', v_bank.account_holder, 'currency', v_bank.currency,
    'account_number', v_bank.account_number, 'instructions', v_bank.instructions,
    'is_preferred', v_bank.is_preferred, 'status', v_bank.status,
    'method', v_bank.method, 'label', v_bank.label, 'reserved_until', v_bank.reserved_until
  );
end;
$$;

grant execute on function public.reserve_join_bank_account(uuid, text) to authenticated;

-- Cooldown de 30 dias por pacote de anúncios ---------------------------------

create or replace function public.purchase_package_v2(
  p_store_id uuid,
  p_package_id uuid,
  p_reference text,
  p_paid_on date,
  p_proof_path text,
  p_ad_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_store public.stores;
  v_package public.ad_packages;
  v_offer public.store_package_offers;
  v_account public.store_payout_accounts;
  v_ad public.ads;
  v_purchase public.package_purchases;
  v_profile public.profiles;
begin
  if v_user is null then
    raise exception 'Sessão necessária.' using errcode = '42501';
  end if;
  select * into v_store from public.stores where id = p_store_id and status = 'active';
  if v_store.id is null then
    raise exception 'Loja indisponível.' using errcode = 'P0001';
  end if;
  if v_store.owner_id = v_user then
    raise exception 'Não pode comprar pacotes da sua própria loja.' using errcode = 'P0001';
  end if;
  select * into v_package from public.ad_packages where id = p_package_id and is_active;
  if v_package.id is null then
    raise exception 'Pacote indisponível.' using errcode = 'P0001';
  end if;
  select * into v_offer
  from public.store_package_offers
  where store_id = p_store_id and package_id = p_package_id and is_active;
  if v_offer.store_id is null then
    raise exception 'Esta loja não está a revender o pacote.' using errcode = 'P0001';
  end if;
  select * into v_account
  from public.store_payout_accounts
  where store_id = p_store_id and status = 'verified';
  if v_account.id is null then
    raise exception 'A loja ainda não tem conta de recebimento verificada.' using errcode = 'P0001';
  end if;
  if p_ad_id is not null then
    select * into v_ad from public.ads where id = p_ad_id;
    if v_ad.id is null or not public.is_store_member(v_ad.store_id, v_user) then
      raise exception 'O anúncio escolhido não pertence à sua loja.' using errcode = 'P0001';
    end if;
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

  if exists (
    select 1 from public.package_purchases
    where buyer_id = v_user
      and package_id = p_package_id
      and status in ('requested', 'proof_submitted', 'confirmed')
      and created_at > now() - interval '30 days'
  ) then
    raise exception 'Já utilizou este pacote nos últimos 30 dias. Escolha outro pacote de anúncios disponível.' using errcode = 'P0001';
  end if;

  select * into v_profile from public.profiles where id = v_user;

  insert into public.package_purchases
    (buyer_id, store_id, package_id, ad_id, buyer_name, store_name, store_slug,
     package_name, package_code, amount, currency, status, reference, paid_on,
     proof_path, payment_bank_name, payment_account_holder, payment_account_number,
     views_total, views_daily, duration_days)
  values
    (v_user, p_store_id, p_package_id, p_ad_id, coalesce(v_profile.full_name, ''),
     v_store.name, v_store.slug, v_package.name, v_package.code,
     v_offer.resale_amount, v_offer.currency, 'proof_submitted',
     trim(p_reference), p_paid_on, p_proof_path, v_account.bank_name,
     v_account.account_holder, v_account.account_number, v_package.total_views,
     v_package.daily_views, v_package.duration_days)
  returning * into v_purchase;

  perform public.write_audit(
    'package.purchase_submitted', 'package_purchases', v_purchase.id,
    trim(p_reference), null, to_jsonb(v_purchase)
  );
  return to_jsonb(v_purchase);
end;
$$;

grant execute on function public.purchase_package_v2(uuid, uuid, text, date, text, uuid) to authenticated;

create or replace function public.my_package_cooldowns()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'package_id', c.package_id,
    'last_used_at', c.last_used_at,
    'available_at', c.last_used_at + interval '30 days'
  ) order by c.last_used_at desc), '[]'::jsonb)
  from (
    select p.package_id, max(p.created_at) as last_used_at
    from public.package_purchases p
    where p.buyer_id = auth.uid()
      and p.status in ('requested', 'proof_submitted', 'confirmed')
      and p.created_at > now() - interval '30 days'
    group by p.package_id
  ) c;
$$;

grant execute on function public.my_package_cooldowns() to authenticated;

-- Afiliados ------------------------------------------------------------------

create table if not exists public.affiliate_profiles (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  code text not null unique,
  max_referrals integer not null default 30 check (max_referrals between 0 and 30),
  created_at timestamptz not null default now()
);

create table if not exists public.affiliate_referrals (
  id uuid primary key default gen_random_uuid(),
  affiliate_id uuid not null references public.profiles (id) on delete cascade,
  referred_id uuid not null unique references public.profiles (id) on delete cascade,
  status text not null default 'active' check (status in ('active', 'cancelled')),
  created_at timestamptz not null default now()
);

create index if not exists affiliate_referrals_affiliate_idx
  on public.affiliate_referrals (affiliate_id, created_at desc);

create table if not exists public.affiliate_commissions (
  id uuid primary key default gen_random_uuid(),
  affiliate_id uuid not null references public.profiles (id) on delete cascade,
  referred_id uuid not null references public.profiles (id) on delete cascade,
  withdrawal_id uuid not null unique references public.user_withdrawals (id) on delete restrict,
  amount numeric(14, 2) not null check (amount > 0),
  currency text not null,
  amount_usd numeric(14, 2) not null default 0,
  status text not null default 'approved' check (status in ('approved', 'cancelled')),
  created_at timestamptz not null default now()
);

create index if not exists affiliate_commissions_affiliate_idx
  on public.affiliate_commissions (affiliate_id, created_at desc);

alter table public.affiliate_profiles enable row level security;
alter table public.affiliate_referrals enable row level security;
alter table public.affiliate_commissions enable row level security;

drop policy if exists affiliate_profiles_own on public.affiliate_profiles;
create policy affiliate_profiles_own on public.affiliate_profiles
  for select to authenticated using (user_id = auth.uid() or public.is_staff(auth.uid()));

drop policy if exists affiliate_referrals_own on public.affiliate_referrals;
create policy affiliate_referrals_own on public.affiliate_referrals
  for select to authenticated using (affiliate_id = auth.uid() or public.is_staff(auth.uid()));

drop policy if exists affiliate_commissions_own on public.affiliate_commissions;
create policy affiliate_commissions_own on public.affiliate_commissions
  for select to authenticated using (affiliate_id = auth.uid() or public.is_staff(auth.uid()));

grant select on public.affiliate_profiles, public.affiliate_referrals, public.affiliate_commissions to authenticated;

create or replace function public._ensure_affiliate_profile(p_user_id uuid)
returns public.affiliate_profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.affiliate_profiles;
  v_code text;
  v_attempt integer := 0;
begin
  select * into v_row from public.affiliate_profiles where user_id = p_user_id;
  if v_row.user_id is not null then
    return v_row;
  end if;

  loop
    v_attempt := v_attempt + 1;
    v_code := upper(substr(replace(p_user_id::text, '-', ''), 1, 6) || lpad(v_attempt::text, 2, '0'));
    begin
      insert into public.affiliate_profiles (user_id, code)
      values (p_user_id, v_code)
      returning * into v_row;
      exit;
    exception when unique_violation then
      if v_attempt > 9 then
        raise;
      end if;
    end;
  end loop;

  return v_row;
end;
$$;

revoke all on function public._ensure_affiliate_profile(uuid) from public;

create or replace function public.my_affiliate()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.affiliate_profiles;
  v_count integer;
  v_commissions numeric := 0;
  v_commission_usd numeric := 0;
begin
  if v_uid is null then
    raise exception 'Sessão necessária.' using errcode = '42501';
  end if;
  v_profile := public._ensure_affiliate_profile(v_uid);

  select count(*) into v_count
  from public.affiliate_referrals where affiliate_id = v_uid and status = 'active';

  select coalesce(sum(amount), 0), coalesce(sum(amount_usd), 0)
  into v_commissions, v_commission_usd
  from public.affiliate_commissions
  where affiliate_id = v_uid and status = 'approved';

  return jsonb_build_object(
    'code', v_profile.code,
    'invite_url', 'https://tiktok-cashpay.vercel.app/registar?ref=' || v_profile.code,
    'max_referrals', v_profile.max_referrals,
    'referral_count', v_count,
    'remaining', greatest(0, v_profile.max_referrals - v_count),
    'commission_pct', 5,
    'commission_total', v_commissions,
    'commission_total_usd', v_commission_usd,
    'referrals', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', r.id,
        'name', p.full_name,
        'email', p.email,
        'created_at', r.created_at,
        'status', r.status
      ) order by r.created_at desc)
      from public.affiliate_referrals r
      join public.profiles p on p.id = r.referred_id
      where r.affiliate_id = v_uid
    ), '[]'::jsonb),
    'commissions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', c.id,
        'amount', c.amount,
        'currency', c.currency,
        'amount_usd', c.amount_usd,
        'created_at', c.created_at
      ) order by c.created_at desc)
      from public.affiliate_commissions c
      where c.affiliate_id = v_uid
    ), '[]'::jsonb)
  );
end;
$$;

grant execute on function public.my_affiliate() to authenticated;

create or replace function public.affiliate_commission_on_withdrawal()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_affiliate uuid;
  v_amount numeric;
  v_amount_usd numeric;
begin
  if new.status in ('approved', 'paid') and old.status not in ('approved', 'paid') then
    select r.affiliate_id into v_affiliate
    from public.affiliate_referrals r
    where r.referred_id = new.user_id and r.status = 'active'
    limit 1;

    if v_affiliate is not null
       and not exists (select 1 from public.affiliate_commissions c where c.withdrawal_id = new.id) then
      v_amount := round(new.amount * 0.05, 2);
      v_amount_usd := round(new.amount_usd * 0.05, 2);
      if v_amount > 0 then
        insert into public.affiliate_commissions
          (affiliate_id, referred_id, withdrawal_id, amount, currency, amount_usd, status)
        values
          (v_affiliate, new.user_id, new.id, v_amount, new.currency, v_amount_usd, 'approved');

        insert into public.user_earnings
          (user_id, amount, currency, status, source_type, source_id, description, approved_at)
        values
          (v_affiliate, v_amount, new.currency, 'approved', 'affiliate_commission', new.id,
           'Comissão de afiliado sobre levantamento', now());
      end if;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists affiliate_commission_on_withdrawal on public.user_withdrawals;
create trigger affiliate_commission_on_withdrawal
  after update of status on public.user_withdrawals
  for each row execute function public.affiliate_commission_on_withdrawal();

-- Lista de beneficiários que a loja deve pagar -------------------------------

alter table public.store_financial_obligations
  add column if not exists beneficiary_id uuid references public.profiles (id) on delete set null;

create or replace function public.set_obligation_beneficiary()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.kind = 'user_payout'
     and new.source_type = 'ad_distribution'
     and new.source_id is not null
     and new.beneficiary_id is null then
    select p.id into new.beneficiary_id
    from public.ad_distributions d
    join public.profiles p on p.viewer_ref = d.viewer_ref
    where d.id = new.source_id
    limit 1;
  end if;
  return new;
end;
$$;

drop trigger if exists set_obligation_beneficiary on public.store_financial_obligations;
create trigger set_obligation_beneficiary
  before insert on public.store_financial_obligations
  for each row execute function public.set_obligation_beneficiary();

update public.store_financial_obligations o
set beneficiary_id = p.id
from public.ad_distributions d
join public.profiles p on p.viewer_ref = d.viewer_ref
where o.source_type = 'ad_distribution'
  and o.source_id = d.id
  and o.kind = 'user_payout'
  and o.beneficiary_id is null;

create or replace function public.store_payout_beneficiaries(p_store_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_store_member(p_store_id, auth.uid()) then
    raise exception 'Sem permissão para esta loja.' using errcode = '42501';
  end if;

  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'obligation_id', o.id,
      'user_id', p.id,
      'name', p.full_name,
      'email', p.email,
      'iban', p.iban,
      'iban_holder', p.iban_holder,
      'bank_name', p.bank_name,
      'amount', o.amount,
      'currency', o.currency,
      'status', o.status,
      'due_date', o.due_date,
      'description', o.description,
      'affiliate_id', r.affiliate_id,
      'affiliate_name', ap.full_name
    ) order by o.due_date nulls last, o.created_at)
    from public.store_financial_obligations o
    left join public.profiles p on p.id = o.beneficiary_id
    left join public.affiliate_referrals r on r.referred_id = p.id and r.status = 'active'
    left join public.profiles ap on ap.id = r.affiliate_id
    where o.store_id = p_store_id
      and o.kind = 'user_payout'
      and o.status in ('pending', 'approved')
  ), '[]'::jsonb);
end;
$$;

grant execute on function public.store_payout_beneficiaries(uuid) to authenticated;

-- Informação institucional e parceiros --------------------------------------

create table if not exists public.company_profile (
  id integer primary key default 1 check (id = 1),
  display_name text not null default 'TikTok CashPay',
  legal_name text not null default '',
  tax_id text not null default '',
  email text not null default '',
  phone text not null default '',
  address text not null default '',
  website text not null default '',
  description text not null default '',
  logo_url text not null default '',
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);

insert into public.company_profile (id)
values (1)
on conflict (id) do nothing;

create table if not exists public.company_partners (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  partnership_type text not null default '',
  description text not null default '',
  website text not null default '',
  logo_url text not null default '',
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists set_updated_at on public.company_partners;
create trigger set_updated_at
  before update on public.company_partners
  for each row execute function public.set_updated_at();

alter table public.company_profile enable row level security;
alter table public.company_partners enable row level security;

drop policy if exists company_profile_public on public.company_profile;
create policy company_profile_public on public.company_profile
  for select to anon, authenticated using (true);

drop policy if exists company_partners_public on public.company_partners;
create policy company_partners_public on public.company_partners
  for select to anon, authenticated using (is_active or public.is_staff(auth.uid()));

revoke insert, update, delete on public.company_profile, public.company_partners from anon, authenticated;
grant select on public.company_profile, public.company_partners to anon, authenticated;

create or replace function public.admin_company_profile()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_staff(auth.uid()) then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  return (select to_jsonb(c) from public.company_profile c where c.id = 1);
end;
$$;

grant execute on function public.admin_company_profile() to authenticated;

create or replace function public.admin_save_company_profile(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.company_profile;
begin
  if not public.can_finance(auth.uid()) then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  update public.company_profile set
    display_name = coalesce(nullif(trim(p_payload ->> 'display_name'), ''), 'TikTok CashPay'),
    legal_name = coalesce(p_payload ->> 'legal_name', ''),
    tax_id = coalesce(p_payload ->> 'tax_id', ''),
    email = coalesce(p_payload ->> 'email', ''),
    phone = coalesce(p_payload ->> 'phone', ''),
    address = coalesce(p_payload ->> 'address', ''),
    website = coalesce(p_payload ->> 'website', ''),
    description = coalesce(p_payload ->> 'description', ''),
    logo_url = coalesce(p_payload ->> 'logo_url', ''),
    updated_by = auth.uid(),
    updated_at = now()
  where id = 1
  returning * into v_row;

  perform public.write_audit('company.profile_updated', 'company_profile', null, null, null, to_jsonb(v_row));
  return to_jsonb(v_row);
end;
$$;

grant execute on function public.admin_save_company_profile(jsonb) to authenticated;

create or replace function public.admin_company_partners()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_staff(auth.uid()) then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(to_jsonb(p) order by p.sort_order, p.name)
    from public.company_partners p
  ), '[]'::jsonb);
end;
$$;

grant execute on function public.admin_company_partners() to authenticated;

create or replace function public.admin_save_company_partner(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid := nullif(p_payload ->> 'id', '')::uuid;
  v_row public.company_partners;
begin
  if not public.can_finance(auth.uid()) then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  if length(trim(coalesce(p_payload ->> 'name', ''))) < 2 then
    raise exception 'Indique o nome da empresa parceira.' using errcode = 'P0001';
  end if;

  if v_id is null then
    insert into public.company_partners
      (name, partnership_type, description, website, logo_url, sort_order, is_active)
    values (
      trim(p_payload ->> 'name'), coalesce(p_payload ->> 'partnership_type', ''),
      coalesce(p_payload ->> 'description', ''), coalesce(p_payload ->> 'website', ''),
      coalesce(p_payload ->> 'logo_url', ''),
      coalesce((p_payload ->> 'sort_order')::integer, 0),
      coalesce((p_payload ->> 'is_active')::boolean, true)
    )
    returning * into v_row;
  else
    update public.company_partners set
      name = trim(p_payload ->> 'name'),
      partnership_type = coalesce(p_payload ->> 'partnership_type', ''),
      description = coalesce(p_payload ->> 'description', ''),
      website = coalesce(p_payload ->> 'website', ''),
      logo_url = coalesce(p_payload ->> 'logo_url', ''),
      sort_order = coalesce((p_payload ->> 'sort_order')::integer, 0),
      is_active = coalesce((p_payload ->> 'is_active')::boolean, true)
    where id = v_id
    returning * into v_row;

    if v_row.id is null then
      raise exception 'Empresa parceira não encontrada.' using errcode = 'P0001';
    end if;
  end if;

  perform public.write_audit('company.partner_saved', 'company_partners', v_row.id, null, null, to_jsonb(v_row));
  return to_jsonb(v_row);
end;
$$;

grant execute on function public.admin_save_company_partner(jsonb) to authenticated;

create or replace function public.admin_delete_company_partner(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.can_finance(auth.uid()) then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  delete from public.company_partners where id = p_id;
  perform public.write_audit('company.partner_deleted', 'company_partners', p_id, null, null, null);
end;
$$;

grant execute on function public.admin_delete_company_partner(uuid) to authenticated;

-- Câmbios adicionais para os países/idiomas suportados ----------------------

insert into public.currency_rates (currency, units_per_usd)
values
  ('GBP', 0.79), ('CNY', 7.25), ('JPY', 157), ('CAD', 1.37), ('AUD', 1.52),
  ('CHF', 0.88), ('ZAR', 18.5), ('NGN', 1500), ('KES', 129), ('GHS', 15),
  ('INR', 83), ('AED', 3.67), ('SAR', 3.75), ('TRY', 32), ('MXN', 17),
  ('ARS', 900), ('CLP', 950), ('COP', 4000), ('PEN', 3.7), ('EGP', 48),
  ('MAD', 10), ('RUB', 90), ('KRW', 1380), ('SGD', 1.35), ('HKD', 7.8),
  ('NZD', 1.64), ('SEK', 10.5), ('NOK', 10.7), ('DKK', 6.9), ('PLN', 4),
  ('CZK', 23), ('HUF', 360), ('RON', 4.6), ('BGN', 1.8), ('ILS', 3.7),
  ('PKR', 278), ('BDT', 117), ('LKR', 300), ('THB', 36), ('VND', 25000),
  ('IDR', 16000), ('MYR', 4.7), ('PHP', 58), ('TWD', 32), ('KZT', 450),
  ('UAH', 41)
on conflict (currency) do nothing;
