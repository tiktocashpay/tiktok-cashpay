-- 105: modelo do armazém — cliente normal compra na loja, retorno-alvo 2x,
-- três cofres por loja e requisito de canal TikTok.
--
-- A loja recebe o dinheiro do cliente. O sistema apenas o reparte em três
-- subcontas de responsabilidade da loja: declaração, clientes e lucro.
-- Nenhum saldo é editado à mão; os saldos derivam dos lançamentos.

alter table public.finance_settings
  add column if not exists store_vault_declaration_pct numeric(5, 2) not null default 15
    check (store_vault_declaration_pct between 0 and 100),
  add column if not exists store_vault_clients_pct numeric(5, 2) not null default 60
    check (store_vault_clients_pct between 0 and 100),
  add column if not exists store_vault_profit_pct numeric(5, 2) not null default 25
    check (store_vault_profit_pct between 0 and 100),
  add column if not exists participation_return_multiplier numeric(6, 2) not null default 2
    check (participation_return_multiplier between 1 and 10),
  add column if not exists free_ad_fee_usd numeric(14, 4) not null default 0
    check (free_ad_fee_usd >= 0);

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'finance_settings_store_vault_split_check'
  ) then
    alter table public.finance_settings
      add constraint finance_settings_store_vault_split_check
      check (
        round(
          store_vault_declaration_pct + store_vault_clients_pct + store_vault_profit_pct,
          2
        ) = 100
      );
  end if;
end
$$;

alter table public.participation_plans
  add column if not exists return_multiplier numeric(6, 2) not null default 2
    check (return_multiplier between 1 and 10);

alter table public.participation_purchases
  add column if not exists store_id uuid references public.stores (id) on delete set null,
  add column if not exists store_name text not null default '',
  add column if not exists store_offer_id uuid,
  add column if not exists resale_amount numeric(14, 2),
  add column if not exists resale_currency text,
  add column if not exists commission_pct numeric(5, 2) not null default 0
    check (commission_pct between 0 and 100),
  add column if not exists payout_multiplier numeric(6, 2) not null default 2
    check (payout_multiplier between 1 and 10),
  add column if not exists payout_target numeric(14, 2);

alter table public.participation_payments
  add column if not exists store_id uuid references public.stores (id) on delete set null;

alter table public.stores
  add column if not exists tiktok_url text not null default '';

create or replace function public._set_participation_payout_target()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_plan_multiplier numeric;
  v_default_multiplier numeric;
begin
  select p.return_multiplier into v_plan_multiplier
  from public.participation_plans p
  where p.id = new.plan_id;

  select f.participation_return_multiplier into v_default_multiplier
  from public.finance_settings f
  where f.id = 1;

  new.payout_multiplier := coalesce(
    v_plan_multiplier,
    new.payout_multiplier,
    v_default_multiplier,
    2
  );
  new.payout_target := coalesce(
    new.payout_target,
    round(coalesce(new.resale_amount, new.amount_local) * new.payout_multiplier, 2)
  );
  return new;
end;
$$;

revoke all on function public._set_participation_payout_target() from public;

drop trigger if exists set_participation_payout_target on public.participation_purchases;
create trigger set_participation_payout_target
  before insert on public.participation_purchases
  for each row execute function public._set_participation_payout_target();

-- Oferta de revenda de participação por loja --------------------------------

create table if not exists public.store_participation_offers (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores (id) on delete cascade,
  plan_id uuid not null references public.participation_plans (id) on delete cascade,
  resale_amount numeric(14, 2) not null check (resale_amount > 0),
  currency text not null default 'AOA',
  commission_pct numeric(5, 2) not null default 0
    check (commission_pct between 0 and 100),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (store_id, plan_id)
);

create index if not exists store_participation_offers_store_idx
  on public.store_participation_offers (store_id, is_active);
create index if not exists store_participation_offers_plan_idx
  on public.store_participation_offers (plan_id, is_active);

drop trigger if exists set_updated_at on public.store_participation_offers;
create trigger set_updated_at
  before update on public.store_participation_offers
  for each row execute function public.set_updated_at();

alter table public.store_participation_offers enable row level security;

drop policy if exists store_participation_offers_public on public.store_participation_offers;
create policy store_participation_offers_public on public.store_participation_offers
  for select to anon, authenticated
  using (is_active);

