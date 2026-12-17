-- TikTok CashPay — 030 — Plano escolhido na adesão da loja
-- O lojista escolhe um plano ativo. O pedido guarda o plano, o preço e o
-- período; a confirmação do pagamento aplica os limites do plano à loja.

alter table public.stores
  add column if not exists retention_pct numeric(5, 2) not null default 50
    check (retention_pct between 0 and 100);

update public.stores s
set retention_pct = p.retention_pct
from public.subscription_plans p
where p.code = s.plan_code
  and s.retention_pct = 50;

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
  v_bank_id uuid;
  v_bank_count integer;
  v_bank_index integer;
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

  select count(*) into v_bank_count
  from public.platform_bank_accounts
  where status = 'active' and country = p_country;

  if v_bank_count = 0 then
    raise exception 'Ainda não há conta bancária ativa para este país. A equipa tem de configurar os dados antes da assinatura.'
      using errcode = 'P0001';
  end if;

  v_bank_index := ((current_date - date '2026-01-01') % v_bank_count);

  select b.id into v_bank_id
  from (
    select id, row_number() over (order by is_preferred desc, created_at, id) - 1 as idx
    from public.platform_bank_accounts
    where status = 'active' and country = p_country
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
    (store_id, requested_by, amount_usd, currency, status, bank_account_id, plan_code, period_months)
  values
    (v_store.id, v_user, v_plan.price_usd, 'USD', 'initiated', v_bank_id, v_plan.code, v_plan.period_months);

  perform public.write_audit(
    'store.requested', 'stores', v_store.id, null, null,
    jsonb_build_object('status', v_store.status, 'name', v_store.name, 'plan_code', v_plan.code)
  );

  return public._store_json(v_store.id);
end;
$$;

grant execute on function public.create_store_request_v2(text, text, text, text) to authenticated;

-- Mantém a assinatura antiga compatível com o plano base.
create or replace function public.create_store_request(p_name text, p_description text, p_country text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  return public.create_store_request_v2(p_name, p_description, p_country, 'loja_semestral');
end;
$$;

grant execute on function public.create_store_request(text, text, text) to authenticated;

-- Ao confirmar, aplica os limites do plano escolhido à loja.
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
  v_start := current_date;
  v_end := (current_date + (v_months || ' months')::interval)::date;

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
