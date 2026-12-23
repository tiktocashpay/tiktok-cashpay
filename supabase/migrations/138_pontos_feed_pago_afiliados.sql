-- 138: pontos do feed grátis, pacotes de espectador, fecho diário do feed pago
-- e programa de afiliados v2. Os pontos não são dinheiro; o bónus consome pontos
-- e paga-se pela carteira/levantamentos existentes.

alter table public.finance_settings
  add column if not exists points_model_enabled boolean not null default true,
  add column if not exists paid_feed_enabled boolean not null default false,
  add column if not exists affiliate_program_v2_enabled boolean not null default true,
  add column if not exists points_per_free_view integer not null default 10
    check (points_per_free_view between 0 and 10000),
  add column if not exists max_free_views_per_day integer not null default 30
    check (max_free_views_per_day between 1 and 10000),
  add column if not exists max_points_per_day integer not null default 300
    check (max_points_per_day between 0 and 1000000),
  add column if not exists points_maturity_hours integer not null default 24
    check (points_maturity_hours between 0 and 720),
  add column if not exists points_expiry_months integer not null default 12
    check (points_expiry_months between 1 and 120),
  add column if not exists point_bonus_threshold integer not null default 10000
    check (point_bonus_threshold > 0),
  add column if not exists point_bonus_amount_aoa numeric(14, 2) not null default 2000
    check (point_bonus_amount_aoa > 0),
  add column if not exists point_bonus_min_affiliates integer not null default 10
    check (point_bonus_min_affiliates between 1 and 30),
  add column if not exists point_bonus_cooldown_days integer not null default 30
    check (point_bonus_cooldown_days between 0 and 365),
  add column if not exists affiliate_term_months integer not null default 12
    check (affiliate_term_months between 1 and 24),
  add column if not exists affiliate_rate_default_pct numeric(5, 2) not null default 10
    check (affiliate_rate_default_pct between 0 and 100),
  add column if not exists affiliate_rate_store_pct numeric(5, 2) not null default 5
    check (affiliate_rate_store_pct between 0 and 100),
  add column if not exists paid_feed_daily_limit integer not null default 10
    check (paid_feed_daily_limit between 1 and 1000),
  add column if not exists paid_feed_reward_mode text not null default 'cash'
    check (paid_feed_reward_mode in ('cash', 'points_cash'));

-- Pontos ---------------------------------------------------------------------

create table if not exists public.point_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  points integer not null check (points <> 0),
  kind text not null check (kind in (
    'free_view', 'bonus_lock', 'bonus_consume', 'bonus_release',
    'reversal', 'adjustment', 'expiry'
  )),
  status text not null check (status in (
    'pending', 'available', 'locked', 'consumed', 'reversed', 'expired'
  )),
  source_type text not null default 'manual',
  source_id uuid,
  idempotency_key text not null unique,
  available_at timestamptz,
  expires_at timestamptz,
  description text not null default '',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists point_ledger_user_idx
  on public.point_ledger (user_id, created_at desc);
create index if not exists point_ledger_status_idx
  on public.point_ledger (user_id, status, available_at);

-- Bónus de afiliados ---------------------------------------------------------

create table if not exists public.point_bonus_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  points_used integer not null default 10000 check (points_used > 0),
  base_amount numeric(14, 2) not null check (base_amount > 0),
  affiliate_bonus numeric(14, 2) not null default 0 check (affiliate_bonus >= 0),
  total_amount numeric(14, 2) not null check (total_amount > 0),
  currency text not null,
  status text not null default 'requested'
    check (status in ('requested', 'under_review', 'approved', 'paid', 'rejected', 'cancelled')),
  method text not null default '',
  details text not null default '',
  withdrawal_id uuid unique references public.user_withdrawals (id) on delete set null,
  earning_id uuid unique references public.user_earnings (id) on delete set null,
  requested_at timestamptz not null default now(),
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  paid_at timestamptz,
  decision_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists point_bonus_user_idx
  on public.point_bonus_requests (user_id, created_at desc);
create index if not exists point_bonus_status_idx
  on public.point_bonus_requests (status, requested_at);

drop trigger if exists set_updated_at on public.point_bonus_requests;
create trigger set_updated_at
  before update on public.point_bonus_requests
  for each row execute function public.set_updated_at();

-- Pacotes de espectador ------------------------------------------------------

