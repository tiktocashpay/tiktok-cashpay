-- 143: modelo loja-centrico.
-- A assinatura e a declaração pertencem à plataforma. O pacote do visualizador,
-- a publicidade externa e a participação entram na loja e são repartidos 15/60/25.
-- Os 15% só são declarados depois de a loja atingir 420% da assinatura.

alter table public.finance_settings
  add column if not exists store_declaration_threshold_pct numeric(6, 2) not null default 420
    check (store_declaration_threshold_pct > 0),
  add column if not exists store_plan_bonus_pct numeric(5, 2) not null default 18
    check (store_plan_bonus_pct between 0 and 100);

alter table public.stores
  add column if not exists subscription_amount_usd numeric(14, 2) not null default 0
    check (subscription_amount_usd >= 0),
  add column if not exists gross_revenue_usd numeric(14, 4) not null default 0
    check (gross_revenue_usd >= 0),
  add column if not exists declaration_started_at timestamptz,
  add column if not exists declaration_bonus_applied boolean not null default false;

alter table public.financial_transactions drop constraint if exists financial_transactions_kind_check;
alter table public.financial_transactions
  add constraint financial_transactions_kind_check
  check (kind in (
    'subscription_confirmed', 'reserve_transfer', 'obligation_paid', 'adjustment',
    'company_revenue', 'purchase_confirmed', 'user_earning', 'withdrawal_paid',
    'capital_contribution', 'store_declaration'
  ));

alter table public.capital_contributions
  add column if not exists store_id uuid references public.stores (id) on delete set null;

alter table public.stores drop constraint if exists stores_ad_limit_check;
alter table public.stores
  add constraint stores_ad_limit_check check (ad_limit between 1 and 1000);

create table if not exists public.store_revenues (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores (id) on delete cascade,
  source_type text not null check (source_type in ('viewer_package', 'external_ad', 'participation', 'manual')),
  source_id uuid,
  amount numeric(14, 2) not null check (amount > 0),
  currency text not null,
  amount_usd numeric(14, 4) not null default 0 check (amount_usd >= 0),
  declaration_amount numeric(14, 2) not null default 0 check (declaration_amount >= 0),
  clients_amount numeric(14, 2) not null default 0 check (clients_amount >= 0),
  profit_amount numeric(14, 2) not null default 0 check (profit_amount >= 0),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (source_type, source_id)
);

create index if not exists store_revenues_store_idx
  on public.store_revenues (store_id, created_at desc);

create table if not exists public.store_declarations (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores (id) on delete cascade,
  amount numeric(14, 2) not null check (amount > 0),
  currency text not null,
  amount_usd numeric(14, 4) not null default 0 check (amount_usd >= 0),
  status text not null default 'pending' check (status in ('pending', 'paid', 'cancelled')),
  source_type text not null default 'revenue',
  source_id uuid,
  due_date date,
  reference text,
  paid_on date,
  paid_at timestamptz,
  paid_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (store_id, source_type, source_id, currency)
);

alter table public.store_declarations
  add column if not exists paid_on date;

create index if not exists store_declarations_store_idx
  on public.store_declarations (store_id, created_at desc);

alter table public.store_revenues enable row level security;
alter table public.store_declarations enable row level security;

drop policy if exists store_revenues_select on public.store_revenues;
create policy store_revenues_select on public.store_revenues
  for select to authenticated
  using (public.is_store_member(store_id, auth.uid()) or public.can_finance(auth.uid()));

drop policy if exists store_declarations_select on public.store_declarations;
create policy store_declarations_select on public.store_declarations
  for select to authenticated
  using (public.is_store_member(store_id, auth.uid()) or public.can_finance(auth.uid()));

revoke insert, update, delete on public.store_revenues from anon, authenticated;
revoke insert, update, delete on public.store_declarations from anon, authenticated;
grant select on public.store_revenues to authenticated;
grant select on public.store_declarations to authenticated;

create or replace function public._store_subscription_amount_usd(p_store_id uuid)
returns numeric
language sql
stable
security definer
set search_path = public
as $$
  select greatest(
    coalesce((select s.subscription_amount_usd from public.stores s where s.id = p_store_id), 0),
    coalesce((
      select sum(j.amount_usd)
      from public.store_join_payments j
      where j.store_id = p_store_id and j.status = 'confirmed'
    ), 0)
  );
$$;

revoke all on function public._store_subscription_amount_usd(uuid) from public;

create or replace function public._sync_store_subscription_amount()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.stores
  set subscription_amount_usd = greatest(
    subscription_amount_usd,
    case when new.status = 'confirmed' then new.amount_usd else 0 end
  )
  where id = new.store_id;
  return new;
end;
$$;

revoke all on function public._sync_store_subscription_amount() from public, anon, authenticated;

drop trigger if exists sync_store_subscription_amount on public.store_join_payments;
create trigger sync_store_subscription_amount
  after insert or update of status, amount_usd on public.store_join_payments
  for each row execute function public._sync_store_subscription_amount();

