-- 096: fecha a compra de pacotes com comprovativo real e comissão fixada.
-- A comissão da oferta é guardada na compra para que uma alteração posterior
-- da oferta não mude a receita/obrigação de compras já aceites.

alter table public.package_purchases
  add column if not exists commission_pct numeric(5, 2) not null default 0;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'package_purchases_commission_check'
  ) then
    alter table public.package_purchases
      add constraint package_purchases_commission_check
      check (commission_pct between 0 and 100);
  end if;
end
$$;

update public.package_purchases p
set commission_pct = coalesce(o.commission_pct, 0)
from public.store_package_offers o
where o.store_id = p.store_id
  and o.package_id = p.package_id
  and p.commission_pct = 0;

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
  v_offer public.store_package_offers;
  v_owner public.profiles;
  v_earning numeric(14, 2);
  v_earning_usd numeric(14, 2);
  v_earning_id uuid;
  v_store_share numeric(14, 2);
  v_platform_share numeric(14, 2);
  v_revenue_id uuid;
  v_obligation_id uuid;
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
    select * into v_offer
    from public.store_package_offers
    where store_id = v_purchase.store_id and package_id = v_purchase.package_id;

    select p.* into v_owner
    from public.profiles p
    join public.stores s on s.owner_id = p.id
    where s.id = v_purchase.store_id;

    v_earning := least(
      v_purchase.amount,
      round(v_purchase.amount * coalesce(v_purchase.commission_pct, v_offer.commission_pct, 0) / 100, 2)
    );
    v_store_share := v_earning;
    if v_earning > 0 and v_owner.id is not null then
      if v_purchase.currency <> v_owner.currency then
        v_earning_usd := public._amount_to_usd(v_earning, v_purchase.currency);
        v_earning := round(v_earning_usd * public._units_per_usd(v_owner.currency), 2);
      end if;

      insert into public.user_earnings
        (user_id, amount, currency, status, source_type, source_id, store_id,
         description, created_by, approved_by, approved_at)
      values
        (v_owner.id, v_earning, v_owner.currency, 'approved', 'package_sale',
         v_purchase.id, v_purchase.store_id,
         'Comissão da venda do pacote ' || v_purchase.package_name,
         auth.uid(), auth.uid(), now())
      returning id into v_earning_id;

      perform public._post_financial_transaction(
        'adjustment', 'user_earnings', v_earning_id,
        'Comissão de venda de pacote', v_owner.currency,
        'package_sale:' || v_earning_id::text || ':liability',
        'platform_expense', 'user_wallet_liability', v_earning
      );
    end if;

    v_platform_share := round(v_purchase.amount - coalesce(v_store_share, 0), 2);
    if v_platform_share > 0 then
      insert into public.company_revenues
        (company_name, amount, currency, amount_usd, reference, received_on, notes, created_by, source_type, source_id)
      values
        (v_purchase.store_name, v_platform_share, v_purchase.currency,
         round(public._amount_to_usd(v_platform_share, v_purchase.currency), 2),
         v_purchase.reference, current_date,
         'Receita da venda do pacote ' || v_purchase.package_name || '; obrigação criada para cobrança à loja.',
         auth.uid(), 'package_purchase', v_purchase.id)
      returning id into v_revenue_id;

      perform public._post_financial_transaction(
        'adjustment', 'company_revenues', v_revenue_id,
        'Receita de venda de pacote', v_purchase.currency,
        'package_revenue:' || v_revenue_id::text || ':profit',
        'platform_profit', 'platform_revenue', v_platform_share
      );

      insert into public.store_financial_obligations
        (store_id, kind, amount, currency, status, due_date, description, source_type, source_id, created_by)
      values
        (v_purchase.store_id, 'platform_fee', v_platform_share, v_purchase.currency, 'pending',
         current_date + coalesce((select store_obligation_due_days from public.finance_settings where id = 1), 7),
         'Comissão da plataforma na venda do pacote ' || v_purchase.package_name,
         'package_purchase', v_purchase.id, auth.uid())
      on conflict do nothing
      returning id into v_obligation_id;

      if v_obligation_id is not null then
        perform public.write_audit(
          'finance.package_revenue', 'company_revenues', v_revenue_id,
          'Receita de pacote', null,
          jsonb_build_object(
            'purchase_id', v_purchase.id,
            'store_id', v_purchase.store_id,
            'platform_share', v_platform_share,
            'currency', v_purchase.currency
          )
        );
      end if;
    end if;
  end if;

  perform public.write_audit(
    'package.purchase_' || p_decision, 'package_purchases', v_purchase.id,
    trim(coalesce(p_reason, '')), v_before, to_jsonb(v_purchase)
  );
  return to_jsonb(v_purchase);
end;
$$;

grant execute on function public.review_package_purchase(uuid, text, text) to authenticated;

notify pgrst, 'reload schema';