create table if not exists public.viewer_packages (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  description text not null default '',
  price_amount numeric(14, 2) not null check (price_amount > 0),
  currency text not null default 'AOA',
  duration_days integer not null check (duration_days between 7 and 365),
  daily_paid_views integer not null default 10 check (daily_paid_views between 1 and 1000),
  reward_mode text not null default 'cash' check (reward_mode in ('cash', 'points_cash')),
  is_active boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists set_updated_at on public.viewer_packages;
create trigger set_updated_at
  before update on public.viewer_packages
  for each row execute function public.set_updated_at();

create table if not exists public.viewer_package_purchases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  package_id uuid not null references public.viewer_packages (id) on delete restrict,
  package_code text not null default '',
  package_name text not null default '',
  amount numeric(14, 2) not null check (amount > 0),
  currency text not null,
  status text not null default 'proof_submitted'
    check (status in ('requested', 'proof_submitted', 'active', 'rejected', 'cancelled', 'expired')),
  reference text not null default '',
  paid_on date,
  proof_path text,
  starts_at timestamptz,
  expires_at timestamptz,
  duration_days integer not null default 7 check (duration_days between 7 and 365),
  daily_paid_views integer not null default 10 check (daily_paid_views between 1 and 1000),
  reward_mode text not null default 'cash' check (reward_mode in ('cash', 'points_cash')),
  review_reason text,
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists viewer_package_purchases_user_idx
  on public.viewer_package_purchases (user_id, created_at desc);
create index if not exists viewer_package_purchases_status_idx
  on public.viewer_package_purchases (status, created_at desc);

drop trigger if exists set_updated_at on public.viewer_package_purchases;
create trigger set_updated_at
  before update on public.viewer_package_purchases
  for each row execute function public.set_updated_at();

-- Distribuição: separa feed grátis de feed pago ------------------------------

alter table public.ad_distributions
  add column if not exists feed_type text not null default 'free'
    check (feed_type in ('free', 'paid')),
  add column if not exists viewer_package_id uuid references public.viewer_package_purchases (id) on delete set null,
  add column if not exists paid_reward_amount numeric(14, 2) not null default 0
    check (paid_reward_amount >= 0);

create index if not exists idx_ad_distributions_feed
  on public.ad_distributions (feed_type, user_id, created_at desc);

create or replace function public._inherit_paid_feed_distribution()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_start public.ad_distributions;
begin
  if new.event = 'start' then
    return new;
  end if;
  select * into v_start
  from public.ad_distributions
  where session_token = new.session_token
    and event = 'start'
  order by created_at desc
  limit 1;
  if v_start.id is not null then
    new.feed_type := v_start.feed_type;
    new.viewer_package_id := v_start.viewer_package_id;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_inherit_paid_feed_distribution on public.ad_distributions;
create trigger trg_inherit_paid_feed_distribution
before insert on public.ad_distributions
for each row execute function public._inherit_paid_feed_distribution();

-- Fecho diário do feed pago --------------------------------------------------

create table if not exists public.paid_feed_daily_statements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  day date not null,
  viewer_package_id uuid references public.viewer_package_purchases (id) on delete set null,
  paid_views integer not null default 0 check (paid_views >= 0),
  gross_amount numeric(14, 2) not null default 0 check (gross_amount >= 0),
  package_daily_cost numeric(14, 2) not null default 0 check (package_daily_cost >= 0),
  adjustments numeric(14, 2) not null default 0,
  net_amount numeric(14, 2) not null default 0,
  currency text not null,
  status text not null default 'closed' check (status in ('open', 'closed', 'paid', 'reversed')),
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, day)
);

create table if not exists public.paid_feed_earnings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  statement_id uuid not null unique references public.paid_feed_daily_statements (id) on delete cascade,
  amount numeric(14, 2) not null check (amount > 0),
  currency text not null,
  status text not null default 'available' check (status in ('pending', 'available', 'paid', 'reversed')),
  created_at timestamptz not null default now()
);

create index if not exists paid_feed_earnings_user_idx
  on public.paid_feed_earnings (user_id, created_at desc);

-- Afiliados: termos de 12 meses e resultado elegível -------------------------

