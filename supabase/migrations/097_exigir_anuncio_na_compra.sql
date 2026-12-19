-- 097: exige um anúncio ativo na compra de pacotes.
-- Fecha o caso em que o comprador pagava um pacote sem destino para as views.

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
  if p_ad_id is null then
    raise exception 'Escolha um anúncio ativo para promover.' using errcode = 'P0001';
  end if;
  select * into v_ad from public.ads where id = p_ad_id;
  if v_ad.id is null or not public.is_store_member(v_ad.store_id, v_user) then
    raise exception 'O anúncio escolhido não pertence à sua loja.' using errcode = 'P0001';
  end if;
  if v_ad.status <> 'active' then
    raise exception 'O anúncio escolhido tem de estar ativo.' using errcode = 'P0001';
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

-- A assinatura antiga não permitia indicar anúncio. Fica bloqueada para que
-- nenhum cliente antigo contorne a regra; o cliente atual usa v2.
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
begin
  raise exception 'Escolha um anúncio ativo para promover.' using errcode = 'P0001';
end;
$$;

grant execute on function public.purchase_package(uuid, uuid, text, date, text) to authenticated;

notify pgrst, 'reload schema';
