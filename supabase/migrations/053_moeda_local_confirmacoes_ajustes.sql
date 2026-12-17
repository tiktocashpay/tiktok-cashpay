-- TikTok CashPay — 053 — Moeda local no pagamento, plano recomendado e ajustes
-- O pagamento mantém o valor de referência em USD, mas passa a guardar também
-- o valor e a moeda que o utilizador viu no momento do pedido.

alter table public.store_join_payments
  add column if not exists amount_local numeric(14, 2)
    check (amount_local is null or amount_local > 0),
  add column if not exists local_currency text,
  add column if not exists exchange_rate numeric(18, 8)
    check (exchange_rate is null or exchange_rate > 0);

-- Pedidos antigos: reconstrói o valor local a partir do perfil e do câmbio atual.
update public.store_join_payments j
set amount_local = round(j.amount_usd * coalesce(r.units_per_usd, 1), 2),
    local_currency = upper(coalesce(nullif(trim(p.currency), ''), public.currency_for_country(p.country), 'USD')),
    exchange_rate = coalesce(r.units_per_usd, 1)
from public.stores s
join public.profiles p on p.id = s.owner_id
left join public.currency_rates r
  on r.currency = upper(coalesce(nullif(trim(p.currency), ''), public.currency_for_country(p.country), 'USD'))
where j.store_id = s.id
  and j.amount_local is null;

drop function if exists public.public_join_bank_availability(text);

create or replace function public.public_join_bank_availability(p_country text, p_currency text default null)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.platform_bank_accounts
    where status = 'active'
      and country = p_country
      and (p_currency is null or currency = upper(trim(p_currency)))
  );
$$;

grant execute on function public.public_join_bank_availability(text, text) to anon, authenticated;

