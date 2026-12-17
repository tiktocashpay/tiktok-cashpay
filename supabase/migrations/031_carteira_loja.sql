-- TikTok CashPay — 031 — Carteira da loja e comissão de pacotes
-- A comissão da loja na venda de um pacote entra na carteira do proprietário.
-- O proprietário da loja pode pedir levantamento desse saldo.

alter table public.user_earnings
  add column if not exists store_id uuid references public.stores (id) on delete set null;

create index if not exists user_earnings_store_idx
  on public.user_earnings (store_id, created_at desc);

create or replace function public.my_wallet()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles;
  v_settings public.finance_settings;
begin
  if v_uid is null then
    raise exception 'Sessão necessária.' using errcode = '42501';
  end if;

  select * into v_profile from public.profiles where id = v_uid;
  if v_profile.id is null then
    raise exception 'Perfil não encontrado.' using errcode = 'P0001';
  end if;
  select * into v_settings from public.finance_settings where id = 1;

  return jsonb_build_object(
    'currency', v_profile.currency,
    'limit_usd', v_settings.withdrawal_limit_usd,
    'fee_pct', v_settings.withdrawal_fee_pct,
    'sla_hours', v_settings.withdrawal_sla_hours,
    'units_per_usd', public._units_per_usd(v_profile.currency),
    'can_request', not public.can_finance(v_uid),
    'balance', public._user_wallet_balance(v_uid),
    'earnings', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', e.id,
        'amount', e.amount,
        'currency', e.currency,
        'status', e.status,
        'description', e.description,
        'source_type', e.source_type,
        'store_id', e.store_id,
        'store_name', (select s.name from public.stores s where s.id = e.store_id),
        'created_at', e.created_at
      ) order by e.created_at desc)
      from public.user_earnings e
      where e.user_id = v_uid
    ), '[]'::jsonb),
    'withdrawals', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', w.id,
        'amount', w.amount,
        'currency', w.currency,
        'amount_usd', w.amount_usd,
        'fee_amount', w.fee_amount,
        'status', w.status,
        'payout_method', w.payout_method,
        'payout_details', w.payout_details,
        'requested_at', w.requested_at,
        'due_at', w.due_at,
        'paid_at', w.paid_at,
        'payment_reference', w.payment_reference,
        'decision_reason', w.decision_reason
      ) order by w.created_at desc)
      from public.user_withdrawals w
      where w.user_id = v_uid
    ), '[]'::jsonb)
  );
end;
$$;

grant execute on function public.my_wallet() to authenticated;

create or replace function public.request_user_withdrawal(
  p_amount numeric,
  p_method text,
  p_details text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles;
  v_settings public.finance_settings;
  v_balance jsonb;
  v_amount_usd numeric;
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'Sessão necessária.' using errcode = '42501';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'Indique um valor positivo.' using errcode = 'P0001';
  end if;
  if length(trim(coalesce(p_method, ''))) < 3 then
    raise exception 'Indique o método de pagamento.' using errcode = 'P0001';
  end if;
  if length(trim(coalesce(p_details, ''))) < 5 then
    raise exception 'Indique os dados de pagamento.' using errcode = 'P0001';
  end if;

  select * into v_profile from public.profiles where id = v_uid for update;
  if v_profile.id is null then
    raise exception 'Perfil não encontrado.' using errcode = 'P0001';
  end if;
  if public.can_finance(v_uid) then
    raise exception 'Contas de administração e financeiro não podem pedir levantamento.' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.user_withdrawals
    where user_id = v_uid and status in ('requested', 'under_review', 'approved')
  ) then
    raise exception 'Já existe um levantamento em processamento.' using errcode = 'P0001';
  end if;

  select * into v_settings from public.finance_settings where id = 1;
  v_amount_usd := public._amount_to_usd(p_amount, v_profile.currency);
  if v_amount_usd > v_settings.withdrawal_limit_usd then
    raise exception 'O limite por levantamento é de % USD.', v_settings.withdrawal_limit_usd using errcode = 'P0001';
  end if;

  v_balance := public._user_wallet_balance(v_uid);
  if p_amount > coalesce((v_balance ->> 'available')::numeric, 0) then
    raise exception 'Saldo disponível insuficiente.' using errcode = 'P0001';
  end if;

  insert into public.user_withdrawals
    (user_id, amount, currency, amount_usd, fee_amount, status, payout_method, payout_details, due_at)
  values
    (v_uid, p_amount, v_profile.currency, v_amount_usd, 0, 'requested',
     trim(p_method), trim(p_details),
     now() + make_interval(hours => v_settings.withdrawal_sla_hours))
  returning id into v_id;

  perform public.write_audit(
    'wallet.withdrawal_requested',
    'user_withdrawals',
    v_id,
    'Pedido de levantamento',
    null,
    jsonb_build_object('amount', p_amount, 'currency', v_profile.currency, 'amount_usd', v_amount_usd)
  );
  return v_id;
end;
$$;

grant execute on function public.request_user_withdrawal(numeric, text, text) to authenticated;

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

  if p_decision = 'confirmed' then
    select * into v_offer
    from public.store_package_offers
    where store_id = v_purchase.store_id and package_id = v_purchase.package_id;

    select p.* into v_owner
    from public.profiles p
    join public.stores s on s.owner_id = p.id
    where s.id = v_purchase.store_id;

    v_earning := round(v_purchase.amount * coalesce(v_offer.commission_pct, 0) / 100, 2);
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
  end if;

  perform public.write_audit(
    'package.purchase_' || p_decision, 'package_purchases', v_purchase.id,
    trim(coalesce(p_reason, '')), v_before, to_jsonb(v_purchase)
  );
  return to_jsonb(v_purchase);
end;
$$;

grant execute on function public.review_package_purchase(uuid, text, text) to authenticated;