drop policy if exists store_participation_offers_store on public.store_participation_offers;
create policy store_participation_offers_store on public.store_participation_offers
  for select to authenticated
  using (public.is_store_member(store_id, auth.uid()) or public.can_finance(auth.uid()));

revoke insert, update, delete on public.store_participation_offers from anon, authenticated;
grant select on public.store_participation_offers to anon, authenticated;

-- Cofres internos da loja ----------------------------------------------------

create table if not exists public.store_vaults (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores (id) on delete cascade,
  kind text not null check (kind in ('declaration', 'clients', 'profit')),
  currency text not null,
  created_at timestamptz not null default now(),
  unique (store_id, kind, currency)
);

create index if not exists store_vaults_store_idx
  on public.store_vaults (store_id, kind);

create table if not exists public.store_vault_entries (
  id uuid primary key default gen_random_uuid(),
  vault_id uuid not null references public.store_vaults (id) on delete cascade,
  store_id uuid not null references public.stores (id) on delete cascade,
  kind text not null check (kind in ('declaration', 'clients', 'profit')),
  direction text not null check (direction in ('credit', 'debit')),
  amount numeric(14, 2) not null check (amount > 0),
  currency text not null,
  source_type text not null default 'manual',
  source_id uuid,
  description text not null default '',
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists store_vault_entries_store_idx
  on public.store_vault_entries (store_id, created_at desc);
create index if not exists store_vault_entries_vault_idx
  on public.store_vault_entries (vault_id, created_at desc);

alter table public.store_vaults enable row level security;
alter table public.store_vault_entries enable row level security;

drop policy if exists store_vaults_select on public.store_vaults;
create policy store_vaults_select on public.store_vaults
  for select to authenticated
  using (public.is_store_member(store_id, auth.uid()) or public.can_finance(auth.uid()));

drop policy if exists store_vault_entries_select on public.store_vault_entries;
create policy store_vault_entries_select on public.store_vault_entries
  for select to authenticated
  using (public.is_store_member(store_id, auth.uid()) or public.can_finance(auth.uid()));

revoke insert, update, delete on public.store_vaults from anon, authenticated;
revoke insert, update, delete on public.store_vault_entries from anon, authenticated;
grant select on public.store_vaults to authenticated;
grant select on public.store_vault_entries to authenticated;

create or replace function public._store_vault(
  p_store_id uuid,
  p_kind text,
  p_currency text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  if p_kind not in ('declaration', 'clients', 'profit') then
    raise exception 'Cofre inválido.' using errcode = 'P0001';
  end if;
  if length(trim(coalesce(p_currency, ''))) < 2 then
    raise exception 'Moeda do cofre inválida.' using errcode = 'P0001';
  end if;

  insert into public.store_vaults (store_id, kind, currency)
  values (p_store_id, p_kind, upper(trim(p_currency)))
  on conflict (store_id, kind, currency)
  do update set kind = excluded.kind
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public._store_vault(uuid, text, text) from public;

create or replace function public._post_store_vault_entry(
  p_store_id uuid,
  p_kind text,
  p_direction text,
  p_amount numeric,
  p_currency text,
  p_source_type text,
  p_source_id uuid,
  p_description text,
  p_created_by uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_vault_id uuid;
  v_entry_id uuid;
begin
  if p_amount is null or p_amount <= 0 then
    raise exception 'O valor do lançamento tem de ser positivo.' using errcode = 'P0001';
  end if;
  if p_direction not in ('credit', 'debit') then
    raise exception 'Direção do lançamento inválida.' using errcode = 'P0001';
  end if;

  v_vault_id := public._store_vault(p_store_id, p_kind, p_currency);

  insert into public.store_vault_entries
    (vault_id, store_id, kind, direction, amount, currency, source_type,
     source_id, description, created_by)
  values
    (v_vault_id, p_store_id, p_kind, p_direction, p_amount, upper(trim(p_currency)),
     coalesce(nullif(trim(p_source_type), ''), 'manual'), p_source_id,
     coalesce(p_description, ''), coalesce(p_created_by, auth.uid()))
  returning id into v_entry_id;

  return v_entry_id;
end;
$$;

revoke all on function public._post_store_vault_entry(uuid, text, text, numeric, text, text, uuid, text, uuid) from public;

create or replace function public._store_vault_balance(
  p_store_id uuid,
  p_kind text,
  p_currency text
)
returns numeric
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(sum(case when e.direction = 'credit' then e.amount else -e.amount end), 0)
  from public.store_vault_entries e
  where e.store_id = p_store_id
    and e.kind = p_kind
    and e.currency = upper(trim(p_currency));
$$;

revoke all on function public._store_vault_balance(uuid, text, text) from public;

create or replace function public.store_vault_summary(p_store_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not (public.is_store_member(p_store_id, auth.uid()) or public.can_finance(auth.uid())) then
    raise exception 'Sem permissão para esta loja.' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'store_id', p_store_id,
    'vaults', coalesce((
      select jsonb_agg(jsonb_build_object(
        'kind', x.kind,
        'currency', x.currency,
        'balance', x.balance
      ) order by x.kind, x.currency)
      from (
        select v.kind, v.currency,
          coalesce(sum(case when e.direction = 'credit' then e.amount else -e.amount end), 0) as balance
        from public.store_vaults v
        left join public.store_vault_entries e on e.vault_id = v.id
        where v.store_id = p_store_id
        group by v.kind, v.currency
      ) x
    ), '[]'::jsonb)
  );
end;
$$;

grant execute on function public.store_vault_summary(uuid) to authenticated;

create or replace function public.store_vault_entries(p_store_id uuid, p_limit integer default 50)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not (public.is_store_member(p_store_id, auth.uid()) or public.can_finance(auth.uid())) then
    raise exception 'Sem permissão para esta loja.' using errcode = '42501';
  end if;

  return coalesce((
    select jsonb_agg(to_jsonb(e) order by e.created_at desc)
    from (
      select id, kind, direction, amount, currency, source_type, source_id,
             description, created_at
      from public.store_vault_entries
      where store_id = p_store_id
      order by created_at desc
      limit greatest(1, least(coalesce(p_limit, 50), 200))
    ) e
  ), '[]'::jsonb);
end;
$$;

grant execute on function public.store_vault_entries(uuid, integer) to authenticated;

-- Configuração administrativa dos cofres ------------------------------------

create or replace function public.admin_store_vault_settings()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v public.finance_settings;
begin
  if not public.can_finance(auth.uid()) then
    raise exception 'Sem permissão financeira.' using errcode = '42501';
  end if;
  select * into v from public.finance_settings where id = 1;
  return jsonb_build_object(
    'declaration_pct', v.store_vault_declaration_pct,
    'clients_pct', v.store_vault_clients_pct,
    'profit_pct', v.store_vault_profit_pct,
    'return_multiplier', v.participation_return_multiplier,
    'free_ad_fee_usd', v.free_ad_fee_usd,
    'updated_at', v.updated_at
  );
end;
$$;

grant execute on function public.admin_store_vault_settings() to authenticated;

create or replace function public.admin_update_store_vault_settings(
  p_declaration_pct numeric,
  p_clients_pct numeric,
  p_profit_pct numeric,
  p_return_multiplier numeric,
  p_free_ad_fee_usd numeric
)
returns jsonb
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
  if p_declaration_pct is null or p_clients_pct is null or p_profit_pct is null
     or p_declaration_pct < 0 or p_clients_pct < 0 or p_profit_pct < 0
     or round(p_declaration_pct + p_clients_pct + p_profit_pct, 2) <> 100 then
    raise exception 'As três percentagens têm de somar 100.' using errcode = 'P0001';
  end if;
  if p_return_multiplier is null or p_return_multiplier < 1 or p_return_multiplier > 10 then
    raise exception 'O multiplicador tem de estar entre 1 e 10.' using errcode = 'P0001';
  end if;
  if p_free_ad_fee_usd is null or p_free_ad_fee_usd < 0 then
    raise exception 'A taxa do anúncio grátis não pode ser negativa.' using errcode = 'P0001';
  end if;

  select to_jsonb(s) into v_before from public.finance_settings s where id = 1;
  update public.finance_settings
  set store_vault_declaration_pct = p_declaration_pct,
      store_vault_clients_pct = p_clients_pct,
      store_vault_profit_pct = p_profit_pct,
      participation_return_multiplier = p_return_multiplier,
      free_ad_fee_usd = p_free_ad_fee_usd,
      updated_at = now()
  where id = 1;

  perform public.write_audit(
    'finance.store_vault_settings', 'finance_settings', null,
    'Configuração dos cofres da loja atualizada', v_before,
    jsonb_build_object(
      'declaration_pct', p_declaration_pct,
      'clients_pct', p_clients_pct,
      'profit_pct', p_profit_pct,
      'return_multiplier', p_return_multiplier,
      'free_ad_fee_usd', p_free_ad_fee_usd
    )
  );

  return public.admin_store_vault_settings();
end;
$$;

grant execute on function public.admin_update_store_vault_settings(numeric, numeric, numeric, numeric, numeric) to authenticated;

-- Canal TikTok ---------------------------------------------------------------

create or replace function public.store_set_tiktok_channel(p_store_id uuid, p_url text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_url text := trim(coalesce(p_url, ''));
  v_before jsonb;
begin
  if not public.is_store_member(p_store_id, auth.uid()) then
    raise exception 'Sem permissão para esta loja.' using errcode = '42501';
  end if;
  if v_url = '' or v_url !~* '^https?://([a-z0-9-]+\.)*tiktok\.com/' then
    raise exception 'Indique um link válido do canal TikTok.' using errcode = 'P0001';
  end if;

  select to_jsonb(s) into v_before from public.stores s where id = p_store_id;
  update public.stores set tiktok_url = v_url where id = p_store_id;

  perform public.write_audit(
    'store.tiktok_channel', 'stores', p_store_id, v_url, v_before,
    jsonb_build_object('tiktok_url', v_url)
  );

  return public._store_json(p_store_id);
end;
$$;

grant execute on function public.store_set_tiktok_channel(uuid, text) to authenticated;

-- Ofertas de participação da loja -------------------------------------------

create or replace function public.store_save_participation_offer(
  p_store_id uuid,
  p_plan_id uuid,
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
  v_plan public.participation_plans;
  v_offer public.store_participation_offers;
  v_currency text;
  v_before jsonb;
begin
  if not public.is_store_member(p_store_id, auth.uid()) then
    raise exception 'Sem permissão para esta loja.' using errcode = '42501';
  end if;

  select * into v_plan from public.participation_plans where id = p_plan_id and is_active;
  if v_plan.id is null then
    raise exception 'Plano de participação indisponível.' using errcode = 'P0001';
  end if;

  if exists (select 1 from public.stores s where s.id = p_store_id and trim(s.tiktok_url) = '') then
    raise exception 'Configure o canal TikTok da loja antes de vender participações.' using errcode = 'P0001';
  end if;

  v_currency := upper(trim(coalesce(p_currency, '')));
  if length(v_currency) < 2 then
    raise exception 'Indique a moeda da oferta.' using errcode = 'P0001';
  end if;
  if p_resale_amount is null or p_resale_amount <= 0 then
    raise exception 'O valor de revenda tem de ser positivo.' using errcode = 'P0001';
  end if;
  if p_commission_pct is null or p_commission_pct < 0 or p_commission_pct > 100 then
    raise exception 'A comissão tem de estar entre 0 e 100.' using errcode = 'P0001';
  end if;

  select to_jsonb(o) into v_before
  from public.store_participation_offers o
  where o.store_id = p_store_id and o.plan_id = p_plan_id;

  insert into public.store_participation_offers
    (store_id, plan_id, resale_amount, currency, commission_pct, is_active)
  values
    (p_store_id, p_plan_id, p_resale_amount, v_currency, p_commission_pct,
     coalesce(p_is_active, true))
  on conflict (store_id, plan_id) do update
    set resale_amount = excluded.resale_amount,
        currency = excluded.currency,
        commission_pct = excluded.commission_pct,
        is_active = excluded.is_active,
        updated_at = now()
  returning * into v_offer;

  perform public.write_audit(
    'store.participation_offer', 'store_participation_offers', v_offer.id,
    'Oferta de participação guardada', v_before, to_jsonb(v_offer)
  );

  return to_jsonb(v_offer);
end;
$$;

grant execute on function public.store_save_participation_offer(uuid, uuid, numeric, text, numeric, boolean) to authenticated;

create or replace function public.public_store_participation_offers(p_store_id uuid default null)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', o.id,
    'store_id', s.id,
    'store_name', s.name,
    'store_slug', s.slug,
    'plan_id', p.id,
    'plan_code', p.code,
    'plan_name', p.name,
    'plan_description', p.description,
    'resale_amount', o.resale_amount,
    'currency', o.currency,
    'commission_pct', o.commission_pct,
    'return_multiplier', p.return_multiplier,
    'duration_days', p.duration_days,
    'threshold_pct', p.declaration_threshold_pct,
    'fee_pct', p.declaration_fee_pct,
    'bonus_pct', p.declaration_bonus_pct
  ) order by o.created_at), '[]'::jsonb)
  from public.store_participation_offers o
  join public.stores s on s.id = o.store_id
  join public.participation_plans p on p.id = o.plan_id
  left join public.store_compliance sc on sc.store_id = s.id
  where o.is_active
    and p.is_active
    and s.status = 'active'
    and coalesce(sc.status, 'compliant') not in ('suspended', 'overdue')
    and (p_store_id is null or s.id = p_store_id);
$$;

grant execute on function public.public_store_participation_offers(uuid) to anon, authenticated;

-- Compra de participação através da loja ------------------------------------

create or replace function public.purchase_participation_from_store(
  p_offer_id uuid,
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
  v_user uuid := auth.uid();
  v_profile public.profiles;
  v_offer public.store_participation_offers;
  v_store public.stores;
  v_plan public.participation_plans;
  v_finance public.finance_settings;
  v_purchase public.participation_purchases;
  v_payment public.participation_payments;
  v_rate numeric;
  v_amount_usd numeric;
  v_proof_path text := trim(coalesce(p_proof_path, ''));
begin
  if v_user is null then
    raise exception 'Sessão necessária.' using errcode = '42501';
  end if;
  select * into v_finance from public.finance_settings where id = 1;
  if not v_finance.participation_enabled then
    raise exception 'A participação está temporariamente indisponível.' using errcode = 'P0001';
  end if;
  if not coalesce(p_accept_terms, false) then
    raise exception 'Aceite os termos da participação antes de continuar.' using errcode = 'P0001';
  end if;

  select * into v_profile from public.profiles where id = v_user;
  if v_profile.id is null then
    raise exception 'Perfil não encontrado.' using errcode = 'P0001';
  end if;
  if v_finance.participation_requires_kyc and v_profile.kyc_status <> 'verified' then
    raise exception 'A verificação de identidade tem de estar aprovada.' using errcode = 'P0001';
  end if;
  if v_profile.terms_accepted_at is null or v_profile.age_confirmed_at is null then
    raise exception 'Aceite os termos e confirme a idade antes de continuar.' using errcode = 'P0001';
  end if;

  select * into v_offer
  from public.store_participation_offers
  where id = p_offer_id and is_active;
  if v_offer.id is null then
    raise exception 'Oferta de participação indisponível.' using errcode = 'P0001';
  end if;

  select * into v_store from public.stores where id = v_offer.store_id and status = 'active';
  if v_store.id is null then
    raise exception 'Loja indisponível.' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.store_compliance
    where store_id = v_store.id and status in ('suspended', 'overdue')
  ) then
    raise exception 'A loja está suspensa ou com pagamentos vencidos.' using errcode = 'P0001';
  end if;
  if public.is_store_member(v_store.id, v_user) then
    raise exception 'Não pode comprar participação da sua própria loja.' using errcode = 'P0001';
  end if;
  select * into v_plan from public.participation_plans where id = v_offer.plan_id and is_active;
  if v_plan.id is null then
    raise exception 'Plano de participação indisponível.' using errcode = 'P0001';
  end if;

  if length(trim(coalesce(p_reference, ''))) < 4 then
    raise exception 'Indique a referência da transferência.' using errcode = 'P0001';
  end if;
  if p_paid_on is null or p_paid_on > current_date then
    raise exception 'Indique uma data de transferência válida.' using errcode = 'P0001';
  end if;
  if v_proof_path = '' or split_part(v_proof_path, '/', 1) <> v_user::text then
    raise exception 'Anexe um comprovativo válido.' using errcode = 'P0001';
  end if;
  if not exists (
    select 1 from storage.objects o
    where o.bucket_id = 'participation-proofs' and o.name = v_proof_path
  ) then
    raise exception 'O comprovativo não foi encontrado no armazenamento.' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.participation_purchases
    where user_id = v_user and plan_id = v_plan.id and store_id = v_store.id
      and status = 'pending_payment'
  ) then
    raise exception 'Já tem uma compra pendente para este plano nesta loja.' using errcode = 'P0001';
  end if;

  select units_per_usd into v_rate
  from public.currency_rates
  where currency = upper(v_offer.currency);
  if v_rate is null or v_rate <= 0 then
    raise exception 'A moeda da oferta não tem câmbio configurado.' using errcode = 'P0001';
  end if;
  v_amount_usd := round(v_offer.resale_amount / v_rate, 2);

  insert into public.participation_purchases
    (user_id, plan_id, plan_code, plan_name, amount_usd, amount_local,
     local_currency, exchange_rate, status, declaration_threshold_pct,
     declaration_fee_pct, declaration_bonus_pct, declaration_near_limit_pct,
     threshold_amount, ad_limit, daily_start_cap, duration_days, terms_version,
     accepted_at, store_id, store_name, store_offer_id, resale_amount,
     resale_currency, commission_pct, payout_multiplier, payout_target)
  values
    (v_user, v_plan.id, v_plan.code, v_plan.name, v_amount_usd, v_offer.resale_amount,
     upper(v_offer.currency), v_rate, 'pending_payment', v_plan.declaration_threshold_pct,
     v_plan.declaration_fee_pct, v_plan.declaration_bonus_pct,
     v_finance.declaration_near_limit_pct,
     round(v_offer.resale_amount * v_plan.declaration_threshold_pct / 100, 2),
     v_plan.ad_limit, v_plan.daily_start_cap, v_plan.duration_days,
     v_plan.terms_version, now(), v_store.id, v_store.name, v_offer.id,
     v_offer.resale_amount, upper(v_offer.currency), v_offer.commission_pct,
     coalesce(v_plan.return_multiplier, v_finance.participation_return_multiplier),
     round(v_offer.resale_amount * coalesce(v_plan.return_multiplier, v_finance.participation_return_multiplier), 2))
  returning * into v_purchase;

  insert into public.participation_payments
    (purchase_id, user_id, amount, currency, method, reference, paid_on,
     proof_path, status, store_id)
  values
    (v_purchase.id, v_user, v_offer.resale_amount, upper(v_offer.currency),
     'mobile', trim(p_reference), p_paid_on, v_proof_path, 'submitted', v_store.id)
  returning * into v_payment;

  perform public.write_audit(
    'participation.store_purchase_submitted', 'participation_purchases', v_purchase.id,
    trim(p_reference), null,
    jsonb_build_object('store_id', v_store.id, 'offer_id', v_offer.id,
      'amount', v_offer.resale_amount, 'currency', v_offer.currency)
  );

  return to_jsonb(v_purchase) || jsonb_build_object('payment', to_jsonb(v_payment));
end;
$$;

grant execute on function public.purchase_participation_from_store(uuid, text, date, text, boolean) to authenticated;

create or replace function public.store_review_participation_payment(
  p_payment_id uuid,
  p_decision text,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_payment public.participation_payments;
  v_purchase public.participation_purchases;
  v_settings public.finance_settings;
  v_amount numeric;
  v_declaration numeric;
  v_clients numeric;
  v_profit numeric;
begin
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
  if v_payment.store_id is null or not (
    public.is_store_member(v_payment.store_id, auth.uid()) or public.can_finance(auth.uid())
  ) then
    raise exception 'Sem permissão para validar este pagamento.' using errcode = '42501';
  end if;
  if v_payment.status <> 'submitted' then
    raise exception 'Este pagamento já foi decidido.' using errcode = 'P0001';
  end if;

  select * into v_purchase from public.participation_purchases where id = v_payment.purchase_id for update;
  if v_purchase.id is null then
    raise exception 'Compra não encontrada.' using errcode = 'P0001';
  end if;
  select * into v_settings from public.finance_settings where id = 1;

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

    v_amount := coalesce(v_purchase.resale_amount, v_purchase.amount_local);
    v_declaration := round(v_amount * v_settings.store_vault_declaration_pct / 100, 2);
    v_clients := round(v_amount * v_settings.store_vault_clients_pct / 100, 2);
    v_profit := round(v_amount - v_declaration - v_clients, 2);
    if v_profit < 0 then
      raise exception 'A divisão dos cofres produziu um lucro negativo.' using errcode = 'P0001';
    end if;

    perform public._post_store_vault_entry(
      v_purchase.store_id, 'declaration', 'credit', v_declaration,
      v_purchase.local_currency, 'participation_purchase', v_purchase.id,
      'Reserva para declaração', auth.uid()
    );
    perform public._post_store_vault_entry(
      v_purchase.store_id, 'clients', 'credit', v_clients,
      v_purchase.local_currency, 'participation_purchase', v_purchase.id,
      'Reserva para pagamento de clientes', auth.uid()
    );
    if v_profit > 0 then
      perform public._post_store_vault_entry(
        v_purchase.store_id, 'profit', 'credit', v_profit,
        v_purchase.local_currency, 'participation_purchase', v_purchase.id,
        'Lucro da loja', auth.uid()
      );
    end if;
  else
    update public.participation_purchases
    set status = 'cancelled'
    where id = v_purchase.id;
  end if;

  perform public.write_audit(
    'participation.store_payment_' || p_decision, 'participation_payments', v_payment.id,
    trim(coalesce(p_reason, '')), null,
    jsonb_build_object('purchase_id', v_purchase.id, 'store_id', v_payment.store_id)
  );

  return jsonb_build_object('payment_id', v_payment.id, 'status', p_decision);
end;
$$;

grant execute on function public.store_review_participation_payment(uuid, text, text) to authenticated;

create or replace function public.store_credit_participation_return(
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
  v_balance numeric;
begin
  if p_amount is null or p_amount <= 0 then
    raise exception 'Indique um valor positivo.' using errcode = 'P0001';
  end if;
  select * into v_purchase from public.participation_purchases where id = p_purchase_id for update;
  if v_purchase.id is null then
    raise exception 'Compra de participação não encontrada.' using errcode = 'P0001';
  end if;
  if v_purchase.store_id is null then
    raise exception 'Esta compra não pertence a uma loja.' using errcode = 'P0001';
  end if;
  if not (public.is_store_member(v_purchase.store_id, auth.uid()) or public.can_finance(auth.uid())) then
    raise exception 'Sem permissão para pagar esta participação.' using errcode = '42501';
  end if;
  if v_purchase.status <> 'active' then
    raise exception 'A compra não está ativa.' using errcode = 'P0001';
  end if;
  if coalesce(trim(p_idempotency_key), '') <> '' then
    select * into v_existing from public.participation_returns
    where idempotency_key = trim(p_idempotency_key);
    if v_existing.id is not null then
      return to_jsonb(v_existing);
    end if;
  end if;

  v_balance := public._store_vault_balance(
    v_purchase.store_id, 'clients', v_purchase.local_currency);
  if v_balance < p_amount then
    raise exception 'Cofre de clientes insuficiente. Disponível: %.', v_balance using errcode = 'P0001';
  end if;

  insert into public.participation_returns
    (purchase_id, user_id, amount, currency, source_type, description,
     idempotency_key, created_by)
  values
    (v_purchase.id, v_purchase.user_id, p_amount, v_purchase.local_currency,
     'manual', coalesce(nullif(trim(p_description), ''), 'Retorno de participação'),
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

  perform public._post_store_vault_entry(
    v_purchase.store_id, 'clients', 'debit', p_amount,
    v_purchase.local_currency, 'participation_return', v_return.id,
    'Pagamento ao cliente', auth.uid()
  );

  perform public.write_audit(
    'participation.store_return_credited', 'participation_returns', v_return.id,
    coalesce(p_description, ''), null,
    jsonb_build_object('purchase_id', v_purchase.id, 'amount', p_amount,
      'currency', v_purchase.local_currency, 'store_id', v_purchase.store_id)
  );

  return to_jsonb(v_return) || jsonb_build_object('earning_id', v_earning_id);
end;
$$;

grant execute on function public.store_credit_participation_return(uuid, numeric, text, text) to authenticated;

notify pgrst, 'reload schema';