create or replace function public.create_store_request_v2(
  p_name text,
  p_description text,
  p_country text,
  p_plan_code text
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
  v_plan public.subscription_plans;
  v_profile public.profiles;
  v_bank_id uuid;
  v_bank_count integer;
  v_bank_index integer;
  v_local_currency text;
  v_exchange_rate numeric;
  v_amount_local numeric;
begin
  if v_user is null then
    raise exception 'Sessão necessária.' using errcode = '42501';
  end if;
  if length(trim(coalesce(p_name, ''))) < 3 then
    raise exception 'Indique o nome da loja (mínimo 3 caracteres).' using errcode = 'P0001';
  end if;
  if length(trim(coalesce(p_description, ''))) < 20 then
    raise exception 'Descreva a loja com pelo menos 20 caracteres.' using errcode = 'P0001';
  end if;
  if coalesce(p_country, '') = '' then
    raise exception 'Selecione o país.' using errcode = 'P0001';
  end if;

  select * into v_plan
  from public.subscription_plans
  where code = coalesce(nullif(trim(p_plan_code), ''), 'loja_semestral')
    and is_active;

  if v_plan.code is null then
    raise exception 'O plano de assinatura escolhido não está disponível.' using errcode = 'P0001';
  end if;

  select * into v_profile from public.profiles where id = v_user;
  v_local_currency := upper(coalesce(
    nullif(trim(v_profile.currency), ''),
    public.currency_for_country(v_profile.country),
    'USD'
  ));
  select r.units_per_usd into v_exchange_rate
  from public.currency_rates r
  where r.currency = v_local_currency;
  if v_exchange_rate is null or v_exchange_rate <= 0 then
    v_local_currency := 'USD';
    v_exchange_rate := 1;
  end if;
  v_amount_local := round(v_plan.price_usd * v_exchange_rate, 2);

  select count(*) into v_bank_count
  from public.platform_bank_accounts
  where status = 'active' and country = p_country and currency = v_local_currency;

  if v_bank_count = 0 then
    raise exception 'Ainda não há conta bancária ativa para % em %. A equipa tem de configurar os dados antes da assinatura.',
      p_country, v_local_currency
      using errcode = 'P0001';
  end if;

  v_bank_index := ((current_date - date '2026-01-01') % v_bank_count);

  select b.id into v_bank_id
  from (
    select id, row_number() over (order by is_preferred desc, created_at, id) - 1 as idx
    from public.platform_bank_accounts
    where status = 'active' and country = p_country and currency = v_local_currency
  ) b
  where b.idx = v_bank_index
  limit 1;

  v_slug := trim(both '-' from regexp_replace(
    lower(translate(trim(p_name), 'áàâãäéèêëíìîïóòôõöúùûüçÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇ', 'aaaaaeeeeiiiiooooouuuucAAAAAEEEEIIIIOOOOOUUUUC')),
    '[^a-z0-9]+', '-', 'g'));

  if exists (select 1 from public.stores where slug = v_slug) then
    raise exception 'Já existe uma loja com este nome. Escolha outro.' using errcode = '23505';
  end if;
  if exists (select 1 from public.stores where owner_id = v_user and status <> 'closed') then
    raise exception 'Já tem uma loja em processo.' using errcode = 'P0001';
  end if;

  insert into public.stores
    (owner_id, name, slug, description, country, status, ad_limit, plan_code,
     daily_start_cap, retention_pct)
  values
    (v_user, trim(p_name), v_slug, trim(p_description), p_country, 'payment_pending',
     v_plan.ad_limit, v_plan.code, v_plan.daily_start_cap, v_plan.retention_pct)
  returning * into v_store;

  insert into public.store_join_payments
    (store_id, requested_by, amount_usd, amount_local, local_currency, exchange_rate,
     currency, status, bank_account_id, plan_code, period_months)
  values
    (v_store.id, v_user, v_plan.price_usd, v_amount_local, v_local_currency, v_exchange_rate,
     'USD', 'initiated', v_bank_id, v_plan.code, v_plan.period_months);

  perform public.write_audit(
    'store.requested', 'stores', v_store.id, null, null,
    jsonb_build_object(
      'status', v_store.status, 'name', v_store.name, 'plan_code', v_plan.code,
      'amount_local', v_amount_local, 'local_currency', v_local_currency
    )
  );

  return public._store_json(v_store.id);
end;
$$;

grant execute on function public.create_store_request_v2(text, text, text, text) to authenticated;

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
    update public.stores
    set status = 'active',
        subscription_started_at = coalesce(subscription_started_at, now()),
        subscription_expires_at = (v_end::timestamp + time '23:59:59') at time zone 'Africa/Luanda',
        plan_code = coalesce(v_plan.code, plan_code),
        ad_limit = coalesce(v_plan.ad_limit, ad_limit),
        daily_start_cap = coalesce(v_plan.daily_start_cap, daily_start_cap),
        retention_pct = coalesce(v_plan.retention_pct, retention_pct)
    where id = v_payment.store_id;

    insert into public.store_subscriptions
      (store_id, plan_code, period_start, period_end, status, payment_id)
    values
      (v_payment.store_id, coalesce(v_plan.code, v_payment.plan_code, 'loja_semestral'),
       v_start, v_end, 'active', v_payment.id);
  else
    update public.stores set status = 'rejected' where id = v_payment.store_id;
  end if;

  perform public.write_audit(
    'join_payment.' || p_decision, 'store_join_payments', p_payment_id, trim(p_reason), v_before,
    jsonb_build_object('payment', p_decision, 'store',
      case when p_decision = 'confirmed' then 'active' else 'rejected' end,
      'plan_code', v_plan.code)
  );
end;
$$;

grant execute on function public.admin_review_join(uuid, text, text) to authenticated;

create or replace view public.v_join_payments
with (security_invoker = true) as
select
  j.id, j.store_id, s.name as store_name, j.requested_by, j.amount_usd, j.currency,
  j.reference, j.paid_on, j.proof_path, j.bank_account_id, j.status, j.review_reason,
  j.reviewed_by, rp.full_name as reviewed_by_name, j.reviewed_at, j.created_at,
  j.plan_code, j.period_months, j.period_start, j.period_end,
  j.amount_local, j.local_currency, j.exchange_rate
from public.store_join_payments j
join public.stores s on s.id = j.store_id
left join public.profiles rp on rp.id = j.reviewed_by;

create or replace function public.admin_join_payments()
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
      'id', j.id, 'store_id', j.store_id, 'store_name', j.store_name,
      'requested_by', j.requested_by, 'amount_usd', j.amount_usd, 'currency', j.currency,
      'amount_local', j.amount_local, 'local_currency', j.local_currency, 'exchange_rate', j.exchange_rate,
      'reference', j.reference, 'paid_on', j.paid_on, 'proof_path', j.proof_path,
      'bank_account_id', j.bank_account_id,
      'bank_name', b.bank_name, 'bank_account_number', b.account_number,
      'bank_holder', b.account_holder, 'bank_currency', b.currency,
      'status', j.status, 'review_reason', j.review_reason,
      'reviewed_by', j.reviewed_by_name, 'reviewed_at', j.reviewed_at, 'created_at', j.created_at,
      'plan_code', j.plan_code, 'period_months', j.period_months,
      'period_start', j.period_start, 'period_end', j.period_end
    ) order by j.created_at desc)
    from public.v_join_payments j
    left join public.platform_bank_accounts b on b.id = j.bank_account_id
  ), '[]'::jsonb);
end;
$$;

grant execute on function public.admin_join_payments() to authenticated;

-- Plano recomendado: o segundo plano é o ponto de entrada com mais capacidade.
update public.subscription_plans
set is_featured = (code = 'plano_2'),
    updated_at = now()
where is_active;

-- A landing calcula o valor da assinatura a partir dos planos e do câmbio atual.
update public.site_stats
set value = 'Planos na moeda local',
    updated_at = now()
where label_pt ilike '%assinatura%'
  and value ilike '%USD%';