update public.stores s
set subscription_amount_usd = coalesce((
  select sum(j.amount_usd)
  from public.store_join_payments j
  where j.store_id = s.id and j.status = 'confirmed'
), 0)
where s.subscription_amount_usd = 0;

create or replace function public._create_store_declaration(
  p_store_id uuid,
  p_amount numeric,
  p_currency text,
  p_source_type text,
  p_source_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_currency text := upper(trim(coalesce(p_currency, '')));
begin
  if p_amount is null or p_amount <= 0 or length(v_currency) < 2 then
    return null;
  end if;
  insert into public.store_declarations
    (store_id, amount, currency, amount_usd, status, source_type, source_id, due_date)
  values
    (p_store_id, round(p_amount, 2), v_currency,
     round(public._amount_to_usd(p_amount, v_currency), 2),
     'pending', p_source_type, p_source_id, current_date + 7)
  on conflict (store_id, source_type, source_id, currency) do nothing
  returning id into v_id;
  return v_id;
end;
$$;

revoke all on function public._create_store_declaration(uuid, numeric, text, text, uuid) from public;

create or replace function public._maybe_start_store_declaration(p_store_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_store public.stores;
  v_settings public.finance_settings;
  v_subscription numeric;
  v_threshold numeric;
  v_bonus numeric;
  v_vault record;
begin
  select * into v_store from public.stores where id = p_store_id for update;
  if v_store.id is null or v_store.declaration_started_at is not null then
    return;
  end if;

  select * into v_settings from public.finance_settings where id = 1;
  v_subscription := public._store_subscription_amount_usd(p_store_id);
  v_threshold := round(v_subscription * v_settings.store_declaration_threshold_pct / 100, 2);
  if v_subscription <= 0 or v_store.gross_revenue_usd < v_threshold then
    return;
  end if;

  v_bonus := 1 + v_settings.store_plan_bonus_pct / 100;
  update public.stores
  set declaration_started_at = now(),
      declaration_bonus_applied = true,
      ad_limit = ceil(ad_limit * v_bonus)::integer,
      daily_start_cap = ceil(daily_start_cap * v_bonus)::integer
  where id = p_store_id;

  for v_vault in
    select v.currency, public._store_vault_balance(p_store_id, 'declaration', v.currency) as balance
    from public.store_vaults v
    where v.store_id = p_store_id and v.kind = 'declaration'
  loop
    perform public._create_store_declaration(
      p_store_id, v_vault.balance, v_vault.currency, 'threshold', p_store_id
    );
  end loop;

  perform public.write_audit(
    'store.declaration_started', 'stores', p_store_id, null, null,
    jsonb_build_object(
      'subscription_usd', v_subscription,
      'threshold_usd', v_threshold,
      'gross_revenue_usd', v_store.gross_revenue_usd,
      'bonus_pct', v_settings.store_plan_bonus_pct
    )
  );
end;
$$;

revoke all on function public._maybe_start_store_declaration(uuid) from public;

create or replace function public._record_store_revenue(
  p_store_id uuid,
  p_source_type text,
  p_source_id uuid,
  p_amount numeric,
  p_currency text,
  p_created_by uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_store public.stores;
  v_settings public.finance_settings;
  v_currency text := upper(trim(coalesce(p_currency, '')));
  v_amount_usd numeric;
  v_declaration numeric;
  v_clients numeric;
  v_profit numeric;
  v_was_started boolean;
  v_revenue public.store_revenues;
begin
  if p_amount is null or p_amount <= 0 then
    raise exception 'A receita da loja tem de ser positiva.' using errcode = 'P0001';
  end if;
  if length(v_currency) < 2 then
    raise exception 'Moeda da receita inválida.' using errcode = 'P0001';
  end if;

  select * into v_store from public.stores where id = p_store_id for update;
  if v_store.id is null then
    raise exception 'Loja não encontrada.' using errcode = 'P0001';
  end if;

  select * into v_settings from public.finance_settings where id = 1;
  v_declaration := round(p_amount * v_settings.store_vault_declaration_pct / 100, 2);
  v_clients := round(p_amount * v_settings.store_vault_clients_pct / 100, 2);
  v_profit := round(p_amount - v_declaration - v_clients, 2);

  insert into public.store_revenues
    (store_id, source_type, source_id, amount, currency, amount_usd,
     declaration_amount, clients_amount, profit_amount, created_by)
  values
    (p_store_id, p_source_type, p_source_id, round(p_amount, 2), v_currency,
     round(public._amount_to_usd(p_amount, v_currency), 4),
     v_declaration, v_clients, v_profit, p_created_by)
  on conflict (source_type, source_id) do nothing
  returning * into v_revenue;

  if v_revenue.id is null then
    return jsonb_build_object('duplicate', true);
  end if;

  if v_declaration > 0 then
    perform public._post_store_vault_entry(
      p_store_id, 'declaration', 'credit', v_declaration, v_currency,
      p_source_type, p_source_id,
      'Reserva de declaração: ' || p_source_type, p_created_by
    );
  end if;
  if v_clients > 0 then
    perform public._post_store_vault_entry(
      p_store_id, 'clients', 'credit', v_clients, v_currency,
      p_source_type, p_source_id,
      'Fundo de clientes: ' || p_source_type, p_created_by
    );
  end if;
  if v_profit > 0 then
    perform public._post_store_vault_entry(
      p_store_id, 'profit', 'credit', v_profit, v_currency,
      p_source_type, p_source_id,
      'Lucro da loja: ' || p_source_type, p_created_by
    );
  end if;

  update public.stores
  set gross_revenue_usd = gross_revenue_usd + v_revenue.amount_usd
  where id = p_store_id;

  v_was_started := v_store.declaration_started_at is not null;
  perform public._maybe_start_store_declaration(p_store_id);
  if v_was_started then
    perform public._create_store_declaration(
      p_store_id, v_declaration, v_currency, p_source_type, p_source_id
    );
  end if;

  return to_jsonb(v_revenue);
end;
$$;

revoke all on function public._record_store_revenue(uuid, text, uuid, numeric, text, uuid) from public;

create or replace function public.admin_pay_store_declaration(
  p_declaration_id uuid,
  p_reference text,
  p_paid_on date default current_date
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_decl public.store_declarations;
  v_balance numeric;
  v_revenue_id uuid;
begin
  if not public.can_finance(auth.uid()) then
    raise exception 'Sem permissão financeira.' using errcode = '42501';
  end if;
  if length(trim(coalesce(p_reference, ''))) < 3 then
    raise exception 'Indique a referência da declaração.' using errcode = 'P0001';
  end if;
  select * into v_decl from public.store_declarations where id = p_declaration_id for update;
  if v_decl.id is null then
    raise exception 'Declaração não encontrada.' using errcode = 'P0001';
  end if;
  if v_decl.status <> 'pending' then
    raise exception 'Esta declaração já foi decidida.' using errcode = 'P0001';
  end if;
  v_balance := public._store_vault_balance(v_decl.store_id, 'declaration', v_decl.currency);
  if v_balance < v_decl.amount then
    raise exception 'Cofre de declaração insuficiente. Disponível: %.', v_balance using errcode = 'P0001';
  end if;

  perform public._post_store_vault_entry(
    v_decl.store_id, 'declaration', 'debit', v_decl.amount, v_decl.currency,
    'store_declaration', v_decl.id, 'Declaração paga à plataforma', auth.uid()
  );
  update public.store_declarations
  set status = 'paid',
      reference = trim(p_reference),
      paid_on = coalesce(p_paid_on, current_date),
      paid_at = now(),
      paid_by = auth.uid()
  where id = p_declaration_id;

  perform public._post_financial_transaction(
    'store_declaration', 'store_declarations', v_decl.id,
    'Declaração da loja: ' || trim(p_reference), v_decl.currency,
    'store_declaration:' || v_decl.id::text,
    'platform_profit', 'platform_revenue', v_decl.amount
  );

  insert into public.company_revenues
    (company_name, amount, currency, amount_usd, reference, received_on, notes, created_by, source_type, source_id)
  values
    ('Declaração de loja', v_decl.amount, v_decl.currency, v_decl.amount_usd,
     trim(p_reference), coalesce(p_paid_on, current_date),
     'Declaração de 15% após 420% da assinatura.', auth.uid(),
     'store_declaration', v_decl.id)
  returning id into v_revenue_id;

  perform public.write_audit(
    'store.declaration_paid', 'store_declarations', v_decl.id,
    trim(p_reference), null,
    jsonb_build_object('store_id', v_decl.store_id, 'amount', v_decl.amount,
      'currency', v_decl.currency, 'revenue_id', v_revenue_id)
  );

  return jsonb_build_object('declaration_id', v_decl.id, 'status', 'paid');
end;
$$;

grant execute on function public.admin_pay_store_declaration(uuid, text, date) to authenticated;

create or replace function public.admin_store_declarations(p_status text default null)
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
      'id', d.id,
      'store_id', d.store_id,
      'store_name', s.name,
      'country', s.country,
      'amount', d.amount,
      'currency', d.currency,
      'amount_usd', d.amount_usd,
      'status', d.status,
      'source_type', d.source_type,
      'source_id', d.source_id,
      'due_date', d.due_date,
      'reference', d.reference,
      'paid_on', d.paid_on,
      'paid_at', d.paid_at,
      'created_at', d.created_at
    ) order by d.created_at desc)
    from public.store_declarations d
    join public.stores s on s.id = d.store_id
    where p_status is null or d.status = p_status
  ), '[]'::jsonb);
