-- 094: fecha a assinatura apenas com comprovativo recebido e revisto.
-- Impede confirmar um pagamento ainda iniciado e impede trocar o comprovativo
-- enquanto o pedido está em análise.

create or replace function public.submit_join_proof(
  p_store_id uuid,
  p_reference text,
  p_paid_on date,
  p_proof_path text,
  p_bank_account_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_payment public.store_join_payments;
  v_before jsonb;
  v_bank_id uuid;
begin
  if not public.is_store_member(p_store_id, v_user) then
    raise exception 'Sem permissão para esta loja.' using errcode = '42501';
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
  if not exists (
    select 1 from storage.objects o
    where o.bucket_id = 'join-proofs' and o.name = p_proof_path
  ) then
    raise exception 'O comprovativo não foi encontrado no armazenamento.' using errcode = 'P0001';
  end if;

  select * into v_payment from public.store_join_payments where store_id = p_store_id for update;
  if v_payment.id is null then
    raise exception 'Pedido de assinatura não encontrado.' using errcode = 'P0001';
  end if;
  if v_payment.status not in ('initiated', 'rejected') then
    raise exception 'Este pedido já tem um comprovativo em análise. Aguarde a decisão financeira.' using errcode = 'P0001';
  end if;

  v_bank_id := coalesce(v_payment.bank_account_id, p_bank_account_id);
  if v_bank_id is null then
    raise exception 'A conta de destino não está definida. Contacte o suporte.' using errcode = 'P0001';
  end if;
  if v_payment.bank_account_id is not null and p_bank_account_id is not null and p_bank_account_id <> v_payment.bank_account_id then
    raise exception 'A conta de destino não corresponde à conta atribuída.' using errcode = 'P0001';
  end if;
  if not exists (
    select 1 from public.platform_bank_accounts
    where id = v_bank_id and status = 'active'
  ) then
    raise exception 'A conta de destino não está ativa.' using errcode = 'P0001';
  end if;

  v_before := jsonb_build_object('status', v_payment.status, 'reference', v_payment.reference);

  update public.store_join_payments
  set reference = trim(p_reference),
      paid_on = p_paid_on,
      proof_path = p_proof_path,
      bank_account_id = v_bank_id,
      status = 'proof_submitted',
      review_reason = null
  where id = v_payment.id
  returning * into v_payment;

  update public.stores set status = 'under_review' where id = p_store_id and status in ('payment_pending', 'rejected');

  perform public.write_audit(
    'join_payment.proof_submitted', 'store_join_payments', v_payment.id, trim(p_reference), v_before,
    jsonb_build_object('status', v_payment.status, 'reference', v_payment.reference)
  );

  return to_jsonb(v_payment);
end;
$$;

grant execute on function public.submit_join_proof(uuid, text, date, text, uuid) to authenticated;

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

  if p_decision = 'confirmed' then
    if v_payment.status not in ('proof_submitted', 'under_review') then
      raise exception 'O pedido ainda não tem comprovativo submetido.' using errcode = 'P0001';
    end if;
    if coalesce(v_payment.payment_method, 'transfer') <> 'coupon' then
      if v_payment.proof_path is null then
        raise exception 'O comprovativo não está disponível para validação.' using errcode = 'P0001';
      end if;
      -- Depois da retenção de 3 dias o ficheiro já não existe; o estado
      -- proof_submitted e o histórico auditado continuam a permitir a decisão.
      if v_payment.proof_path not like 'purged:%' and not exists (
        select 1
        from storage.objects o
        where o.bucket_id = 'join-proofs' and o.name = v_payment.proof_path
      ) then
        raise exception 'O comprovativo não foi encontrado no armazenamento.' using errcode = 'P0001';
      end if;
    end if;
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

notify pgrst, 'reload schema';
