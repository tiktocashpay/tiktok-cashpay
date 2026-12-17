-- TikTok CashPay — 070 — Comunidade obrigatória e cupões de loja gratuita
-- A comunidade fica numa tabela própria para não ser exposta pela política
-- pública de leitura da tabela stores. A criação de loja passa pela v3.
-- O cupão isenta apenas o plano de criação; não isenta anúncios, pacotes,
-- participação, taxas ou qualquer outro serviço.

alter table public.platform_settings
  add column if not exists community_required boolean not null default true,
  add column if not exists community_min_members integer not null default 100
    check (community_min_members >= 0);

alter table public.store_join_payments
  drop constraint if exists store_join_payments_amount_usd_check;
alter table public.store_join_payments
  add constraint store_join_payments_amount_usd_check check (amount_usd >= 0);

-- Comunidade da loja --------------------------------------------------------

create table if not exists public.store_communities (
  store_id uuid primary key references public.stores (id) on delete cascade,
  community_type text not null check (community_type in ('whatsapp', 'telegram')),
  community_url text not null,
  community_name text not null,
  members_declared integer not null check (members_declared >= 0),
  members_confirmed integer check (members_confirmed is null or members_confirmed >= 0),
  status text not null default 'pending'
    check (status in ('pending', 'under_review', 'approved', 'rejected', 'unavailable')),
  authorized boolean not null default false,
  min_members_at_creation integer not null default 0 check (min_members_at_creation >= 0),
  submitted_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references public.profiles (id) on delete set null,
  review_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists store_communities_status_idx
  on public.store_communities (status, submitted_at);

drop trigger if exists set_updated_at on public.store_communities;
create trigger set_updated_at
  before update on public.store_communities
  for each row execute function public.set_updated_at();

alter table public.store_communities enable row level security;

drop policy if exists store_communities_select_own on public.store_communities;
create policy store_communities_select_own on public.store_communities
  for select to authenticated
  using (public.is_store_member(store_id, auth.uid()));

drop policy if exists store_communities_select_staff on public.store_communities;
create policy store_communities_select_staff on public.store_communities
  for select to authenticated
  using (public.is_staff(auth.uid()));

revoke all on public.store_communities from anon, authenticated;
grant select on public.store_communities to authenticated;

-- Cupões --------------------------------------------------------------------

create table if not exists public.store_coupons (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  description text not null default '',
  max_uses integer not null check (max_uses > 0),
  used_count integer not null default 0
    check (used_count >= 0 and used_count <= max_uses),
  starts_at timestamptz,
  ends_at timestamptz,
  is_active boolean not null default true,
  applies_to text not null default 'store_creation'
    check (applies_to = 'store_creation'),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (starts_at is null or ends_at is null or ends_at >= starts_at)
);

create index if not exists store_coupons_active_idx
  on public.store_coupons (is_active, starts_at, ends_at);

drop trigger if exists set_updated_at on public.store_coupons;
create trigger set_updated_at
  before update on public.store_coupons
  for each row execute function public.set_updated_at();

alter table public.store_join_payments
  add column if not exists coupon_id uuid references public.store_coupons (id) on delete set null,
  add column if not exists waived_amount_usd numeric(14, 2)
    check (waived_amount_usd is null or waived_amount_usd >= 0);

create table if not exists public.store_coupon_redemptions (
  id uuid primary key default gen_random_uuid(),
  coupon_id uuid not null references public.store_coupons (id) on delete restrict,
  user_id uuid not null references public.profiles (id) on delete cascade,
  store_id uuid not null unique references public.stores (id) on delete cascade,
  redeemed_at timestamptz not null default now(),
  unique (coupon_id, user_id)
);

create index if not exists store_coupon_redemptions_user_idx
  on public.store_coupon_redemptions (user_id, redeemed_at desc);

alter table public.store_coupons enable row level security;
alter table public.store_coupon_redemptions enable row level security;

drop policy if exists store_coupons_select_finance on public.store_coupons;
create policy store_coupons_select_finance on public.store_coupons
  for select to authenticated
  using (public.can_finance(auth.uid()));

drop policy if exists store_coupon_redemptions_select_own on public.store_coupon_redemptions;
create policy store_coupon_redemptions_select_own on public.store_coupon_redemptions
  for select to authenticated
  using (user_id = auth.uid());

drop policy if exists store_coupon_redemptions_select_finance on public.store_coupon_redemptions;
create policy store_coupon_redemptions_select_finance on public.store_coupon_redemptions
  for select to authenticated
  using (public.can_finance(auth.uid()));

revoke all on public.store_coupons from anon, authenticated;
revoke all on public.store_coupon_redemptions from anon, authenticated;
grant select on public.store_coupons to authenticated;
grant select on public.store_coupon_redemptions to authenticated;

-- Validação de links --------------------------------------------------------

create or replace function public._validate_community_url(p_type text, p_url text)
returns text
language plpgsql
immutable
as $$
declare
  v_type text := lower(trim(coalesce(p_type, '')));
  v_url text := trim(coalesce(p_url, ''));
  v_lower text := lower(trim(coalesce(p_url, '')));
begin
  if v_url = '' or length(v_url) > 500 then
    raise exception 'Indique um link de comunidade válido.' using errcode = 'P0001';
  end if;
  if v_lower ~ '\s' or v_lower !~ '^https://' then
    raise exception 'O link da comunidade tem de usar https://.' using errcode = 'P0001';
  end if;

  if v_type = 'whatsapp' then
    if v_lower ~ '^https://chat\.whatsapp\.com/[a-z0-9_-]{10,}$'
       or v_lower ~ '^https://(www\.)?whatsapp\.com/channel/[a-z0-9_-]{10,}$' then
      return v_url;
    end if;
  elsif v_type = 'telegram' then
    if v_lower ~ '^https://(t\.me|telegram\.me)/[a-z0-9_+/-]{3,}$' then
      return v_url;
    end if;
  end if;

  raise exception 'Link inválido. Use um convite do WhatsApp ou do Telegram.' using errcode = 'P0001';
end;
$$;

revoke all on function public._validate_community_url(text, text) from public;

-- Resolução de cupão --------------------------------------------------------

create or replace function public._resolve_store_coupon(p_code text, p_user uuid)
returns public.store_coupons
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text := upper(trim(coalesce(p_code, '')));
  v_coupon public.store_coupons;
begin
  if v_code = '' then
    return null;
  end if;
  if v_code !~ '^[A-Z0-9-]{4,32}$' then
    raise exception 'Cupão inválido ou indisponível.' using errcode = 'P0001';
  end if;

  select * into v_coupon
  from public.store_coupons
  where code = v_code
  for update;

  if v_coupon.id is null
     or not v_coupon.is_active
     or (v_coupon.starts_at is not null and v_coupon.starts_at > now())
     or (v_coupon.ends_at is not null and v_coupon.ends_at < now())
     or v_coupon.used_count >= v_coupon.max_uses then
    raise exception 'Cupão inválido ou indisponível.' using errcode = 'P0001';
  end if;

  if exists (
    select 1 from public.store_coupon_redemptions r
    where r.coupon_id = v_coupon.id and r.user_id = p_user
  ) then
    raise exception 'Já utilizou este cupão.' using errcode = 'P0001';
  end if;

  return v_coupon;
end;
$$;

revoke all on function public._resolve_store_coupon(text, uuid) from public;

-- Ativação condicionada -----------------------------------------------------

create or replace function public._maybe_activate_store(p_store_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_store public.stores;
  v_community public.store_communities;
  v_payment public.store_join_payments;
  v_plan public.subscription_plans;
  v_required boolean;
  v_months integer;
  v_start date;
  v_end date;
begin
  select * into v_store from public.stores where id = p_store_id for update;
  if v_store.id is null or v_store.status not in ('payment_pending', 'under_review') then
    return;
  end if;

  select coalesce(community_required, true) into v_required
  from public.platform_settings where id = 1;

  select * into v_community from public.store_communities where store_id = p_store_id;
  if v_community.store_id is not null and v_community.status <> 'approved' then
    return;
  end if;
  if v_required and v_community.store_id is null then
    return;
  end if;

  select * into v_payment
  from public.store_join_payments
  where store_id = p_store_id and status = 'confirmed'
  order by created_at desc
  limit 1;

  if v_payment.id is null then
    return;
  end if;

  select * into v_plan
  from public.subscription_plans
  where code = coalesce(v_payment.plan_code, v_store.plan_code, 'loja_semestral');

  v_months := coalesce(v_payment.period_months, v_plan.period_months, 6);
  v_start := coalesce(v_payment.period_start, (now() at time zone 'Africa/Luanda')::date);
  v_end := coalesce(v_payment.period_end, (v_start + (v_months || ' months')::interval)::date);

  update public.stores
  set status = 'active',
      subscription_started_at = coalesce(subscription_started_at, now()),
      subscription_expires_at = (v_end::timestamp + time '23:59:59') at time zone 'Africa/Luanda',
      plan_code = coalesce(v_plan.code, plan_code),
      ad_limit = coalesce(v_plan.ad_limit, ad_limit),
      daily_start_cap = coalesce(v_plan.daily_start_cap, daily_start_cap),
      retention_pct = coalesce(v_plan.retention_pct, retention_pct)
  where id = p_store_id;

  if not exists (
    select 1 from public.store_subscriptions
    where store_id = p_store_id and payment_id = v_payment.id
  ) then
    insert into public.store_subscriptions
      (store_id, plan_code, period_start, period_end, status, payment_id)
    values
      (p_store_id, coalesce(v_plan.code, v_payment.plan_code, 'loja_semestral'),
       v_start, v_end, 'active', v_payment.id);
  end if;

  perform public.write_audit(
    'store.activated', 'stores', p_store_id, 'Comunidade e pagamento confirmados',
    jsonb_build_object('status', v_store.status),
    jsonb_build_object('status', 'active', 'plan_code', coalesce(v_plan.code, v_store.plan_code),
      'payment_id', v_payment.id)
  );
end;
$$;

revoke all on function public._maybe_activate_store(uuid) from public;

-- Revisão da comunidade -----------------------------------------------------

create or replace function public.admin_review_community(
  p_store_id uuid,
  p_decision text,
  p_confirmed_members integer,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_community public.store_communities;
  v_before jsonb;
  v_min integer;
begin
  if not public.is_staff(auth.uid()) then
    raise exception 'Sem permissão para rever comunidades.' using errcode = '42501';
  end if;
  if p_decision not in ('approved', 'rejected', 'under_review') then
    raise exception 'Decisão inválida.' using errcode = 'P0001';
  end if;
  if p_decision <> 'approved' and length(trim(coalesce(p_reason, ''))) < 3 then
    raise exception 'Indique o motivo da decisão.' using errcode = 'P0001';
  end if;

  select * into v_community from public.store_communities where store_id = p_store_id for update;
  if v_community.store_id is null then
    raise exception 'Comunidade não encontrada.' using errcode = 'P0001';
  end if;

  select community_min_members into v_min from public.platform_settings where id = 1;
  if p_decision = 'approved'
     and p_confirmed_members is not null
     and p_confirmed_members < coalesce(v_min, 0) then
    raise exception 'O número confirmado de membros está abaixo do mínimo (%).', v_min using errcode = 'P0001';
  end if;

  v_before := to_jsonb(v_community);

  update public.store_communities
  set status = p_decision,
      members_confirmed = coalesce(p_confirmed_members, members_confirmed),
      reviewed_by = auth.uid(),
      reviewed_at = now(),
      review_reason = nullif(trim(coalesce(p_reason, '')), '')
  where store_id = p_store_id;

  if p_decision = 'approved' then
    perform public._maybe_activate_store(p_store_id);
  elsif p_decision = 'under_review' then
    update public.stores
    set status = case when status in ('payment_pending', 'under_review') then 'under_review' else status end
    where id = p_store_id;
  end if;

  perform public.write_audit(
    'store.community_' || p_decision, 'store_communities', p_store_id,
    trim(coalesce(p_reason, '')), v_before,
    jsonb_build_object('status', p_decision, 'members_confirmed', p_confirmed_members)
  );
end;
$$;

grant execute on function public.admin_review_community(uuid, text, integer, text) to authenticated;

create or replace function public.my_store_community(p_store_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not (public.is_store_member(p_store_id, auth.uid()) or public.is_staff(auth.uid())) then
    raise exception 'Sem permissão para esta loja.' using errcode = '42501';
  end if;
  return (
    select to_jsonb(c)
    from public.store_communities c
    where c.store_id = p_store_id
  );
end;
$$;

grant execute on function public.my_store_community(uuid) to authenticated;

create or replace function public.admin_store_communities()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_staff(auth.uid()) then
    raise exception 'Sem permissão para consultar comunidades.' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'store_id', s.id,
      'store_name', s.name,
      'store_slug', s.slug,
      'store_status', s.status,
      'owner_id', s.owner_id,
      'owner_name', p.full_name,
      'owner_email', p.email,
      'community_type', c.community_type,
      'community_url', c.community_url,
      'community_name', c.community_name,
      'members_declared', c.members_declared,
      'members_confirmed', c.members_confirmed,
      'status', c.status,
      'authorized', c.authorized,
      'min_members_at_creation', c.min_members_at_creation,
      'submitted_at', c.submitted_at,
      'reviewed_at', c.reviewed_at,
      'reviewed_by', c.reviewed_by,
      'review_reason', c.review_reason
    ) order by c.submitted_at desc)
    from public.store_communities c
    join public.stores s on s.id = c.store_id
    join public.profiles p on p.id = s.owner_id
  ), '[]'::jsonb);