end;
$$;

grant execute on function public.admin_store_declarations(text) to authenticated;

create or replace function public.admin_fund_store_clients(
  p_store_id uuid,
  p_amount numeric,
  p_currency text,
  p_reference text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_store public.stores;
  v_currency text := upper(trim(coalesce(p_currency, '')));
  v_id uuid;
begin
  if not public.can_finance(auth.uid()) then
    raise exception 'Sem permissão financeira.' using errcode = '42501';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'Indique um valor positivo.' using errcode = 'P0001';
  end if;
  if length(v_currency) < 2 then
    raise exception 'Indique a moeda.' using errcode = 'P0001';
  end if;
  if length(trim(coalesce(p_reference, ''))) < 3 then
    raise exception 'Indique a referência do fundo.' using errcode = 'P0001';
  end if;
  select * into v_store from public.stores where id = p_store_id;
  if v_store.id is null then
    raise exception 'Loja não encontrada.' using errcode = 'P0001';
  end if;
  if not v_store.is_house then
    raise exception 'O fundo de clientes só pode ser injetado numa loja do admin.' using errcode = 'P0001';
  end if;

  insert into public.capital_contributions
    (amount, currency, reference, notes, created_by, store_id)
  values
    (round(p_amount, 2), v_currency, trim(p_reference),
     'Fundo de clientes da loja do admin.', auth.uid(), p_store_id)
  returning id into v_id;

  perform public._post_store_vault_entry(
    p_store_id, 'clients', 'credit', round(p_amount, 2), v_currency,
    'platform_capital', v_id, 'Fundo de clientes da loja do admin', auth.uid()
  );

  perform public._post_financial_transaction(
    'capital_contribution', 'capital_contributions', v_id,
    'Fundo de clientes da loja: ' || trim(p_reference), v_currency,
    'store_capital:' || v_id::text,
    'platform_profit', 'owner_capital', round(p_amount, 2)
  );

  perform public.write_audit(
    'store.admin_clients_funded', 'stores', p_store_id, trim(p_reference), null,
    jsonb_build_object('amount', round(p_amount, 2), 'currency', v_currency,
      'capital_contribution', v_id)
  );

  return jsonb_build_object('store_id', p_store_id, 'amount', round(p_amount, 2),
    'currency', v_currency, 'contribution_id', v_id);
end;
$$;

grant execute on function public.admin_fund_store_clients(uuid, numeric, text, text) to authenticated;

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
  v_proof_path text := trim(coalesce(p_proof_path, ''));
begin
  if v_user is null then
    raise exception 'Sessão necessária.' using errcode = '42501';
  end if;
  select * into v_store from public.stores where id = p_store_id and status = 'active';
  if v_store.id is null then
    raise exception 'Loja indisponível.' using errcode = 'P0001';
  end if;
  if public.is_store_member(p_store_id, v_user) then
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
    if v_ad.status <> 'active' then
      raise exception 'O anúncio escolhido tem de estar ativo.' using errcode = 'P0001';
    end if;
  end if;
  if length(trim(coalesce(p_reference, ''))) < 4 then
    raise exception 'Indique a referência da transferência.' using errcode = 'P0001';
  end if;
  if p_paid_on is null or p_paid_on > current_date then
    raise exception 'Indique uma data de transferência válida.' using errcode = 'P0001';
  end if;
  if v_proof_path = '' then
    raise exception 'Anexe o comprovativo.' using errcode = 'P0001';
  end if;
  if split_part(v_proof_path, '/', 1) <> v_user::text then
    raise exception 'O comprovativo não pertence ao comprador.' using errcode = 'P0001';
  end if;
  if not exists (
    select 1 from storage.objects o
    where o.bucket_id = 'package-proofs' and o.name = v_proof_path
  ) then
    raise exception 'O comprovativo não foi encontrado no armazenamento.' using errcode = 'P0001';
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
     views_total, views_daily, duration_days, commission_pct)
  values
    (v_user, p_store_id, p_package_id, p_ad_id, coalesce(v_profile.full_name, ''),
     v_store.name, v_store.slug, v_package.name, v_package.code,
     v_offer.resale_amount, v_offer.currency, 'proof_submitted',
     trim(p_reference), p_paid_on, v_proof_path, v_account.bank_name,
     v_account.account_holder, v_account.account_number, v_package.total_views,
     v_package.daily_views, v_package.duration_days, coalesce(v_offer.commission_pct, 0))
  returning * into v_purchase;

  perform public.write_audit(
    'package.purchase_submitted', 'package_purchases', v_purchase.id,
    trim(p_reference), null, to_jsonb(v_purchase)
  );
  return to_jsonb(v_purchase);
