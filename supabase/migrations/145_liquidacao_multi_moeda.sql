-- 145: liquida a recompensa no cofre da moeda da receita e credita a carteira
-- na moeda do utilizador. Sem isto, um pacote em AOA servido a um perfil MZN
-- falhava por saldo zero no cofre MZN depois de a visualização já ter sido
-- consumida. O retorno de participação segue a mesma regra e fica limitado ao
-- payout_target da compra.

create or replace function public._settle_completed_distribution(p_distribution_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_distribution public.ad_distributions;
  v_ad_title text;
  v_ad_currency text;
  v_task_type text;
  v_task_reward_usd numeric;
  v_store public.stores;
  v_package_purchase public.package_purchases;
  v_ad_package public.ad_packages;
  v_payer_store_id uuid;
  v_profile public.profiles;
  v_settings public.finance_settings;
  v_earning_id uuid;
  v_reward_usd numeric;
  v_reward_amount numeric;
  v_reward_settlement numeric;
  v_settlement_currency text;
  v_profile_rate numeric;
  v_settlement_rate numeric;
  v_balance numeric;
begin
  select d.* into v_distribution
  from public.ad_distributions d
  where d.id = p_distribution_id;
  if v_distribution.id is null then
    return;
  end if;
  select a.title, a.task_type, a.task_reward_usd, a.currency
    into v_ad_title, v_task_type, v_task_reward_usd, v_ad_currency
  from public.ads a
  where a.id = v_distribution.ad_id;
  if coalesce(v_task_type, 'view') <> 'view' then
    return;
  end if;

  select * into v_settings from public.finance_settings where id = 1;
  if not coalesce(v_settings.auto_reward_enabled, false) then
    return;
  end if;

  v_payer_store_id := v_distribution.store_id;
  if v_distribution.package_purchase_id is not null then
    select * into v_package_purchase
    from public.package_purchases
    where id = v_distribution.package_purchase_id;
    if v_package_purchase.id is not null then
      v_payer_store_id := v_package_purchase.store_id;
      select * into v_ad_package from public.ad_packages where id = v_package_purchase.package_id;
    end if;
  end if;

  select * into v_store from public.stores where id = v_payer_store_id;
  if v_store.id is null then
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

  if v_package_purchase.id is not null then
    v_reward_usd := coalesce(
      v_package_purchase.reward_per_view_usd,
      v_ad_package.reward_per_view_usd,
      v_task_reward_usd,
      v_settings.reward_per_complete_usd
    );
    v_settlement_currency := upper(coalesce(v_package_purchase.currency, v_ad_currency));
  else
    v_reward_usd := coalesce(v_task_reward_usd, v_settings.reward_per_complete_usd);
    v_settlement_currency := upper(coalesce(v_ad_currency, v_profile.currency));
  end if;
  v_settlement_currency := coalesce(nullif(trim(v_settlement_currency), ''), upper(v_profile.currency));

  if coalesce(v_reward_usd, 0) <= 0 then
    return;
  end if;

  v_profile_rate := public._units_per_usd(v_profile.currency);
  v_settlement_rate := public._units_per_usd(v_settlement_currency);
  if coalesce(v_profile_rate, 0) <= 0 then
    raise exception 'Câmbio não configurado para a moeda do utilizador: %.', v_profile.currency using errcode = 'P0001';
  end if;
  if coalesce(v_settlement_rate, 0) <= 0 then
    raise exception 'Câmbio não configurado para a moeda da liquidação: %.', v_settlement_currency using errcode = 'P0001';
  end if;

  v_reward_amount := round(v_reward_usd * v_profile_rate, 2);
  v_reward_settlement := round(v_reward_usd * v_settlement_rate, 2);
  if v_reward_amount <= 0 or v_reward_settlement <= 0 then
    return;
  end if;

  v_balance := public._store_vault_balance(v_store.id, 'clients', v_settlement_currency);
  if v_balance < v_reward_settlement then
    raise exception 'Cofre de clientes da loja insuficiente. Disponível: % %, necessário: % %.',
      v_balance, v_settlement_currency, v_reward_settlement, v_settlement_currency
      using errcode = 'P0001';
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
    v_store.id, 'clients', 'debit', v_reward_settlement, v_settlement_currency,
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
      'currency', v_profile.currency,
      'settlement_amount', v_reward_settlement,
      'settlement_currency', v_settlement_currency
    )
  );
end;
$$;

revoke all on function public._settle_completed_distribution(uuid) from public;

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
  v_profile public.profiles;
  v_existing public.participation_returns;
  v_return public.participation_returns;
  v_earning_id uuid;
  v_earning_amount numeric;
  v_local_rate numeric;
  v_user_rate numeric;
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
  if v_purchase.payout_target is not null
     and v_purchase.return_accrued + p_amount > v_purchase.payout_target + 0.01 then
    raise exception 'O retorno excede o alvo da compra. Alvo: % %, já pago: % %, pedido: % %.',
      v_purchase.payout_target, v_purchase.local_currency,
      v_purchase.return_accrued, v_purchase.local_currency,
      p_amount, v_purchase.local_currency
      using errcode = 'P0001';
  end if;
  if coalesce(trim(p_idempotency_key), '') <> '' then
    select * into v_existing from public.participation_returns
    where idempotency_key = trim(p_idempotency_key);
    if v_existing.id is not null then
      return to_jsonb(v_existing);
    end if;
  end if;

  select * into v_profile from public.profiles where id = v_purchase.user_id;
  if v_profile.id is null then
    raise exception 'Utilizador da participação não encontrado.' using errcode = 'P0001';
  end if;

  v_balance := public._store_vault_balance(
    v_purchase.store_id, 'clients', v_purchase.local_currency);
  if v_balance < p_amount then
    raise exception 'Cofre de clientes insuficiente. Disponível: %.', v_balance using errcode = 'P0001';
  end if;

  v_local_rate := public._units_per_usd(v_purchase.local_currency);
  v_user_rate := public._units_per_usd(v_profile.currency);
  if coalesce(v_local_rate, 0) <= 0 or coalesce(v_user_rate, 0) <= 0 then
    raise exception 'Câmbio não configurado para a liquidação da participação.' using errcode = 'P0001';
  end if;
  v_earning_amount := round((p_amount / v_local_rate) * v_user_rate, 2);
  if v_earning_amount <= 0 then
    raise exception 'O valor convertido para a moeda do utilizador é demasiado baixo.' using errcode = 'P0001';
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
    (v_purchase.user_id, v_earning_amount, v_profile.currency, 'approved',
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
    jsonb_build_object(
      'purchase_id', v_purchase.id,
      'amount', p_amount,
      'currency', v_purchase.local_currency,
      'earning_amount', v_earning_amount,
      'earning_currency', v_profile.currency,
      'store_id', v_purchase.store_id
    )
  );

  return to_jsonb(v_return) || jsonb_build_object(
    'earning_id', v_earning_id,
    'earning_amount', v_earning_amount,
    'earning_currency', v_profile.currency
  );
end;
$$;

grant execute on function public.store_credit_participation_return(uuid, numeric, text, text) to authenticated;

comment on function public._settle_completed_distribution(uuid) is
  'Debita o cofre na moeda da receita e credita a carteira na moeda do perfil, com câmbio registado.';
comment on function public.store_credit_participation_return(uuid, numeric, text, text) is
  'Credita retorno limitado ao payout_target e converte-o para a moeda do perfil.';

notify pgrst, 'reload schema';