end;
$$;

grant execute on function public.admin_store_communities() to authenticated;

-- Cupões: administração -----------------------------------------------------

create or replace function public.admin_store_coupons()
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
      'id', c.id,
      'code', c.code,
      'description', c.description,
      'max_uses', c.max_uses,
      'used_count', c.used_count,
      'remaining', greatest(0, c.max_uses - c.used_count),
      'starts_at', c.starts_at,
      'ends_at', c.ends_at,
      'is_active', c.is_active,
      'applies_to', c.applies_to,
      'created_at', c.created_at,
      'updated_at', c.updated_at
    ) order by c.created_at desc)
    from public.store_coupons c
  ), '[]'::jsonb);
end;
$$;

grant execute on function public.admin_store_coupons() to authenticated;

create or replace function public.admin_save_store_coupon(
  p_id uuid,
  p_code text,
  p_description text,
  p_max_uses integer,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_is_active boolean
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text := upper(trim(coalesce(p_code, '')));
  v_row public.store_coupons;
  v_before jsonb;
begin
  if not public.can_finance(auth.uid()) then
    raise exception 'Sem permissão financeira.' using errcode = '42501';
  end if;
  if v_code !~ '^[A-Z0-9-]{4,32}$' then
    raise exception 'Código inválido. Use 4 a 32 letras, números ou hífen.' using errcode = 'P0001';
  end if;
  if p_max_uses is null or p_max_uses < 1 then
    raise exception 'Indique um número máximo de utilizações positivo.' using errcode = 'P0001';
  end if;
  if p_starts_at is not null and p_ends_at is not null and p_ends_at < p_starts_at then
    raise exception 'A data final não pode ser anterior à inicial.' using errcode = 'P0001';
  end if;

  if p_id is null then
    insert into public.store_coupons
      (code, description, max_uses, starts_at, ends_at, is_active, created_by)
    values
      (v_code, trim(coalesce(p_description, '')), p_max_uses, p_starts_at, p_ends_at,
       coalesce(p_is_active, true), auth.uid())
    returning * into v_row;

    perform public.write_audit(
      'store_coupon.created', 'store_coupons', v_row.id, 'Cupão criado',
      null, to_jsonb(v_row)
    );
    return to_jsonb(v_row);
  end if;

  select * into v_row from public.store_coupons where id = p_id for update;
  if v_row.id is null then
    raise exception 'Cupão não encontrado.' using errcode = 'P0001';
  end if;
  if v_row.used_count > 0 and (
    v_row.code <> v_code
    or v_row.max_uses <> p_max_uses
    or v_row.starts_at is distinct from p_starts_at
    or v_row.ends_at is distinct from p_ends_at
  ) then
    raise exception 'Este cupão já foi utilizado. Só pode alterar a descrição e o estado.' using errcode = 'P0001';
  end if;

  v_before := to_jsonb(v_row);
  update public.store_coupons
  set code = v_code,
      description = trim(coalesce(p_description, '')),
      max_uses = p_max_uses,
      starts_at = p_starts_at,
      ends_at = p_ends_at,
      is_active = coalesce(p_is_active, true)
  where id = p_id
  returning * into v_row;

  perform public.write_audit(
    'store_coupon.updated', 'store_coupons', v_row.id, 'Cupão atualizado',
    v_before, to_jsonb(v_row)
  );
  return to_jsonb(v_row);
end;
$$;

grant execute on function public.admin_save_store_coupon(uuid, text, text, integer, timestamptz, timestamptz, boolean) to authenticated;

create or replace function public.admin_store_coupon_redemptions(p_coupon_id uuid)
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
      'id', r.id,
      'coupon_id', r.coupon_id,
      'user_id', r.user_id,
      'user_name', p.full_name,
      'user_email', p.email,
      'store_id', r.store_id,
      'store_name', s.name,
      'store_slug', s.slug,
      'redeemed_at', r.redeemed_at
    ) order by r.redeemed_at desc)
    from public.store_coupon_redemptions r
    join public.profiles p on p.id = r.user_id
    join public.stores s on s.id = r.store_id
    where r.coupon_id = p_coupon_id
  ), '[]'::jsonb);