end;
$$;

grant execute on function public.purchase_package_v2(uuid, uuid, text, date, text, uuid) to authenticated;

create or replace function public.review_package_purchase(
  p_purchase_id uuid,
  p_decision text,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_purchase public.package_purchases;
  v_before jsonb;
begin
  if p_decision not in ('confirmed', 'rejected') then
    raise exception 'Decisão inválida.' using errcode = 'P0001';
  end if;
  select * into v_purchase from public.package_purchases where id = p_purchase_id for update;
  if v_purchase.id is null then
    raise exception 'Compra não encontrada.' using errcode = 'P0001';
  end if;
  if not (public.is_store_member(v_purchase.store_id, auth.uid()) or public.can_finance(auth.uid())) then
    raise exception 'Sem permissão para validar esta compra.' using errcode = '42501';
  end if;
  if v_purchase.buyer_id = auth.uid() then
    raise exception 'Não pode validar a sua própria compra.' using errcode = 'P0001';
  end if;
  if v_purchase.status not in ('requested', 'proof_submitted') then
    raise exception 'Esta compra já foi decidida.' using errcode = 'P0001';
  end if;
  if p_decision = 'confirmed' then
    if v_purchase.status <> 'proof_submitted' then
      raise exception 'A compra ainda não tem comprovativo submetido.' using errcode = 'P0001';
    end if;
    if v_purchase.proof_path is null then
      raise exception 'O comprovativo não está disponível para validação.' using errcode = 'P0001';
    end if;
    if v_purchase.proof_path not like 'purged:%' and not exists (
      select 1 from storage.objects o
      where o.bucket_id = 'package-proofs' and o.name = v_purchase.proof_path
    ) then
      raise exception 'O comprovativo não foi encontrado no armazenamento.' using errcode = 'P0001';
    end if;
  end if;
  if p_decision = 'rejected' and length(trim(coalesce(p_reason, ''))) < 3 then
    raise exception 'Indique o motivo da rejeição.' using errcode = 'P0001';
  end if;

  v_before := to_jsonb(v_purchase);
  update public.package_purchases
  set status = p_decision,
      review_reason = case when p_decision = 'rejected' then trim(p_reason) else null end,
      reviewed_by = auth.uid(),
      reviewed_at = now(),
      views_remaining = case when p_decision = 'confirmed' then views_total else views_remaining end,
      starts_at = case when p_decision = 'confirmed' then now() else starts_at end,
      expires_at = case
        when p_decision = 'confirmed' then now() + make_interval(days => duration_days)
        else expires_at
      end
  where id = p_purchase_id
  returning * into v_purchase;

  if p_decision = 'confirmed' then
    perform public._record_store_revenue(
      v_purchase.store_id, 'viewer_package', v_purchase.id,
      v_purchase.amount, v_purchase.currency, auth.uid()
    );
  end if;

  perform public.write_audit(
    'package.purchase_' || p_decision, 'package_purchases', v_purchase.id,
    trim(coalesce(p_reason, '')), v_before, to_jsonb(v_purchase)
  );
  return to_jsonb(v_purchase);
end;
$$;

grant execute on function public.review_package_purchase(uuid, text, text) to authenticated;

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
  v_amount numeric;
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
    perform public._record_store_revenue(
      v_purchase.store_id, 'participation', v_purchase.id,
      v_amount, v_purchase.local_currency, auth.uid()
    );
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

create or replace function public.manager_review_external_payment(
  p_request_id uuid,
  p_decision text,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_request public.external_ad_requests;
begin
  if auth.uid() is null then
    raise exception 'Sessão necessária.' using errcode = '42501';
  end if;
  if p_decision not in ('confirmed', 'rejected') then
    raise exception 'Decisão inválida.' using errcode = 'P0001';
  end if;
  select * into v_request from public.external_ad_requests where id = p_request_id for update;
  if v_request.id is null then
    raise exception 'Pedido não encontrado.' using errcode = 'P0001';
  end if;
  if not public.is_store_member(v_request.manager_store_id, auth.uid()) then
    raise exception 'Sem permissão para este pedido.' using errcode = '42501';
  end if;
  if v_request.payment_status <> 'declared' then
    raise exception 'O pagamento não está pendente de confirmação.' using errcode = 'P0001';
  end if;
  if p_decision = 'confirmed' and (
    v_request.proof_path is null or not exists (
      select 1 from storage.objects o
      where o.bucket_id = 'external-ad-proofs' and o.name = v_request.proof_path
    )
  ) then
    raise exception 'O comprovativo não foi encontrado no armazenamento.' using errcode = 'P0001';
  end if;
  if p_decision = 'rejected' and length(trim(coalesce(p_reason, ''))) < 3 then
    raise exception 'Indique o motivo da rejeição.' using errcode = 'P0001';
  end if;

  if p_decision = 'confirmed' then
    update public.external_ad_requests
    set payment_status = 'confirmed',
        manager_confirmed_at = now(),
        manager_rejection_reason = null
    where id = p_request_id;
    perform public._record_store_revenue(
      v_request.manager_store_id, 'external_ad', v_request.id,
      v_request.amount, v_request.currency, auth.uid()
    );
  else
    update public.external_ad_requests
    set payment_status = 'rejected',
        ad_status = 'rejected',
        manager_rejected_at = now(),
        manager_rejection_reason = trim(p_reason)
    where id = p_request_id;
    if v_request.ad_id is not null then
      update public.ads
      set status = 'paused',
          rejection_reason = 'Pagamento externo rejeitado pelo gestor: ' || trim(p_reason)
      where id = v_request.ad_id;
    end if;
  end if;

  perform public.write_audit(
    'external_ad.payment_' || p_decision, 'external_ad_requests', p_request_id,
    trim(coalesce(p_reason, 'Pagamento externo confirmado.')),
    jsonb_build_object('payment_status', v_request.payment_status),
    jsonb_build_object('payment_status', p_decision)
  );
end;
$$;

grant execute on function public.manager_review_external_payment(uuid, text, text) to authenticated;

create or replace function public._settle_completed_distribution(p_distribution_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_distribution public.ad_distributions;
  v_ad_title text;
  v_task_type text;
  v_task_reward_usd numeric;
  v_store public.stores;
  v_package_purchase public.package_purchases;
  v_payer_store_id uuid;
  v_profile public.profiles;
  v_settings public.finance_settings;
  v_earning_id uuid;
  v_reward_amount numeric;
  v_balance numeric;
begin
  select d.* into v_distribution
  from public.ad_distributions d
  where d.id = p_distribution_id;
  if v_distribution.id is null then
    return;
  end if;
  select a.title, a.task_type, a.task_reward_usd
    into v_ad_title, v_task_type, v_task_reward_usd
  from public.ads a
  where a.id = v_distribution.ad_id;
  if coalesce(v_task_type, 'view') <> 'view' then
    return;
  end if;
  v_payer_store_id := v_distribution.store_id;
  if v_distribution.package_purchase_id is not null then
    select * into v_package_purchase
    from public.package_purchases
    where id = v_distribution.package_purchase_id;
    if v_package_purchase.id is not null then
      v_payer_store_id := v_package_purchase.store_id;
    end if;
  end if;

  select * into v_store from public.stores where id = v_payer_store_id;
  if v_store.id is null then
    return;
  end if;
  select * into v_settings from public.finance_settings where id = 1;
  if not coalesce(v_settings.auto_reward_enabled, false) then
    return;
  end if;

  select * into v_profile
  from public.profiles
  where id = v_distribution.user_id
     or (v_distribution.user_id is null and viewer_ref = v_distribution.viewer_ref)
  order by case when id = v_distribution.user_id then 0 else 1 end
  limit 1;
  if v_profile.id is null then
    return;
  end if;

  v_reward_amount := round(
    coalesce(v_task_reward_usd, v_settings.reward_per_complete_usd)
      * public._units_per_usd(v_profile.currency),
    2
  );
  if v_reward_amount <= 0 then
    return;
  end if;

  v_balance := public._store_vault_balance(v_store.id, 'clients', v_profile.currency);
  if v_balance < v_reward_amount then
    raise exception 'Cofre de clientes da loja insuficiente. Disponível: % %.',
      v_balance, v_profile.currency using errcode = 'P0001';
  end if;

  insert into public.user_earnings
    (user_id, amount, currency, status, source_type, source_id, store_id,
     description, approved_at)
  values
    (v_profile.id, v_reward_amount, v_profile.currency, 'approved', 'distribution',
     p_distribution_id, v_store.id, 'Visualização concluída: ' || v_ad_title, now())
  on conflict do nothing
  returning id into v_earning_id;
  if v_earning_id is null then
    return;
  end if;

  perform public._post_store_vault_entry(
    v_store.id, 'clients', 'debit', v_reward_amount, v_profile.currency,
    'distribution', p_distribution_id,
    'Recompensa de visualização: ' || v_ad_title, null
  );

  perform public._post_financial_transaction(
    'user_earning', 'user_earnings', v_earning_id,
    'Visualização concluída: ' || v_ad_title, v_profile.currency,
    'distribution:' || p_distribution_id::text || ':earning',
    'platform_expense', 'user_wallet_liability', v_reward_amount
  );

  perform public.write_audit(
    'wallet.earning_auto_created', 'user_earnings', v_earning_id,
    'Visualização concluída', null,
    jsonb_build_object(
      'user_id', v_profile.id,
      'store_id', v_store.id,
      'distribution_id', p_distribution_id,
      'amount', v_reward_amount,
      'currency', v_profile.currency
    )
  );
end;
$$;

revoke all on function public._settle_completed_distribution(uuid) from public;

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
    (owner_id, name, slug, description, country, status, ad_limit, plan_code,
     daily_start_cap, is_house, subscription_amount_usd)
  values
    (v_user, trim(p_name), v_slug, trim(p_description),
     coalesce(nullif(trim(p_country), ''), 'Angola'), 'active', 100, null,
     100000, true, 25)
  returning * into v_store;

  insert into public.store_members (store_id, user_id, role)
  values (v_store.id, v_user, 'owner')
  on conflict do nothing;

  insert into public.store_join_payments
    (store_id, requested_by, amount_usd, currency, reference, paid_on, status, reviewed_by, reviewed_at)
  values
    (v_store.id, v_user, 25, 'USD', 'HOUSE-' || upper(substr(v_store.id::text, 1, 8)),
     current_date, 'confirmed', v_user, now())
  on conflict (store_id) do nothing;

  perform public.write_audit(
    'store.house_created', 'stores', v_store.id, null, null,
    jsonb_build_object('name', v_store.name, 'subscription_usd', 25)
  );
  return public._store_json(v_store.id);
end;
$$;

grant execute on function public.admin_create_house_store(text, text, text) to authenticated;

create or replace function public.store_finance(p_store_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_store public.stores;
begin
  if not (public.is_store_member(p_store_id, auth.uid()) or public.can_finance(auth.uid())) then
    raise exception 'Sem permissão para esta loja.' using errcode = '42501';
  end if;
  select * into v_store from public.stores where id = p_store_id;
  if v_store.id is null then
    raise exception 'Loja não encontrada.' using errcode = 'P0001';
  end if;

  return jsonb_build_object(
    'store_id', v_store.id,
    'store_name', v_store.name,
    'status', v_store.status::text,
    'sales', coalesce((
      select jsonb_agg(jsonb_build_object(
        'currency', x.currency,
        'confirmed_total', x.confirmed_total,
        'confirmed_count', x.confirmed_count
      ) order by x.currency)
      from (
        select currency, sum(amount) as confirmed_total, count(*) as confirmed_count
        from public.store_sales
        where store_id = v_store.id and status = 'confirmed'
        group by currency
      ) x
    ), '[]'::jsonb),
    'subscriptions', jsonb_build_object(
      'confirmed_count', (
        select count(*) from public.store_join_payments
        where store_id = v_store.id and status = 'confirmed'
      ),
      'confirmed_usd', (
        select coalesce(sum(amount_usd), 0) from public.store_join_payments
        where store_id = v_store.id and status = 'confirmed'
      ),
      'payments', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', j.id,
          'amount_usd', j.amount_usd,
          'currency', j.currency,
          'reference', j.reference,
          'paid_on', j.paid_on,
          'status', j.status::text,
          'period_start', j.period_start,
          'period_end', j.period_end,
          'created_at', j.created_at
        ) order by j.created_at desc)
        from public.store_join_payments j
        where j.store_id = v_store.id
      ), '[]'::jsonb)
    ),
    'revenue', jsonb_build_object(
      'gross_usd', v_store.gross_revenue_usd,
      'subscription_usd', public._store_subscription_amount_usd(v_store.id),
      'threshold_usd', round(public._store_subscription_amount_usd(v_store.id)
        * (select store_declaration_threshold_pct from public.finance_settings where id = 1) / 100, 2),
      'declaration_started_at', v_store.declaration_started_at,
      'bonus_applied', v_store.declaration_bonus_applied,
      'ad_limit', v_store.ad_limit,
      'daily_start_cap', v_store.daily_start_cap
    ),
    'vaults', public.store_vault_summary(v_store.id),
    'declarations', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', d.id,
        'amount', d.amount,
        'currency', d.currency,
        'amount_usd', d.amount_usd,
        'status', d.status,
        'source_type', d.source_type,
        'source_id', d.source_id,
        'due_date', d.due_date,
        'reference', d.reference,
        'paid_on', d.paid_on,
        'paid_at', d.paid_at,
        'created_at', d.created_at
      ) order by d.created_at desc)
      from public.store_declarations d
      where d.store_id = v_store.id
    ), '[]'::jsonb),
    'obligations', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', o.id,
        'store_id', o.store_id,
        'store_name', v_store.name,
        'kind', o.kind,
        'amount', o.amount,
        'currency', o.currency,
        'status', o.status,
        'due_date', o.due_date,
        'description', o.description,
        'payment_reference', o.payment_reference,
        'created_at', o.created_at,
        'paid_at', o.paid_at
      ) order by o.created_at desc)
      from public.store_financial_obligations o
      where o.store_id = v_store.id
    ), '[]'::jsonb)
  );
