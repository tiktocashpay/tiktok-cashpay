-- 099: endurecimento dos levantamentos de utilizadores.
-- Normaliza valores monetários, limita os dados de pagamento e torna o
-- pagamento administrativo atómico em relação à reserva e ao saldo devido.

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
  p_amount := round(p_amount, 2);
  if p_amount is null or p_amount <= 0 then
    raise exception 'Indique um valor positivo.' using errcode = 'P0001';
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
  if public.can_finance(v_uid) then
    raise exception 'Contas de administração e financeiro não podem pedir levantamento.' using errcode = 'P0001';
  end if;
  if v_profile.terms_accepted_at is null or v_profile.age_confirmed_at is null then
    raise exception 'Aceite os termos e confirme que tem 18 anos ou mais.' using errcode = 'P0001';
  end if;
  if v_profile.kyc_status <> 'verified' then
    raise exception 'A verificação de identidade (KYC) tem de estar aprovada antes do levantamento.' using errcode = 'P0001';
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

revoke all on function public.request_user_withdrawal(numeric, text, text) from public, anon;
grant execute on function public.request_user_withdrawal(numeric, text, text) to authenticated;

create or replace function public.admin_pay_user_withdrawal(
  p_id uuid,
  p_reference text,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_withdrawal public.user_withdrawals;
  v_reserve public.financial_accounts;
  v_profile public.profiles;
  v_balance jsonb;
begin
  if not public.can_finance(auth.uid()) then
    raise exception 'Sem permissão financeira.' using errcode = '42501';
  end if;
  if length(trim(coalesce(p_reference, ''))) < 3 or length(trim(p_reference)) > 120 then
    raise exception 'Indique uma referência de pagamento válida.' using errcode = 'P0001';
  end if;
  if length(trim(coalesce(p_reason, ''))) < 3 or length(trim(p_reason)) > 240 then
    raise exception 'Indique uma observação válida.' using errcode = 'P0001';
  end if;

  select * into v_withdrawal from public.user_withdrawals where id = p_id for update;
  if v_withdrawal.id is null then
    raise exception 'Levantamento não encontrado.' using errcode = 'P0001';
  end if;
  if v_withdrawal.status <> 'approved' then
    raise exception 'O levantamento tem de ser aprovado antes do pagamento.' using errcode = 'P0001';
  end if;

  select * into v_profile from public.profiles where id = v_withdrawal.user_id;
  if v_profile.id is null then
    raise exception 'Utilizador não encontrado.' using errcode = 'P0001';
  end if;
  if v_profile.currency <> v_withdrawal.currency then
    raise exception 'A moeda do utilizador mudou desde o pedido. Reveja o levantamento.' using errcode = 'P0001';
  end if;
  if v_profile.terms_accepted_at is null or v_profile.age_confirmed_at is null then
    raise exception 'O utilizador não aceitou os termos/idade.' using errcode = 'P0001';
  end if;
  if v_profile.kyc_status <> 'verified' then
    raise exception 'O utilizador não tem KYC verificado.' using errcode = 'P0001';
  end if;

  v_balance := public._user_wallet_balance(v_withdrawal.user_id);
  if (v_balance ->> 'approved')::numeric - (v_balance ->> 'paid')::numeric < v_withdrawal.amount then
    raise exception 'O saldo aprovado do utilizador não cobre este levantamento.' using errcode = 'P0001';
  end if;

  select * into v_reserve
  from public.financial_accounts
  where code = 'payment_reserve' and currency = v_withdrawal.currency and is_active
  for update;
  if v_reserve.id is null then
    raise exception 'Reserva inexistente para %.', v_withdrawal.currency using errcode = 'P0001';
  end if;
  if public._account_balance(v_reserve.id) < v_withdrawal.amount then
    raise exception 'Reserva insuficiente para pagar este levantamento.' using errcode = 'P0001';
  end if;

  perform public._post_financial_transaction(
    'withdrawal_paid',
    'user_withdrawals',
    v_withdrawal.id,
    'Levantamento de utilizador pago',
    v_withdrawal.currency,
    'withdrawal:' || v_withdrawal.id::text || ':paid',
    'user_wallet_liability',
    'payment_reserve',
    v_withdrawal.amount
  );

  update public.user_withdrawals
  set status = 'paid',
      paid_at = now(),
      payment_reference = trim(p_reference),
      decision_reason = trim(p_reason)
  where id = p_id;

  perform public.write_audit(
    'wallet.withdrawal_paid',
    'user_withdrawals',
    p_id,
    trim(p_reason),
    jsonb_build_object('status', v_withdrawal.status),
    jsonb_build_object('status', 'paid', 'reference', trim(p_reference))
  );
end;
$$;

revoke all on function public.admin_pay_user_withdrawal(uuid, text, text) from public, anon;
grant execute on function public.admin_pay_user_withdrawal(uuid, text, text) to authenticated;
revoke all on function public.admin_review_user_withdrawal(uuid, text, text) from public, anon;
grant execute on function public.admin_review_user_withdrawal(uuid, text, text) to authenticated;

notify pgrst, 'reload schema';
