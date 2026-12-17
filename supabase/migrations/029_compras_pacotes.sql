-- TikTok CashPay — 029 — Compra de pacotes de anúncios
-- O utilizador compra uma oferta de revenda de uma loja. O pagamento é manual:
-- referência + data + comprovativo; a loja (ou o financeiro) confirma e ativa
-- as visualizações do pacote.

create table if not exists public.package_purchases (
  id uuid primary key default gen_random_uuid(),
  buyer_id uuid not null references public.profiles (id) on delete restrict,
  store_id uuid not null references public.stores (id) on delete restrict,
  package_id uuid not null references public.ad_packages (id) on delete restrict,
  buyer_name text not null default '',
  store_name text not null default '',
  store_slug text not null default '',
  package_name text not null default '',
  package_code text not null default '',
  amount numeric(14, 2) not null check (amount > 0),
  currency text not null,
  status text not null default 'requested'
    check (status in ('requested', 'proof_submitted', 'confirmed', 'rejected', 'cancelled', 'expired')),
  reference text not null default '',
  paid_on date,
  proof_path text,
  payment_bank_name text,
  payment_account_holder text,
  payment_account_number text,
  views_total integer not null default 0 check (views_total >= 0),
  views_daily integer not null default 0 check (views_daily >= 0),
  views_remaining integer not null default 0 check (views_remaining >= 0),
  duration_days integer not null default 7 check (duration_days between 1 and 365),
  starts_at timestamptz,
  expires_at timestamptz,
  review_reason text,
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists package_purchases_buyer_idx
  on public.package_purchases (buyer_id, created_at desc);
create index if not exists package_purchases_store_idx
  on public.package_purchases (store_id, created_at desc);
create index if not exists package_purchases_status_idx
  on public.package_purchases (status, created_at desc);

drop trigger if exists set_updated_at on public.package_purchases;
create trigger set_updated_at
  before update on public.package_purchases
  for each row execute function public.set_updated_at();

alter table public.package_purchases enable row level security;

drop policy if exists package_purchases_select_buyer on public.package_purchases;
create policy package_purchases_select_buyer on public.package_purchases
  for select to authenticated
  using (buyer_id = auth.uid());

drop policy if exists package_purchases_select_store on public.package_purchases;
create policy package_purchases_select_store on public.package_purchases
  for select to authenticated
  using (public.is_store_member(store_id, auth.uid()) or public.is_staff(auth.uid()));

revoke insert, update, delete on public.package_purchases from anon, authenticated;
grant select on public.package_purchases to authenticated;

-- Comprovativos --------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'package-proofs', 'package-proofs', false, 5242880,
  array['application/pdf', 'image/jpeg', 'image/png']
)
on conflict (id) do nothing;

drop policy if exists package_proofs_insert_buyer on storage.objects;
create policy package_proofs_insert_buyer on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'package-proofs'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists package_proofs_select_buyer on storage.objects;
create policy package_proofs_select_buyer on storage.objects
  for select to authenticated
  using (
    bucket_id = 'package-proofs'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or public.is_staff(auth.uid())
      or exists (
        select 1 from public.package_purchases p
        where p.proof_path = storage.objects.name
          and public.is_store_member(p.store_id, auth.uid())
      )
    )
  );

-- Conta de pagamento pública da loja -----------------------------------------

create or replace function public.public_store_payment_account(p_store_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select to_jsonb(a)
  from public.store_payout_accounts a
  join public.stores s on s.id = a.store_id
  where a.store_id = p_store_id
    and a.status = 'verified'
    and s.status = 'active'
  limit 1;
$$;

grant execute on function public.public_store_payment_account(uuid) to authenticated;

-- Compra ---------------------------------------------------------------------

create or replace function public.purchase_package(
  p_store_id uuid,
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
  v_user uuid := auth.uid();
  v_store public.stores;
  v_package public.ad_packages;
  v_offer public.store_package_offers;
  v_account public.store_payout_accounts;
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
      and store_id = p_store_id
      and package_id = p_package_id
      and status in ('requested', 'proof_submitted')
  ) then
    raise exception 'Já tem uma compra pendente para este pacote.' using errcode = 'P0001';
  end if;

  select * into v_profile from public.profiles where id = v_user;

  insert into public.package_purchases
    (buyer_id, store_id, package_id, buyer_name, store_name, store_slug,
     package_name, package_code, amount, currency, status, reference, paid_on,
     proof_path, payment_bank_name, payment_account_holder, payment_account_number,
     views_total, views_daily, duration_days)
  values
    (v_user, p_store_id, p_package_id, coalesce(v_profile.full_name, ''),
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

grant execute on function public.purchase_package(uuid, uuid, text, date, text) to authenticated;

create or replace function public.my_package_purchases()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((
    select jsonb_agg(to_jsonb(p) order by p.created_at desc)
    from public.package_purchases p
    where p.buyer_id = auth.uid()
  ), '[]'::jsonb);
$$;

grant execute on function public.my_package_purchases() to authenticated;

create or replace function public.store_package_purchases(p_store_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not (public.is_store_member(p_store_id, auth.uid()) or public.is_staff(auth.uid())) then
    raise exception 'Sem permissão para esta loja.' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(to_jsonb(p) order by p.created_at desc)
    from public.package_purchases p
    where p.store_id = p_store_id
  ), '[]'::jsonb);
end;
$$;

grant execute on function public.store_package_purchases(uuid) to authenticated;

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
  if v_purchase.status not in ('requested', 'proof_submitted') then
    raise exception 'Esta compra já foi decidida.' using errcode = 'P0001';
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

  perform public.write_audit(
    'package.purchase_' || p_decision, 'package_purchases', v_purchase.id,
    trim(coalesce(p_reason, '')), v_before, to_jsonb(v_purchase)
  );
  return to_jsonb(v_purchase);
end;
$$;

grant execute on function public.review_package_purchase(uuid, text, text) to authenticated;