end;
$$;

grant execute on function public.store_finance(uuid) to authenticated;

create or replace function public.admin_package_finance_report(
  p_from date default null,
  p_to date default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.can_finance(auth.uid()) then
    raise exception 'Sem permissão financeira.' using errcode = '42501';
  end if;
  if p_from is not null and p_to is not null and p_from > p_to then
    raise exception 'O início do período não pode ser posterior ao fim.' using errcode = 'P0001';
  end if;

  return (
    with base as (
      select
        pp.id,
        pp.store_id,
        pp.store_name,
        pp.package_id,
        pp.package_code,
        pp.package_name,
        pp.amount,
        pp.currency,
        coalesce(pp.reviewed_at, pp.created_at)::date as day,
        round(public._amount_to_usd(pp.amount, pp.currency), 2) as gross_usd,
        coalesce((
          select sum(d.amount) from public.store_declarations d
          where d.source_type = 'viewer_package' and d.source_id = pp.id
        ), 0) as platform,
        coalesce((
          select sum(d.amount) from public.store_declarations d
          where d.source_type = 'viewer_package' and d.source_id = pp.id and d.status = 'paid'
        ), 0) as received,
        coalesce((
          select sum(d.amount) from public.store_declarations d
          where d.source_type = 'viewer_package' and d.source_id = pp.id and d.status = 'pending'
        ), 0) as pending
      from public.package_purchases pp
      where pp.status = 'confirmed'
        and (p_from is null or coalesce(pp.reviewed_at, pp.created_at)::date >= p_from)
        and (p_to is null or coalesce(pp.reviewed_at, pp.created_at)::date <= p_to)
    ), enriched as (
      select *,
        amount as commission,
        platform as recognized,
        round(public._amount_to_usd(platform, currency), 2) as platform_usd,
        round(public._amount_to_usd(received, currency), 2) as received_usd
      from base
    )
    select jsonb_build_object(
      'period', jsonb_build_object('from', p_from, 'to', p_to),
      'totals', (
        select jsonb_build_object(
          'sales_count', count(*),
          'gross_usd', coalesce(round(sum(gross_usd), 2), 0),
          'commission_usd', coalesce(round(sum(gross_usd), 2), 0),
          'revenue_recognized_usd', coalesce(round(sum(platform_usd), 2), 0),
          'revenue_received_usd', coalesce(round(sum(received_usd), 2), 0),
          'pending_usd', coalesce(round(sum(public._amount_to_usd(pending, currency)), 2), 0)
        ) from enriched
      ),
      'by_currency', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'currency', currency, 'sales_count', sales_count, 'gross', gross,
          'commission', commission, 'platform', platform, 'recognized', recognized,
          'received', received, 'pending', pending, 'gross_usd', gross_usd,
          'revenue_usd', revenue_usd, 'received_usd', received_usd
        ) order by currency), '[]'::jsonb)
        from (
          select currency, count(*)::int as sales_count, round(sum(amount), 2) as gross,
            round(sum(commission), 2) as commission, round(sum(platform), 2) as platform,
            round(sum(recognized), 2) as recognized, round(sum(received), 2) as received,
            round(sum(pending), 2) as pending, round(sum(gross_usd), 2) as gross_usd,
            round(sum(platform_usd), 2) as revenue_usd, round(sum(received_usd), 2) as received_usd
          from enriched group by currency
        ) x
      ),
      'by_store', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'store_id', store_id, 'store_name', store_name, 'currency', currency,
          'sales_count', sales_count, 'gross', gross, 'commission', commission,
          'platform', platform, 'recognized', recognized, 'received', received,
          'pending', pending, 'gross_usd', gross_usd, 'revenue_usd', revenue_usd,
          'received_usd', received_usd
        ) order by store_name, currency), '[]'::jsonb)
        from (
          select store_id, store_name, currency, count(*)::int as sales_count,
            round(sum(amount), 2) as gross, round(sum(commission), 2) as commission,
            round(sum(platform), 2) as platform, round(sum(recognized), 2) as recognized,
            round(sum(received), 2) as received, round(sum(pending), 2) as pending,
            round(sum(gross_usd), 2) as gross_usd, round(sum(platform_usd), 2) as revenue_usd,
            round(sum(received_usd), 2) as received_usd
          from enriched group by store_id, store_name, currency
        ) x
      ),
      'by_package', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'package_id', package_id, 'package_code', package_code, 'package_name', package_name,
          'currency', currency, 'sales_count', sales_count, 'gross', gross,
          'commission', commission, 'platform', platform, 'recognized', recognized,
          'received', received, 'pending', pending, 'gross_usd', gross_usd,
          'revenue_usd', revenue_usd, 'received_usd', received_usd
        ) order by package_name, currency), '[]'::jsonb)
        from (
          select package_id, package_code, package_name, currency, count(*)::int as sales_count,
            round(sum(amount), 2) as gross, round(sum(commission), 2) as commission,
            round(sum(platform), 2) as platform, round(sum(recognized), 2) as recognized,
            round(sum(received), 2) as received, round(sum(pending), 2) as pending,
            round(sum(gross_usd), 2) as gross_usd, round(sum(platform_usd), 2) as revenue_usd,
            round(sum(received_usd), 2) as received_usd
          from enriched group by package_id, package_code, package_name, currency
        ) x
      ),
      'by_day', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'day', day, 'sales_count', sales_count, 'gross_usd', gross_usd,
          'revenue_usd', revenue_usd, 'commission_usd', commission_usd,
          'received_usd', received_usd
        ) order by day), '[]'::jsonb)
        from (
          select day, count(*)::int as sales_count, round(sum(gross_usd), 2) as gross_usd,
            round(sum(platform_usd), 2) as revenue_usd,
            round(sum(gross_usd), 2) as commission_usd,
            round(sum(received_usd), 2) as received_usd
          from enriched group by day
        ) x
      )
    )
  );
end;
$$;

grant execute on function public.admin_package_finance_report(date, date) to authenticated;

notify pgrst, 'reload schema';
