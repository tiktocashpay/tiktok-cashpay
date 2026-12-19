-- 091: dados móveis no pagamento ao utilizador e ciclos aprovados.
-- Relatório de pagamentos: 5 dias. Declaração: 10 dias. Benefício: 10 dias.

alter table public.finance_settings
  alter column store_obligation_due_days set default 5;

update public.finance_settings
set store_obligation_due_days = 5
where store_obligation_due_days = 7;

alter table public.finance_settings
  alter column declaration_period_days set default 10;

update public.finance_settings
set declaration_period_days = 10
where declaration_period_days = 7;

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
      'phone', p.phone,
      'country', p.country,
      'kyc_status', p.kyc_status,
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

create or replace function public.admin_review_declaration_payment(
  p_declaration_id uuid,
  p_decision text,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_declaration public.declaration_records;
  v_payment public.declaration_payments;
  v_purchase public.participation_purchases;
  v_plan public.participation_plans;
  v_seal_id uuid;
  v_store_id uuid;
  v_ad_bonus integer;
  v_cap_bonus integer;
  v_before jsonb;
begin
  if not public.can_finance(auth.uid()) then
    raise exception 'Sem permissão financeira.' using errcode = '42501';
  end if;
  if p_decision not in ('confirmed', 'rejected') then
    raise exception 'Decisão inválida.' using errcode = 'P0001';
  end if;
  if p_decision = 'rejected' and length(trim(coalesce(p_reason, ''))) < 3 then
    raise exception 'Indique o motivo da rejeição.' using errcode = 'P0001';
  end if;

  select * into v_declaration from public.declaration_records where id = p_declaration_id for update;
  if v_declaration.id is null then
    raise exception 'Declaração não encontrada.' using errcode = 'P0001';
  end if;
  if v_declaration.status <> 'payment_pending' then
    raise exception 'Esta declaração não está pendente.' using errcode = 'P0001';
  end if;
  select * into v_payment from public.declaration_payments where declaration_id = p_declaration_id for update;
  if v_payment.id is null or v_payment.status <> 'submitted' then
    raise exception 'Pagamento da declaração não está pendente.' using errcode = 'P0001';
  end if;

  select * into v_purchase from public.participation_purchases where id = v_declaration.purchase_id;
  select * into v_plan from public.participation_plans where id = v_purchase.plan_id;
  v_before := jsonb_build_object('declaration', v_declaration.status, 'payment', v_payment.status);

  update public.declaration_payments
  set status = p_decision,
      review_reason = nullif(trim(coalesce(p_reason, '')), ''),
      reviewed_by = auth.uid(),
      reviewed_at = now()
  where id = v_payment.id;

  if p_decision = 'confirmed' then
    update public.declaration_records
    set status = 'completed'
    where id = p_declaration_id;

    insert into public.declaration_seals
      (declaration_id, user_id, purchase_id, code, issued_at, valid_until, status)
    values
      (p_declaration_id, v_declaration.user_id, v_declaration.purchase_id,
       'SELO-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)),
       now(), now() + interval '10 days', 'active')
    returning id into v_seal_id;

    update public.declaration_records set seal_id = v_seal_id where id = p_declaration_id;

    select id into v_store_id
    from public.stores
    where owner_id = v_declaration.user_id and status = 'active'
    order by created_at
    limit 1;

    v_ad_bonus := floor(coalesce(v_plan.ad_limit, 0) * v_purchase.declaration_bonus_pct / 100)::integer;
    v_cap_bonus := floor(coalesce(v_plan.daily_start_cap, 0) * v_purchase.declaration_bonus_pct / 100)::integer;

    insert into public.declaration_benefits
      (declaration_id, user_id, purchase_id, store_id, bonus_pct,
       ad_limit_bonus, daily_start_cap_bonus, status, expires_at)
    values
      (p_declaration_id, v_declaration.user_id, v_declaration.purchase_id, v_store_id,
       v_purchase.declaration_bonus_pct, v_ad_bonus, v_cap_bonus, 'pending',
       now() + interval '10 days')
    on conflict (declaration_id) do nothing;

    if v_declaration.fee_amount > 0 then
      perform public._post_financial_transaction(
        'adjustment', 'declaration_payments', v_payment.id,
        'Taxa de declaração', v_declaration.currency,
        'declaration_fee:' || v_payment.id::text || ':revenue',
        'platform_profit', 'platform_revenue', v_declaration.fee_amount
      );
    end if;
  else
    update public.declaration_records
    set status = 'required'
    where id = p_declaration_id;
  end if;

  perform public.write_audit(
    'declaration.' || p_decision, 'declaration_records', p_declaration_id,
    trim(coalesce(p_reason, '')), v_before,
    jsonb_build_object('declaration', p_decision, 'payment_id', v_payment.id,
      'seal_id', v_seal_id)
  );
end;
$$;

revoke all on function public.admin_review_declaration_payment(uuid, text, text) from public;
grant execute on function public.admin_review_declaration_payment(uuid, text, text) to authenticated;

notify pgrst, 'reload schema';