end;
$$;

grant execute on function public.admin_store_coupon_redemptions(uuid) to authenticated;

create or replace function public.validate_store_coupon(p_code text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_code text := upper(trim(coalesce(p_code, '')));
  v_coupon public.store_coupons;
begin
  if auth.uid() is null then
    raise exception 'Sessão necessária.' using errcode = '42501';
  end if;
  if v_code = '' or v_code !~ '^[A-Z0-9-]{4,32}$' then
    return jsonb_build_object('valid', false, 'reason', 'Cupão inválido ou indisponível.');
  end if;

  select * into v_coupon
  from public.store_coupons
  where code = v_code;

  if v_coupon.id is null
     or not v_coupon.is_active
     or (v_coupon.starts_at is not null and v_coupon.starts_at > now())
     or (v_coupon.ends_at is not null and v_coupon.ends_at < now())
     or v_coupon.used_count >= v_coupon.max_uses then
    return jsonb_build_object('valid', false, 'reason', 'Cupão inválido ou indisponível.');
  end if;
  if exists (
    select 1 from public.store_coupon_redemptions r
    where r.coupon_id = v_coupon.id and r.user_id = auth.uid()
  ) then
    return jsonb_build_object('valid', false, 'reason', 'Já utilizou este cupão.');
  end if;

  return jsonb_build_object(
    'valid', true,
    'code', v_coupon.code,
    'description', v_coupon.description,
    'remaining', greatest(0, v_coupon.max_uses - v_coupon.used_count)
  );
end;
$$;

grant execute on function public.validate_store_coupon(text) to authenticated;

-- Criação de loja v3 --------------------------------------------------------

create or replace function public.create_store_request_v3(
  p_name text,
  p_description text,
  p_country text,
  p_plan_code text,
  p_community_type text,
  p_community_url text,
  p_community_name text,
  p_community_members integer,
  p_community_authorized boolean,
  p_coupon_code text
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
  v_plan public.subscription_plans;
  v_profile public.profiles;
  v_coupon public.store_coupons;
  v_bank_id uuid;
  v_bank_count integer;
  v_bank_index integer;
  v_local_currency text;
  v_exchange_rate numeric;
  v_amount_local numeric;
  v_required boolean;
  v_min_members integer;
  v_community_url text;
  v_store_status public.store_status;
  v_payment_status public.join_status;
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
  where code = coalesce(nullif(trim(p_plan_code), ''), 'loja_semestral')
    and is_active;
  if v_plan.code is null then
    raise exception 'O plano de assinatura escolhido não está disponível.' using errcode = 'P0001';
  end if;

  select coalesce(community_required, true), community_min_members
  into v_required, v_min_members
  from public.platform_settings where id = 1;

  if v_required then
    if lower(trim(coalesce(p_community_type, ''))) not in ('whatsapp', 'telegram') then
      raise exception 'Escolha o tipo de comunidade (WhatsApp ou Telegram).' using errcode = 'P0001';
    end if;
    if length(trim(coalesce(p_community_name, ''))) < 2 then
      raise exception 'Indique o nome da comunidade.' using errcode = 'P0001';
    end if;
    if p_community_members is null or p_community_members < coalesce(v_min_members, 0) then
      raise exception 'A comunidade tem de ter pelo menos % membros.', coalesce(v_min_members, 0) using errcode = 'P0001';
    end if;
    if not coalesce(p_community_authorized, false) then
      raise exception 'Confirme que tem autorização para divulgar a comunidade.' using errcode = 'P0001';
    end if;
    v_community_url := public._validate_community_url(p_community_type, p_community_url);
  elsif coalesce(trim(p_community_url), '') <> '' then
    if lower(trim(coalesce(p_community_type, ''))) not in ('whatsapp', 'telegram') then
      raise exception 'Escolha o tipo de comunidade (WhatsApp ou Telegram).' using errcode = 'P0001';
    end if;
    if length(trim(coalesce(p_community_name, ''))) < 2 then
      raise exception 'Indique o nome da comunidade.' using errcode = 'P0001';
    end if;
    if p_community_members is null or p_community_members < coalesce(v_min_members, 0) then
      raise exception 'A comunidade tem de ter pelo menos % membros.', coalesce(v_min_members, 0) using errcode = 'P0001';
    end if;
    if not coalesce(p_community_authorized, false) then
      raise exception 'Confirme que tem autorização para divulgar a comunidade.' using errcode = 'P0001';
    end if;
    v_community_url := public._validate_community_url(p_community_type, p_community_url);
  end if;

  v_coupon := public._resolve_store_coupon(p_coupon_code, v_user);

  if v_coupon.id is null then
    select * into v_profile from public.profiles where id = v_user;
    v_local_currency := upper(coalesce(
      nullif(trim(v_profile.currency), ''),
      public.currency_for_country(v_profile.country),
      'USD'
    ));
    select r.units_per_usd into v_exchange_rate
    from public.currency_rates r
    where r.currency = v_local_currency;
    if v_exchange_rate is null or v_exchange_rate <= 0 then
      v_local_currency := 'USD';
      v_exchange_rate := 1;
    end if;
    v_amount_local := round(v_plan.price_usd * v_exchange_rate, 2);

    select count(*) into v_bank_count
    from public.platform_bank_accounts
    where status = 'active' and country = p_country and currency = v_local_currency;
    if v_bank_count = 0 then
      raise exception 'Ainda não há conta bancária ativa para % em %. A equipa tem de configurar os dados antes da assinatura.',
        p_country, v_local_currency using errcode = 'P0001';
    end if;

    v_bank_index := ((current_date - date '2026-01-01') % v_bank_count);
    select b.id into v_bank_id
    from (
      select id, row_number() over (order by is_preferred desc, created_at, id) - 1 as idx
      from public.platform_bank_accounts
      where status = 'active' and country = p_country and currency = v_local_currency
    ) b
    where b.idx = v_bank_index
    limit 1;
  end if;

  v_slug := trim(both '-' from regexp_replace(
    lower(translate(trim(p_name), 'áàâãäéèêëíìîïóòôõöúùûüçÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇ', 'aaaaaeeeeiiiiooooouuuucAAAAAEEEEIIIIOOOOOUUUUC')),
    '[^a-z0-9]+', '-', 'g'));

  if exists (select 1 from public.stores where slug = v_slug) then
    raise exception 'Já existe uma loja com este nome. Escolha outro.' using errcode = '23505';
  end if;
  if exists (select 1 from public.stores where owner_id = v_user and status <> 'closed') then
    raise exception 'Já tem uma loja em processo.' using errcode = 'P0001';
  end if;

  v_store_status := case when v_coupon.id is null then 'payment_pending'::public.store_status else 'under_review'::public.store_status end;

  insert into public.stores
    (owner_id, name, slug, description, country, status, ad_limit, plan_code,
     daily_start_cap, retention_pct)
  values
    (v_user, trim(p_name), v_slug, trim(p_description), p_country, v_store_status,
     v_plan.ad_limit, v_plan.code, v_plan.daily_start_cap, v_plan.retention_pct)
  returning * into v_store;

  if v_required or coalesce(trim(p_community_url), '') <> '' then
    insert into public.store_communities
      (store_id, community_type, community_url, community_name, members_declared,
       members_confirmed, status, authorized, min_members_at_creation)
    values
      (v_store.id, lower(trim(p_community_type)), v_community_url, trim(p_community_name),
       coalesce(p_community_members, 0), null,
       case when v_required then 'pending' else 'pending' end,
       coalesce(p_community_authorized, false), coalesce(v_min_members, 0));
  end if;

  if v_coupon.id is null then
    v_payment_status := 'initiated'::public.join_status;
    insert into public.store_join_payments
      (store_id, requested_by, amount_usd, currency, amount_local, local_currency,
       exchange_rate, status, bank_account_id, plan_code, period_months)
    values
      (v_store.id, v_user, v_plan.price_usd, 'USD', v_amount_local, v_local_currency,
       v_exchange_rate, v_payment_status, v_bank_id, v_plan.code, v_plan.period_months);
  else
    v_payment_status := 'confirmed'::public.join_status;
    insert into public.store_join_payments
      (store_id, requested_by, amount_usd, currency, status, payment_method,
       coupon_id, waived_amount_usd, plan_code, period_months, reference, paid_on)
    values
      (v_store.id, v_user, 0, 'USD', v_payment_status, 'coupon',
       v_coupon.id, v_plan.price_usd, v_plan.code, v_plan.period_months,
       'CUPÃO ' || v_coupon.code, current_date);

    update public.store_coupons
    set used_count = used_count + 1
    where id = v_coupon.id;

    insert into public.store_coupon_redemptions (coupon_id, user_id, store_id)
    values (v_coupon.id, v_user, v_store.id);

    if not v_required then
      perform public._maybe_activate_store(v_store.id);
    end if;
  end if;

  perform public.write_audit(
    'store.requested', 'stores', v_store.id, null, null,
    jsonb_build_object(
      'status', v_store.status, 'name', v_store.name, 'plan_code', v_plan.code,
      'community_required', v_required, 'community_status',
      case when v_required or coalesce(trim(p_community_url), '') <> '' then 'pending' else null end,
      'coupon_code', v_coupon.code
    )
  );

  return public._store_json(v_store.id);
end;
$$;

grant execute on function public.create_store_request_v3(text, text, text, text, text, text, text, integer, boolean, text) to authenticated;

-- Compatibilidade: a v2 só continua disponível quando a comunidade não é obrigatória.
create or replace function public.create_store_request_v2(
  p_name text,
  p_description text,
  p_country text,
  p_plan_code text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_required boolean;
begin
  select coalesce(community_required, true) into v_required
  from public.platform_settings where id = 1;
  if v_required then
    raise exception 'Atualize a aplicação para criar loja com a comunidade obrigatória.' using errcode = 'P0001';
  end if;
  return public.create_store_request_v3(
    p_name, p_description, p_country, p_plan_code,
    null, null, null, 0, false, null
  );
end;
$$;

grant execute on function public.create_store_request_v2(text, text, text, text) to authenticated;

-- Receita de assinatura não pode reconhecer cupões.
create or replace function public.post_subscription_revenue()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'confirmed'
     and (tg_op = 'INSERT' or old.status is distinct from 'confirmed')
     and coalesce(new.amount_usd, 0) > 0
     and coalesce(new.payment_method, 'transfer') <> 'coupon' then
    perform public._post_financial_transaction(
      'subscription_confirmed',
      'store_join_payments',
      new.id,
      'Assinatura semestral confirmada',
      'USD',
      'join_payment:' || new.id::text || ':revenue',
      'platform_profit',
      'platform_revenue',
      new.amount_usd
    );
  end if;
  return new;
end;
$$;

revoke all on function public.post_subscription_revenue() from public;

-- Revisão do pagamento: ativa só quando a comunidade também está aprovada.
create or replace function public.admin_review_join(p_payment_id uuid, p_decision text, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_payment public.store_join_payments;
  v_store public.stores;
  v_plan public.subscription_plans;
  v_before jsonb;
  v_months integer;
  v_start date;
  v_end date;
  v_community_status text;
  v_store_status public.store_status;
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
  select * into v_plan
  from public.subscription_plans
  where code = coalesce(v_payment.plan_code, v_store.plan_code, 'loja_semestral');

  v_before := jsonb_build_object('payment', v_payment.status, 'store', v_store.status);

  v_months := coalesce(v_payment.period_months, v_plan.period_months, 6);
  v_start := (now() at time zone 'Africa/Luanda')::date;
  v_end := (v_start + (v_months || ' months')::interval)::date;

  update public.store_join_payments
  set status = p_decision::public.join_status,
      review_reason = trim(p_reason),
      reviewed_by = auth.uid(),
      reviewed_at = now(),
      period_start = case when p_decision = 'confirmed' then v_start else period_start end,
      period_end = case when p_decision = 'confirmed' then v_end else period_end end
  where id = p_payment_id;

  if p_decision = 'confirmed' then
    select status into v_community_status
    from public.store_communities where store_id = v_payment.store_id;

    perform public._maybe_activate_store(v_payment.store_id);
    select status into v_store_status from public.stores where id = v_payment.store_id;
    if v_store_status not in ('active', 'suspended') then
      update public.stores
      set status = 'under_review'
      where id = v_payment.store_id and status in ('payment_pending', 'under_review');
    end if;
  else
    update public.stores set status = 'rejected' where id = v_payment.store_id;
    select status into v_store_status from public.stores where id = v_payment.store_id;
  end if;

  perform public.write_audit(
    'join_payment.' || p_decision, 'store_join_payments', p_payment_id, trim(p_reason), v_before,
    jsonb_build_object(
      'payment', p_decision,
      'store_status', v_store_status,
      'community_status', v_community_status,
      'plan_code', v_plan.code
    )
  );
end;
$$;

grant execute on function public.admin_review_join(uuid, text, text) to authenticated;

-- Vistas --------------------------------------------------------------------

create or replace view public.v_my_stores
with (security_invoker = true) as
select
  s.id, s.owner_id, p.full_name as owner_name, s.name, s.slug, s.description, s.country,
  s.status, s.ad_limit, s.created_at,
  (select count(*) from public.ads a where a.store_id = s.id and a.status = 'active') as active_ads,
  s.plan_code, s.subscription_started_at, s.subscription_expires_at,
  c.status as community_status, c.community_type, c.community_url, c.community_name,
  c.members_declared, c.members_confirmed, c.review_reason as community_review_reason
from public.stores s
join public.profiles p on p.id = s.owner_id
left join public.store_communities c on c.store_id = s.id;

create or replace view public.v_admin_stores
with (security_invoker = true) as
select
  s.id, s.owner_id, p.full_name as owner_name, s.name, s.slug, s.description, s.country,
  s.status, s.ad_limit, s.created_at,
  (select count(*) from public.ads a where a.store_id = s.id and a.status = 'active') as active_ads,
  s.plan_code, s.subscription_started_at, s.subscription_expires_at, s.daily_start_cap,
  s.is_house,
  c.status as community_status, c.community_type, c.community_url, c.community_name,
  c.members_declared, c.members_confirmed, c.review_reason as community_review_reason
from public.stores s
join public.profiles p on p.id = s.owner_id
left join public.store_communities c on c.store_id = s.id;

create or replace function public._store_json(p_store_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select to_jsonb(v) - 'is_house' - 'daily_start_cap'
  from public.v_admin_stores v
  where v.id = p_store_id;
$$;

create or replace view public.v_join_payments
with (security_invoker = true) as
select
  j.id, j.store_id, s.name as store_name, j.requested_by, j.amount_usd, j.currency,
  j.reference, j.paid_on, j.proof_path, j.bank_account_id, j.status, j.review_reason,
  j.reviewed_by, rp.full_name as reviewed_by_name, j.reviewed_at, j.created_at,
  j.plan_code, j.period_months, j.period_start, j.period_end,
  j.amount_local, j.local_currency, j.exchange_rate,
  j.payment_method, j.coupon_id, j.waived_amount_usd,
  c.status as community_status, c.community_url, c.members_declared, c.members_confirmed
from public.store_join_payments j
join public.stores s on s.id = j.store_id
left join public.profiles rp on rp.id = j.reviewed_by
left join public.store_communities c on c.store_id = j.store_id;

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
      'amount_local', j.amount_local, 'local_currency', j.local_currency, 'exchange_rate', j.exchange_rate,
      'reference', j.reference, 'paid_on', j.paid_on, 'proof_path', j.proof_path,
      'bank_account_id', j.bank_account_id,
      'bank_name', b.bank_name, 'bank_account_number', b.account_number,
      'bank_holder', b.account_holder, 'bank_currency', b.currency,
      'status', j.status, 'review_reason', j.review_reason,
      'reviewed_by', j.reviewed_by_name, 'reviewed_at', j.reviewed_at, 'created_at', j.created_at,
      'plan_code', j.plan_code, 'period_months', j.period_months,
      'period_start', j.period_start, 'period_end', j.period_end,
      'payment_method', j.payment_method, 'coupon_id', j.coupon_id,
      'waived_amount_usd', j.waived_amount_usd,
      'community_status', j.community_status, 'community_url', j.community_url,
      'members_declared', j.members_declared, 'members_confirmed', j.members_confirmed
    ) order by j.created_at desc)
    from public.v_join_payments j
    left join public.platform_bank_accounts b on b.id = j.bank_account_id
  ), '[]'::jsonb);
end;
$$;

grant execute on function public.admin_join_payments() to authenticated;

notify pgrst, 'reload schema';
