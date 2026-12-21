-- 116: aplica o limite de lojas por plano (max_stores).
-- Substitui a regra antiga que bloqueava qualquer segunda loja do mesmo dono.
-- Um plano com max_stores=2 permite duas lojas não fechadas; max_stores=3 permite três.

create or replace function public.create_store_request_v3(
  p_name text,
  p_description text,
  p_country text,
  p_plan_code text,
  p_community_type text,
  p_community_url text,
  p_community_name text,
  p_community_members integer,
  p_community_authorized boolean,
  p_coupon_code text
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
  v_coupon public.store_coupons;
  v_bank_id uuid;
  v_bank_count integer;
  v_bank_index integer;
  v_local_currency text;
  v_exchange_rate numeric;
  v_amount_local numeric;
  v_required boolean;
  v_min_members integer;
  v_community_url text;
  v_store_status public.store_status;
  v_payment_status public.join_status;
  v_store_count integer;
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

  select coalesce(community_required, true), community_min_members
  into v_required, v_min_members
  from public.platform_settings where id = 1;

  if v_required then
    if lower(trim(coalesce(p_community_type, ''))) not in ('whatsapp', 'telegram') then
      raise exception 'Escolha o tipo de comunidade (WhatsApp ou Telegram).' using errcode = 'P0001';
    end if;
    if length(trim(coalesce(p_community_name, ''))) < 2 then
      raise exception 'Indique o nome da comunidade.' using errcode = 'P0001';
    end if;
    if p_community_members is null or p_community_members < coalesce(v_min_members, 0) then
      raise exception 'A comunidade tem de ter pelo menos % membros.', coalesce(v_min_members, 0) using errcode = 'P0001';
    end if;
    if not coalesce(p_community_authorized, false) then
      raise exception 'Confirme que tem autorização para divulgar a comunidade.' using errcode = 'P0001';
    end if;
    v_community_url := public._validate_community_url(p_community_type, p_community_url);
  elsif coalesce(trim(p_community_url), '') <> '' then
    if lower(trim(coalesce(p_community_type, ''))) not in ('whatsapp', 'telegram') then
      raise exception 'Escolha o tipo de comunidade (WhatsApp ou Telegram).' using errcode = 'P0001';
    end if;
    if length(trim(coalesce(p_community_name, ''))) < 2 then
      raise exception 'Indique o nome da comunidade.' using errcode = 'P0001';
    end if;
    if p_community_members is null or p_community_members < coalesce(v_min_members, 0) then
      raise exception 'A comunidade tem de ter pelo menos % membros.', coalesce(v_min_members, 0) using errcode = 'P0001';
    end if;
    if not coalesce(p_community_authorized, false) then
      raise exception 'Confirme que tem autorização para divulgar a comunidade.' using errcode = 'P0001';
    end if;
    v_community_url := public._validate_community_url(p_community_type, p_community_url);
  end if;

  v_coupon := public._resolve_store_coupon(p_coupon_code, v_user);

  if v_coupon.id is null then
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
        p_country, v_local_currency using errcode = 'P0001';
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
  end if;

  v_slug := trim(both '-' from regexp_replace(
    lower(translate(trim(p_name), 'áàâãäéèêëíìîïóòôõöúùûüçÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇ', 'aaaaaeeeeiiiiooooouuuucAAAAAEEEEIIIIOOOOOUUUUC')),
    '[^a-z0-9]+', '-', 'g'));

  if exists (select 1 from public.stores where slug = v_slug) then
    raise exception 'Já existe uma loja com este nome. Escolha outro.' using errcode = '23505';
  end if;
  select count(*) into v_store_count
  from public.stores
  where owner_id = v_user and status <> 'closed';

  if v_store_count >= coalesce(v_plan.max_stores, 1) then
    raise exception 'O plano % permite no máximo % loja(s).', v_plan.name, coalesce(v_plan.max_stores, 1)
      using errcode = 'P0001';
  end if;

  v_store_status := case when v_coupon.id is null then 'payment_pending'::public.store_status else 'under_review'::public.store_status end;

  insert into public.stores
    (owner_id, name, slug, description, country, status, ad_limit, plan_code,
     daily_start_cap, retention_pct)
  values
    (v_user, trim(p_name), v_slug, trim(p_description), p_country, v_store_status,
     v_plan.ad_limit, v_plan.code, v_plan.daily_start_cap, v_plan.retention_pct)
  returning * into v_store;

  if v_required or coalesce(trim(p_community_url), '') <> '' then
    insert into public.store_communities
      (store_id, community_type, community_url, community_name, members_declared,
       members_confirmed, status, authorized, min_members_at_creation)
    values
      (v_store.id, lower(trim(p_community_type)), v_community_url, trim(p_community_name),
       coalesce(p_community_members, 0), null,
       case when v_required then 'pending' else 'pending' end,
       coalesce(p_community_authorized, false), coalesce(v_min_members, 0));
  end if;

  if v_coupon.id is null then
    v_payment_status := 'initiated'::public.join_status;
    insert into public.store_join_payments
      (store_id, requested_by, amount_usd, currency, amount_local, local_currency,
       exchange_rate, status, bank_account_id, plan_code, period_months)
    values
      (v_store.id, v_user, v_plan.price_usd, 'USD', v_amount_local, v_local_currency,
       v_exchange_rate, v_payment_status, v_bank_id, v_plan.code, v_plan.period_months);
  else
    v_payment_status := 'confirmed'::public.join_status;
    insert into public.store_join_payments
      (store_id, requested_by, amount_usd, currency, status, payment_method,
       coupon_id, waived_amount_usd, plan_code, period_months, reference, paid_on)
    values
      (v_store.id, v_user, 0, 'USD', v_payment_status, 'coupon',
       v_coupon.id, v_plan.price_usd, v_plan.code, v_plan.period_months,
       'CUPÃO ' || v_coupon.code, current_date);

    update public.store_coupons
    set used_count = used_count + 1
    where id = v_coupon.id;

    insert into public.store_coupon_redemptions (coupon_id, user_id, store_id)
    values (v_coupon.id, v_user, v_store.id);

    if not v_required then
      perform public._maybe_activate_store(v_store.id);
    end if;
  end if;

  perform public.write_audit(
    'store.requested', 'stores', v_store.id, null, null,
    jsonb_build_object(
      'status', v_store.status, 'name', v_store.name, 'plan_code', v_plan.code,
      'community_required', v_required, 'community_status',
      case when v_required or coalesce(trim(p_community_url), '') <> '' then 'pending' else null end,
      'coupon_code', v_coupon.code
    )
  );

  return public._store_json(v_store.id);
end;
$$;

grant execute on function public.create_store_request_v3(text, text, text, text, text, text, text, integer, boolean, text) to authenticated;

notify pgrst, 'reload schema';