create table if not exists public.affiliate_referral_terms (
  id uuid primary key default gen_random_uuid(),
  referral_id uuid not null unique references public.affiliate_referrals (id) on delete cascade,
  affiliate_id uuid not null references public.profiles (id) on delete cascade,
  referred_id uuid not null references public.profiles (id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status text not null default 'active' check (status in ('active', 'expired', 'cancelled')),
  created_at timestamptz not null default now()
);

create index if not exists affiliate_terms_affiliate_idx
  on public.affiliate_referral_terms (affiliate_id, status, ends_at desc);

create or replace function public._ensure_affiliate_referral_term()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_months integer;
begin
  select affiliate_term_months into v_months from public.finance_settings where id = 1;
  insert into public.affiliate_referral_terms
    (referral_id, affiliate_id, referred_id, starts_at, ends_at, status)
  values
    (new.id, new.affiliate_id, new.referred_id, new.created_at,
     new.created_at + make_interval(months => coalesce(v_months, 12)), 'active')
  on conflict (referral_id) do nothing;
  return new;
end;
$$;

drop trigger if exists trg_ensure_affiliate_referral_term on public.affiliate_referrals;
create trigger trg_ensure_affiliate_referral_term
after insert on public.affiliate_referrals
for each row execute function public._ensure_affiliate_referral_term();

insert into public.affiliate_referral_terms
  (referral_id, affiliate_id, referred_id, starts_at, ends_at, status)
select r.id, r.affiliate_id, r.referred_id, r.created_at,
       r.created_at + make_interval(months => coalesce(fs.affiliate_term_months, 12)),
       case when r.created_at + make_interval(months => coalesce(fs.affiliate_term_months, 12)) <= now()
            then 'expired' else r.status end
from public.affiliate_referrals r
left join public.finance_settings fs on fs.id = 1
on conflict (referral_id) do nothing;

alter table public.affiliate_commissions
  add column if not exists term_id uuid references public.affiliate_referral_terms (id) on delete set null,
  add column if not exists bonus_pct numeric(5, 2) not null default 5
    check (bonus_pct between 0 and 100),
  add column if not exists bonus_request_id uuid references public.point_bonus_requests (id) on delete set null,
  add column if not exists bonus_paid_at timestamptz;

create index if not exists affiliate_commissions_bonus_idx
  on public.affiliate_commissions (affiliate_id, bonus_request_id, status);

update public.affiliate_commissions c
set term_id = t.id
from public.affiliate_referral_terms t
where c.term_id is null
  and t.referral_id = (
    select r.id from public.affiliate_referrals r
    where r.affiliate_id = c.affiliate_id and r.referred_id = c.referred_id
    limit 1
  );

create or replace function public._affiliate_has_store(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.stores s
    where s.owner_id = p_user_id and s.status = 'active'
  ) or exists (
    select 1 from public.store_members m
    join public.stores s on s.id = m.store_id
    where m.user_id = p_user_id and s.status = 'active'
  );
$$;

create or replace function public._qualified_affiliate_count(p_affiliate_id uuid)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select count(distinct r.referred_id)::integer
  from public.affiliate_referrals r
  join public.profiles p on p.id = r.referred_id
  join public.affiliate_referral_terms t on t.referral_id = r.id
  where r.affiliate_id = p_affiliate_id
    and r.status = 'active'
    and p.kyc_status = 'verified'
    and t.status = 'active'
    and t.ends_at > now()
    and exists (
      select 1 from public.package_purchases pp
      where pp.buyer_id = r.referred_id
        and pp.status = 'confirmed'
        and pp.amount > 0
        and pp.duration_days >= 7
        and pp.views_remaining > 0
        and pp.starts_at is not null
        and pp.starts_at <= now()
        and pp.expires_at > now()
    );
$$;

create or replace function public._affiliate_bonus_available(p_affiliate_id uuid, p_currency text)
returns numeric
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_units numeric;
  v_total numeric;
begin
  select public._units_per_usd(p_currency) into v_units;
  if v_units is null or v_units <= 0 then
    return 0;
  end if;
  select coalesce(sum(c.amount_usd), 0)
  into v_total
  from public.affiliate_commissions c
  join public.affiliate_referral_terms t on t.id = c.term_id
  where c.affiliate_id = p_affiliate_id
    and c.status = 'approved'
    and c.bonus_request_id is null
    and t.status = 'active'
    and t.ends_at > now();
  return round(v_total * v_units, 2);
end;
$$;

create or replace function public._affiliate_base_bonus_local(p_currency text)
returns numeric
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_aoa numeric;
  v_local numeric;
  v_amount numeric;
begin
  select point_bonus_amount_aoa into v_amount from public.finance_settings where id = 1;
  select public._units_per_usd('AOA') into v_aoa;
  select public._units_per_usd(p_currency) into v_local;
  if v_aoa is null or v_aoa <= 0 or v_local is null or v_local <= 0 then
    return coalesce(v_amount, 0);
  end if;
  return round(coalesce(v_amount, 0) * v_local / v_aoa, 2);
end;
$$;

-- Substitui o comando antigo: v2 acumula comissão para o bónus, não paga
-- diretamente na carteira; sem v2 mantém o comportamento legado de 5%.
create or replace function public.affiliate_commission_on_package_purchase()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_affiliate uuid;
  v_amount numeric;
  v_amount_usd numeric;
  v_term public.affiliate_referral_terms;
  v_rate numeric;
  v_settings public.finance_settings;
begin
  if new.status = 'confirmed'
     and (tg_op = 'INSERT' or old.status is distinct from 'confirmed') then
    select r.affiliate_id into v_affiliate
    from public.affiliate_referrals r
    where r.referred_id = new.buyer_id and r.status = 'active'
    limit 1;

    if v_affiliate is not null
       and not exists (select 1 from public.affiliate_commissions c where c.purchase_id = new.id) then
      select * into v_settings from public.finance_settings where id = 1;

      if coalesce(v_settings.affiliate_program_v2_enabled, true) then
        select t.* into v_term
        from public.affiliate_referral_terms t
        join public.affiliate_referrals r on r.id = t.referral_id
        where r.affiliate_id = v_affiliate
          and r.referred_id = new.buyer_id
          and t.status = 'active'
          and t.ends_at > now()
        order by t.created_at desc
        limit 1;

        if v_term.id is null then
          return new;
        end if;

        v_rate := case when public._affiliate_has_store(new.buyer_id)
                       then coalesce(v_settings.affiliate_rate_store_pct, 5)
                       else coalesce(v_settings.affiliate_rate_default_pct, 10)
                  end;
        v_amount := round(new.amount * v_rate / 100, 2);
        v_amount_usd := round(public._amount_to_usd(v_amount, new.currency), 2);
        if v_amount > 0 then
          insert into public.affiliate_commissions
            (affiliate_id, referred_id, purchase_id, amount, currency, amount_usd,
             status, term_id, bonus_pct)
          values
            (v_affiliate, new.buyer_id, new.id, v_amount, new.currency, v_amount_usd,
             'approved', v_term.id, v_rate);
        end if;
      else
        v_amount := round(new.amount * 0.05, 2);
        v_amount_usd := round(public._amount_to_usd(v_amount, new.currency), 2);
        if v_amount > 0 then
          insert into public.affiliate_commissions
            (affiliate_id, referred_id, purchase_id, amount, currency, amount_usd, status)
          values
            (v_affiliate, new.buyer_id, new.id, v_amount, new.currency, v_amount_usd, 'approved');

          insert into public.user_earnings
            (user_id, amount, currency, status, source_type, source_id, description, approved_at)
          values
            (v_affiliate, v_amount, new.currency, 'approved', 'affiliate_commission', new.id,
             'Comissão de afiliado sobre pacote', now());
        end if;
      end if;
    end if;
  end if;
  return new;
end;
$$;

-- Pontos por visualização ----------------------------------------------------

create or replace function public._award_points_for_distribution()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_settings public.finance_settings;
  v_today integer;
  v_points_today integer;
  v_points integer;
begin
  if new.event <> 'complete' or new.user_id is null then
    return new;
  end if;
  if coalesce(new.feed_type, 'free') <> 'free' then
    return new;
  end if;

  select * into v_settings from public.finance_settings where id = 1;
  if not coalesce(v_settings.points_model_enabled, true) then
    return new;
  end if;
  v_points := coalesce(v_settings.points_per_free_view, 10);
  if v_points <= 0 then
    return new;
  end if;

  select count(*) into v_today
  from public.ad_distributions d
  where d.user_id = new.user_id
    and d.event = 'complete'
    and coalesce(d.feed_type, 'free') = 'free'
    and (d.created_at at time zone 'Africa/Luanda')::date = (now() at time zone 'Africa/Luanda')::date;

  if v_today > coalesce(v_settings.max_free_views_per_day, 30) then
    return new;
  end if;

  select coalesce(sum(points), 0) into v_points_today
  from public.point_ledger
  where user_id = new.user_id
    and kind = 'free_view'
    and points > 0
    and (created_at at time zone 'Africa/Luanda')::date = (now() at time zone 'Africa/Luanda')::date;

  if v_points_today + v_points > coalesce(v_settings.max_points_per_day, 300) then
    return new;
  end if;

  insert into public.point_ledger
    (user_id, points, kind, status, source_type, source_id, idempotency_key,
     available_at, expires_at, description, metadata)
  values
    (new.user_id, v_points, 'free_view', 'pending', 'ad_distribution', new.id,
     'distribution:' || new.id::text || ':points',
     now() + make_interval(hours => coalesce(v_settings.points_maturity_hours, 24)),
     now() + make_interval(hours => coalesce(v_settings.points_maturity_hours, 24))
       + make_interval(months => coalesce(v_settings.points_expiry_months, 12)),
     'Visualização concluída no feed grátis',
     jsonb_build_object('ad_id', new.ad_id, 'store_id', new.store_id, 'points', v_points))
  on conflict (idempotency_key) do nothing;

  return new;
end;
$$;

drop trigger if exists trg_award_points_for_distribution on public.ad_distributions;
create trigger trg_award_points_for_distribution
after insert on public.ad_distributions
for each row execute function public._award_points_for_distribution();

-- Bloqueia o pagamento legado por visualização quando o modelo de pontos está ativo.
create or replace function public._block_legacy_distribution_earning()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_enabled boolean;
begin
  if new.source_type = 'distribution' then
    select points_model_enabled into v_enabled from public.finance_settings where id = 1;
    if coalesce(v_enabled, true) then
      return null;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_block_legacy_distribution_earning on public.user_earnings;
create trigger trg_block_legacy_distribution_earning
before insert on public.user_earnings
for each row execute function public._block_legacy_distribution_earning();

-- Saldo e maturação ---------------------------------------------------------

create or replace function public._mature_points(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.point_ledger
  set status = 'available'
  where user_id = p_user_id
    and status = 'pending'
    and available_at is not null
    and available_at <= now();

  update public.point_ledger
  set status = 'expired'
  where user_id = p_user_id
    and status = 'available'
    and points > 0
    and expires_at is not null
    and expires_at <= now();
end;
$$;

create or replace function public._point_balance(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_pending integer := 0;
  v_available integer := 0;
  v_locked integer := 0;
  v_consumed integer := 0;
begin
  select coalesce(sum(points), 0) into v_pending
  from public.point_ledger
  where user_id = p_user_id and status = 'pending';

  select coalesce(sum(points), 0) into v_available
  from public.point_ledger
  where user_id = p_user_id and status in ('available', 'consumed', 'locked');

  select abs(coalesce(sum(points), 0)) into v_locked
  from public.point_ledger
  where user_id = p_user_id and status = 'locked';

  select abs(coalesce(sum(points), 0)) into v_consumed
  from public.point_ledger
  where user_id = p_user_id and status = 'consumed';

  return jsonb_build_object(
    'pending', greatest(0, v_pending),
    'available', greatest(0, v_available),
    'locked', v_locked,
    'consumed', v_consumed
  );
end;
$$;

create or replace function public.my_points()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles;
  v_settings public.finance_settings;
  v_balance jsonb;
  v_qualified integer := 0;
  v_bonus_available numeric := 0;
  v_base numeric := 0;
  v_can boolean := false;
  v_last public.point_bonus_requests;
begin
  if v_uid is null then
    raise exception 'Sessão necessária.' using errcode = '42501';
  end if;
  select * into v_profile from public.profiles where id = v_uid;
  if v_profile.id is null then
    raise exception 'Perfil não encontrado.' using errcode = 'P0001';
  end if;
  select * into v_settings from public.finance_settings where id = 1;

  perform public._mature_points(v_uid);
  v_balance := public._point_balance(v_uid);
  v_qualified := public._qualified_affiliate_count(v_uid);
  v_bonus_available := public._affiliate_bonus_available(v_uid, v_profile.currency);
  v_base := public._affiliate_base_bonus_local(v_profile.currency);

  select * into v_last
  from public.point_bonus_requests
  where user_id = v_uid
  order by created_at desc
  limit 1;

  v_can := (v_balance ->> 'available')::int >= coalesce(v_settings.point_bonus_threshold, 10000)
    and v_qualified >= coalesce(v_settings.point_bonus_min_affiliates, 10)
    and v_profile.kyc_status = 'verified'
    and v_profile.terms_accepted_at is not null
    and v_profile.age_confirmed_at is not null
    and not exists (
      select 1 from public.user_withdrawals
      where user_id = v_uid and status in ('requested', 'under_review', 'approved')
    )
    and not exists (
      select 1 from public.point_bonus_requests
      where user_id = v_uid
        and status in ('requested', 'under_review', 'approved', 'paid')
        and requested_at > now() - make_interval(days => coalesce(v_settings.point_bonus_cooldown_days, 30))
    );

  return jsonb_build_object(
    'currency', v_profile.currency,
    'balance', v_balance,
    'threshold', coalesce(v_settings.point_bonus_threshold, 10000),
    'base_amount', v_base,
    'affiliate_bonus', v_bonus_available,
    'qualified_affiliates', v_qualified,
    'min_affiliates', coalesce(v_settings.point_bonus_min_affiliates, 10),
    'can_request', v_can,
    'kyc_status', v_profile.kyc_status,
    'cooldown_days', coalesce(v_settings.point_bonus_cooldown_days, 30),
    'last_request', case when v_last.id is null then null else to_jsonb(v_last) end
  );
end;
$$;

create or replace function public.my_point_ledger(p_limit integer default 50)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((
    select jsonb_agg(to_jsonb(x) order by x.created_at desc)
    from (
      select id, points, kind, status, source_type, source_id, available_at,
             expires_at, description, created_at
      from public.point_ledger
      where user_id = auth.uid()
      order by created_at desc
      limit greatest(1, least(coalesce(p_limit, 50), 200))
    ) x
  ), '[]'::jsonb);
$$;

-- Pedido de bónus: 10.000 pontos + 10 afiliados ativos + base + comissão.
create or replace function public.request_point_bonus(
  p_method text,
  p_details text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles;
  v_settings public.finance_settings;
  v_balance jsonb;
  v_qualified integer;
  v_base numeric;
  v_bonus numeric;
  v_total numeric;
  v_amount_usd numeric;
  v_request public.point_bonus_requests;
  v_earning public.user_earnings;
  v_withdrawal public.user_withdrawals;
begin
  if v_uid is null then
    raise exception 'Sessão necessária.' using errcode = '42501';
  end if;
  if length(trim(coalesce(p_method, ''))) < 3 or length(trim(p_method)) > 80 then
    raise exception 'Indique um método de pagamento válido.' using errcode = 'P0001';
  end if;
  if length(trim(coalesce(p_details, ''))) < 5 or length(trim(p_details)) > 240 then
    raise exception 'Indique dados de pagamento válidos.' using errcode = 'P0001';
  end if;

  select * into v_profile from public.profiles where id = v_uid for update;
  if v_profile.id is null then
    raise exception 'Perfil não encontrado.' using errcode = 'P0001';
  end if;
  select * into v_settings from public.finance_settings where id = 1;

  if not coalesce(v_settings.points_model_enabled, true) then
    raise exception 'O modelo de pontos está temporariamente desativado.' using errcode = 'P0001';
  end if;
  if v_profile.kyc_status <> 'verified' then
    raise exception 'A verificação de identidade tem de estar aprovada.' using errcode = 'P0001';
  end if;
  if v_profile.terms_accepted_at is null or v_profile.age_confirmed_at is null then
    raise exception 'Aceite os termos e confirme que tem 18 anos ou mais.' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.user_withdrawals
    where user_id = v_uid and status in ('requested', 'under_review', 'approved')
  ) then
    raise exception 'Já existe um levantamento em processamento.' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.point_bonus_requests
    where user_id = v_uid
      and status in ('requested', 'under_review', 'approved', 'paid')
      and requested_at > now() - make_interval(days => coalesce(v_settings.point_bonus_cooldown_days, 30))
  ) then
    raise exception 'O bónus base já foi pedido nos últimos % dias.',
      coalesce(v_settings.point_bonus_cooldown_days, 30) using errcode = 'P0001';
  end if;

  perform public._mature_points(v_uid);
  v_balance := public._point_balance(v_uid);
  if (v_balance ->> 'available')::int < coalesce(v_settings.point_bonus_threshold, 10000) then
    raise exception 'Não tem pontos disponíveis suficientes.' using errcode = 'P0001';
  end if;

  v_qualified := public._qualified_affiliate_count(v_uid);
  if v_qualified < coalesce(v_settings.point_bonus_min_affiliates, 10) then
    raise exception 'São necessários % afiliados qualificados ativos.', coalesce(v_settings.point_bonus_min_affiliates, 10)
      using errcode = 'P0001';
  end if;

  v_base := public._affiliate_base_bonus_local(v_profile.currency);
  v_bonus := public._affiliate_bonus_available(v_uid, v_profile.currency);
  v_total := round(v_base + v_bonus, 2);
  v_amount_usd := public._amount_to_usd(v_total, v_profile.currency);
  if v_amount_usd > coalesce(v_settings.withdrawal_limit_usd, 100) then
    raise exception 'O valor do bónus excede o limite por levantamento.' using errcode = 'P0001';
  end if;

  insert into public.point_bonus_requests
    (user_id, points_used, base_amount, affiliate_bonus, total_amount, currency,
     status, method, details)
  values
    (v_uid, coalesce(v_settings.point_bonus_threshold, 10000), v_base, v_bonus, v_total,
     v_profile.currency, 'requested', trim(p_method), trim(p_details))
  returning * into v_request;

  insert into public.user_earnings
    (user_id, amount, currency, status, source_type, source_id, description, approved_at)
  values
    (v_uid, v_total, v_profile.currency, 'approved', 'point_bonus', v_request.id,
     'Bónus base de afiliados e comissão elegível', now())
  returning * into v_earning;

  insert into public.user_withdrawals
    (user_id, amount, currency, amount_usd, fee_amount, status, payout_method,
     payout_details, due_at)
  values
    (v_uid, v_total, v_profile.currency, v_amount_usd, 0, 'requested',
     trim(p_method), trim(p_details),
     now() + make_interval(hours => coalesce(v_settings.withdrawal_sla_hours, 48)))
  returning * into v_withdrawal;

  update public.point_bonus_requests
  set withdrawal_id = v_withdrawal.id, earning_id = v_earning.id
  where id = v_request.id;

  insert into public.point_ledger
    (user_id, points, kind, status, source_type, source_id, idempotency_key,
     description, metadata)
  values
    (v_uid, -coalesce(v_settings.point_bonus_threshold, 10000), 'bonus_lock', 'locked',
     'point_bonus_request', v_request.id, 'bonus:' || v_request.id::text || ':lock',
     'Reserva de pontos para bónus base',
     jsonb_build_object('base_amount', v_base, 'affiliate_bonus', v_bonus, 'total', v_total))
  on conflict (idempotency_key) do nothing;

  update public.affiliate_commissions c
  set bonus_request_id = v_request.id
  where c.affiliate_id = v_uid
    and c.status = 'approved'
    and c.bonus_request_id is null
    and c.term_id in (
      select t.id from public.affiliate_referral_terms t
      where t.affiliate_id = v_uid and t.status = 'active' and t.ends_at > now()
    );

  perform public.write_audit(
    'points.bonus_requested', 'point_bonus_requests', v_request.id,
    'Bónus base de afiliados', null,
    jsonb_build_object(
      'points', coalesce(v_settings.point_bonus_threshold, 10000),
      'base', v_base, 'affiliate_bonus', v_bonus, 'total', v_total,
      'qualified_affiliates', v_qualified
    )
  );

  return jsonb_build_object(
    'id', v_request.id,
    'withdrawal_id', v_withdrawal.id,
    'points', coalesce(v_settings.point_bonus_threshold, 10000),
    'base_amount', v_base,
    'affiliate_bonus', v_bonus,
    'total_amount', v_total,
    'currency', v_profile.currency,
    'status', 'requested'
  );
end;
$$;

-- Sincroniza o estado do bónus com o levantamento existente.
create or replace function public._sync_point_bonus_withdrawal()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_bonus public.point_bonus_requests;
begin
  select * into v_bonus
  from public.point_bonus_requests
  where withdrawal_id = new.id
  for update;
  if v_bonus.id is null then
    return new;
  end if;

  if new.status in ('rejected', 'cancelled') and old.status not in ('rejected', 'cancelled') then
    update public.point_ledger
    set status = 'reversed'
    where user_id = v_bonus.user_id
      and idempotency_key = 'bonus:' || v_bonus.id::text || ':lock'
      and status = 'locked';
    update public.user_earnings
    set status = 'cancelled'
    where id = v_bonus.earning_id;
    update public.affiliate_commissions
    set bonus_request_id = null
    where bonus_request_id = v_bonus.id;
    update public.point_bonus_requests
    set status = case when new.status = 'cancelled' then 'cancelled' else 'rejected' end,
        decision_reason = new.decision_reason,
        reviewed_by = new.reviewed_by,
        reviewed_at = new.reviewed_at
    where id = v_bonus.id;
  elsif new.status = 'paid' and old.status <> 'paid' then
    update public.point_ledger
    set status = 'consumed'
    where user_id = v_bonus.user_id
      and idempotency_key = 'bonus:' || v_bonus.id::text || ':lock'
      and status = 'locked';
    update public.affiliate_commissions
    set bonus_paid_at = now()
    where bonus_request_id = v_bonus.id;
    update public.point_bonus_requests
    set status = 'paid', paid_at = now()
    where id = v_bonus.id;
  elsif new.status in ('under_review', 'approved') then
    update public.point_bonus_requests
    set status = new.status, reviewed_by = new.reviewed_by, reviewed_at = new.reviewed_at
    where id = v_bonus.id;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_sync_point_bonus_withdrawal on public.user_withdrawals;
create trigger trg_sync_point_bonus_withdrawal
after update of status on public.user_withdrawals
for each row execute function public._sync_point_bonus_withdrawal();

-- Pacotes de espectador: compra manual, revisão e estado ---------------------

create or replace function public.my_viewer_package()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_purchase public.viewer_package_purchases;
  v_package public.viewer_packages;
  v_used integer := 0;
  v_day date := (now() at time zone 'Africa/Luanda')::date;
begin
  if v_uid is null then
    raise exception 'Sessão necessária.' using errcode = '42501';
  end if;
  select * into v_purchase
  from public.viewer_package_purchases
  where user_id = v_uid and status = 'active'
    and starts_at <= now() and expires_at > now()
  order by expires_at desc
  limit 1;
  if v_purchase.id is null then
    return jsonb_build_object('active', false, 'purchase', null, 'package', null);
  end if;
  select * into v_package from public.viewer_packages where id = v_purchase.package_id;
  select count(*) into v_used
  from public.ad_distributions
  where user_id = v_uid
    and viewer_package_id = v_purchase.id
    and feed_type = 'paid'
    and event = 'start'
    and (created_at at time zone 'Africa/Luanda')::date = v_day;
  return jsonb_build_object(
    'active', true,
    'purchase', to_jsonb(v_purchase),
    'package', to_jsonb(v_package),
    'used_today', v_used,
    'remaining_today', greatest(0, v_purchase.daily_paid_views - v_used)
  );
end;
$$;

create or replace function public.purchase_viewer_package(
  p_package_id uuid,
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
  v_package public.viewer_packages;
  v_purchase public.viewer_package_purchases;
begin
  if v_uid is null then
    raise exception 'Sessão necessária.' using errcode = '42501';
  end if;
  select * into v_package from public.viewer_packages where id = p_package_id and is_active;
  if v_package.id is null then
    raise exception 'Pacote de espectador indisponível.' using errcode = 'P0001';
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
    select 1 from public.viewer_package_purchases
    where user_id = v_uid and status in ('requested', 'proof_submitted', 'active')
  ) then
    raise exception 'Já tem um pacote de espectador pendente ou ativo.' using errcode = 'P0001';
  end if;

  insert into public.viewer_package_purchases
    (user_id, package_id, package_code, package_name, amount, currency,
     status, reference, paid_on, proof_path, duration_days, daily_paid_views, reward_mode)
  values
    (v_uid, v_package.id, v_package.code, v_package.name, v_package.price_amount,
     v_package.currency, 'proof_submitted', trim(p_reference), p_paid_on,
     trim(p_proof_path), v_package.duration_days, v_package.daily_paid_views, v_package.reward_mode)
  returning * into v_purchase;

  perform public.write_audit(
    'viewer_package.purchase_submitted', 'viewer_package_purchases', v_purchase.id,
    trim(p_reference), null, to_jsonb(v_purchase)
  );
  return to_jsonb(v_purchase);
end;
$$;

create or replace function public.admin_review_viewer_package_purchase(
  p_id uuid,
  p_decision text,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_purchase public.viewer_package_purchases;
  v_before jsonb;
begin
  if not (public.is_staff(auth.uid()) or public.can_finance(auth.uid())) then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  if p_decision not in ('active', 'rejected') then
    raise exception 'Decisão inválida.' using errcode = 'P0001';
  end if;
  select * into v_purchase from public.viewer_package_purchases where id = p_id for update;
  if v_purchase.id is null then
    raise exception 'Compra não encontrada.' using errcode = 'P0001';
  end if;
  if v_purchase.status not in ('requested', 'proof_submitted') then
    raise exception 'Esta compra já foi decidida.' using errcode = 'P0001';
  end if;
  if p_decision = 'rejected' and length(trim(coalesce(p_reason, ''))) < 3 then
    raise exception 'Indique o motivo da rejeição.' using errcode = 'P0001';
  end if;
  v_before := to_jsonb(v_purchase);
  update public.viewer_package_purchases
  set status = p_decision,
      review_reason = case when p_decision = 'rejected' then trim(p_reason) else null end,
      starts_at = case when p_decision = 'active' then now() else starts_at end,
      expires_at = case when p_decision = 'active' then now() + make_interval(days => v_purchase.duration_days) else expires_at end,
      reviewed_by = auth.uid(),
      reviewed_at = now()
  where id = p_id
  returning * into v_purchase;
  perform public.write_audit(
    'viewer_package.purchase_' || p_decision, 'viewer_package_purchases', p_id,
    trim(coalesce(p_reason, '')), v_before, to_jsonb(v_purchase)
  );
  return to_jsonb(v_purchase);
end;
$$;

-- Fecho diário: calcula a partir de distribuições pagas; sem inventar valores.
create or replace function public._close_paid_feed_day(p_user_id uuid, p_day date)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_purchase public.viewer_package_purchases;
  v_views integer := 0;
  v_gross numeric := 0;
  v_statement public.paid_feed_daily_statements;
  v_currency text;
begin
  select * into v_purchase
  from public.viewer_package_purchases
  where user_id = p_user_id and status = 'active'
    and starts_at <= (p_day + 1)::timestamp at time zone 'Africa/Luanda'
    and expires_at > p_day::timestamp at time zone 'Africa/Luanda'
  order by expires_at desc
  limit 1;
  if v_purchase.id is null then
    return jsonb_build_object('created', false, 'reason', 'Sem pacote ativo no dia.');
  end if;
  v_currency := v_purchase.currency;

  select count(*), coalesce(sum(paid_reward_amount), 0)
  into v_views, v_gross
  from public.ad_distributions
  where user_id = p_user_id
    and feed_type = 'paid'
    and event = 'complete'
    and viewer_package_id = v_purchase.id
    and (created_at at time zone 'Africa/Luanda')::date = p_day;

  insert into public.paid_feed_daily_statements
    (user_id, day, viewer_package_id, paid_views, gross_amount, package_daily_cost,
     adjustments, net_amount, currency, status, closed_at)
  values
    (p_user_id, p_day, v_purchase.id, v_views, v_gross,
     round(v_purchase.amount / greatest(v_purchase.duration_days, 1), 2),
     0, v_gross, v_currency, 'closed', now())
  on conflict (user_id, day) do nothing
  returning * into v_statement;

  if v_statement.id is null then
    select * into v_statement from public.paid_feed_daily_statements
    where user_id = p_user_id and day = p_day;
  end if;

  if v_gross > 0 then
    insert into public.paid_feed_earnings
      (user_id, statement_id, amount, currency, status)
    values
      (p_user_id, v_statement.id, v_gross, v_currency, 'available')
    on conflict (statement_id) do nothing;
  end if;

  return to_jsonb(v_statement);
end;
$$;

create or replace function public.my_paid_feed_summary()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Sessão necessária.' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'viewer_package', public.my_viewer_package(),
    'statements', coalesce((
      select jsonb_agg(to_jsonb(s) order by s.day desc)
      from public.paid_feed_daily_statements s
      where s.user_id = v_uid
      order by s.day desc
      limit 30
    ), '[]'::jsonb),
    'earnings', coalesce((
      select jsonb_agg(to_jsonb(e) order by e.created_at desc)
      from public.paid_feed_earnings e
      where e.user_id = v_uid
      order by e.created_at desc
      limit 50
    ), '[]'::jsonb)
  );
end;
$$;

-- Resumo de afiliados com as taxas v2.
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
  v_rate numeric := 10;
  v_store_rate numeric := 5;
begin
  if v_uid is null then
    raise exception 'Sessão necessária.' using errcode = '42501';
  end if;
  v_profile := public._ensure_affiliate_profile(v_uid);

  select coalesce(affiliate_rate_default_pct, 10), coalesce(affiliate_rate_store_pct, 5)
  into v_rate, v_store_rate
  from public.finance_settings where id = 1;

  select count(*) into v_count
  from public.affiliate_referrals where affiliate_id = v_uid and status = 'active';

  select coalesce(sum(amount), 0), coalesce(sum(amount_usd), 0)
  into v_commissions, v_commission_usd
  from public.affiliate_commissions
  where affiliate_id = v_uid and status = 'approved';

  return jsonb_build_object(
    'code', v_profile.code,
    'invite_url', 'https://tiktocashpay.github.io/tiktok-cashpay/registar?ref=' || v_profile.code,
    'max_referrals', v_profile.max_referrals,
    'referral_count', v_count,
    'remaining', greatest(0, v_profile.max_referrals - v_count),
    'commission_pct', v_rate,
    'store_commission_pct', v_store_rate,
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

-- RLS e permissões ----------------------------------------------------------

alter table public.point_ledger enable row level security;
alter table public.point_bonus_requests enable row level security;
alter table public.viewer_packages enable row level security;
alter table public.viewer_package_purchases enable row level security;
alter table public.paid_feed_daily_statements enable row level security;
alter table public.paid_feed_earnings enable row level security;
alter table public.affiliate_referral_terms enable row level security;

drop policy if exists point_ledger_own on public.point_ledger;
create policy point_ledger_own on public.point_ledger
  for select to authenticated using (user_id = auth.uid() or public.is_staff(auth.uid()));

drop policy if exists point_bonus_own on public.point_bonus_requests;
create policy point_bonus_own on public.point_bonus_requests
  for select to authenticated using (user_id = auth.uid() or public.is_staff(auth.uid()));

drop policy if exists viewer_packages_public on public.viewer_packages;
create policy viewer_packages_public on public.viewer_packages
  for select to anon, authenticated using (is_active or public.is_staff(auth.uid()));

drop policy if exists viewer_packages_staff on public.viewer_packages;
create policy viewer_packages_staff on public.viewer_packages
  for all to authenticated using (public.is_staff(auth.uid()) or public.can_finance(auth.uid()))
  with check (public.is_staff(auth.uid()) or public.can_finance(auth.uid()));

drop policy if exists viewer_package_purchases_own on public.viewer_package_purchases;
create policy viewer_package_purchases_own on public.viewer_package_purchases
  for select to authenticated using (user_id = auth.uid() or public.is_staff(auth.uid()));

drop policy if exists paid_feed_statements_own on public.paid_feed_daily_statements;
create policy paid_feed_statements_own on public.paid_feed_daily_statements
  for select to authenticated using (user_id = auth.uid() or public.is_staff(auth.uid()));

drop policy if exists paid_feed_earnings_own on public.paid_feed_earnings;
create policy paid_feed_earnings_own on public.paid_feed_earnings
  for select to authenticated using (user_id = auth.uid() or public.is_staff(auth.uid()));

drop policy if exists affiliate_terms_own on public.affiliate_referral_terms;
create policy affiliate_terms_own on public.affiliate_referral_terms
  for select to authenticated using (affiliate_id = auth.uid() or public.is_staff(auth.uid()));

revoke all on public.point_ledger, public.point_bonus_requests,
  public.viewer_packages, public.viewer_package_purchases,
  public.paid_feed_daily_statements, public.paid_feed_earnings,
  public.affiliate_referral_terms from anon, authenticated;

grant select on public.point_ledger, public.point_bonus_requests,
  public.viewer_packages, public.viewer_package_purchases,
  public.paid_feed_daily_statements, public.paid_feed_earnings,
  public.affiliate_referral_terms to authenticated;
grant select on public.viewer_packages to anon;

revoke all on function public._affiliate_has_store(uuid) from public, anon, authenticated;
revoke all on function public._qualified_affiliate_count(uuid) from public, anon, authenticated;
revoke all on function public._affiliate_bonus_available(uuid, text) from public, anon, authenticated;
revoke all on function public._affiliate_base_bonus_local(text) from public, anon, authenticated;
revoke all on function public._award_points_for_distribution() from public, anon, authenticated;
revoke all on function public._block_legacy_distribution_earning() from public, anon, authenticated;
revoke all on function public._mature_points(uuid) from public, anon, authenticated;
revoke all on function public._point_balance(uuid) from public, anon, authenticated;
revoke all on function public._sync_point_bonus_withdrawal() from public, anon, authenticated;
revoke all on function public._inherit_paid_feed_distribution() from public, anon, authenticated;
revoke all on function public._ensure_affiliate_referral_term() from public, anon, authenticated;
revoke all on function public._close_paid_feed_day(uuid, date) from public, anon, authenticated;

revoke all on function public.my_points() from public, anon;
revoke all on function public.my_point_ledger(integer) from public, anon;
revoke all on function public.request_point_bonus(text, text) from public, anon;
revoke all on function public.my_viewer_package() from public, anon;
revoke all on function public.purchase_viewer_package(uuid, text, date, text) from public, anon;
revoke all on function public.my_paid_feed_summary() from public, anon;
revoke all on function public.admin_review_viewer_package_purchase(uuid, text, text) from public, anon;
revoke all on function public.my_affiliate() from public, anon;

grant execute on function public.my_points() to authenticated;
grant execute on function public.my_point_ledger(integer) to authenticated;
grant execute on function public.request_point_bonus(text, text) to authenticated;
grant execute on function public.my_viewer_package() to authenticated;
grant execute on function public.purchase_viewer_package(uuid, text, date, text) to authenticated;
grant execute on function public.my_paid_feed_summary() to authenticated;
grant execute on function public.admin_review_viewer_package_purchase(uuid, text, text) to authenticated;
grant execute on function public.my_affiliate() to authenticated;

notify pgrst, 'reload schema';
