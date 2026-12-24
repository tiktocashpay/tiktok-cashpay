-- 144: alinha a margem dos pacotes com a divisão real dos cofres da loja.
-- A receita do pacote é dividida em 15% declaração, 60% clientes e 25% lucro.
-- Logo, o preço tem de cobrir a recompensa a partir dos 60% dos clientes, não
-- apenas o custo bruto. Também fixa a recompensa por compra, para que uma
-- alteração posterior da configuração global não desfinancie pacotes antigos.

alter table public.package_purchases
  add column if not exists reward_per_view_usd numeric(14, 4);

comment on column public.package_purchases.reward_per_view_usd is
  'Recompensa por visualização fixada no momento da compra; protege pacotes de alterações globais.';

update public.package_purchases p
set reward_per_view_usd = ap.reward_per_view_usd
from public.ad_packages ap
where p.package_id = ap.id
  and p.reward_per_view_usd is null;

update public.package_purchases p
set reward_per_view_usd = fs.reward_per_complete_usd
from public.finance_settings fs
where fs.id = 1
  and p.reward_per_view_usd is null;

-- A margem da revenda passa a considerar a parte que chega ao cofre de clientes.
create or replace function public._package_offer_has_positive_margin(
  p_package_id uuid,
  p_resale_amount numeric,
  p_currency text,
  p_commission_pct numeric
)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_package public.ad_packages;
  v_units numeric;
  v_clients_pct numeric;
  v_revenue_usd numeric;
  v_reward_usd numeric;
begin
  select * into v_package from public.ad_packages where id = p_package_id;
  if v_package.id is null then
    return false;
  end if;
  v_units := public._units_per_usd(p_currency);
  if v_units is null or v_units <= 0 then
    return false;
  end if;
  select coalesce(store_vault_clients_pct, 60)
    into v_clients_pct
  from public.finance_settings
  where id = 1;
  if coalesce(v_clients_pct, 0) <= 0 then
    return false;
  end if;

  v_revenue_usd := (coalesce(p_resale_amount, 0) / v_units)
    * (1 - least(100, greatest(0, coalesce(p_commission_pct, 0))) / 100);
  v_reward_usd := coalesce(v_package.total_views, 0) * coalesce(v_package.reward_per_view_usd, 0);
  return (v_revenue_usd * v_clients_pct / 100) + 0.005 >= v_reward_usd;
end;
$$;

revoke all on function public._package_offer_has_positive_margin(uuid, numeric, text, numeric) from public, anon;

create or replace function public.enforce_ad_package_margin()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_rate numeric;
  v_enforced boolean;
  v_clients_pct numeric;
begin
  select coalesce(package_margin_enforced, true),
         coalesce(store_vault_clients_pct, 60)
    into v_enforced, v_clients_pct
  from public.finance_settings
  where id = 1;

  if not coalesce(v_enforced, true) then
    return new;
  end if;
  if not coalesce(new.is_active, false) then
    return new;
  end if;
  if coalesce(new.total_views, 0) <= 0 or coalesce(new.reward_per_view_usd, 0) <= 0 then
    return new;
  end if;
  if coalesce(v_clients_pct, 0) <= 0 then
    raise exception 'A divisão do cofre de clientes tem de ser superior a zero.' using errcode = '23514';
  end if;

  select r.units_per_usd into v_rate
  from public.currency_rates r
  where r.currency = new.currency;

  if v_rate is null or v_rate <= 0 then
    raise exception 'Câmbio não configurado para %.', new.currency using errcode = '23514';
  end if;

  if new.price_amount / v_rate < (new.total_views * new.reward_per_view_usd) / (v_clients_pct / 100) then
    raise exception
      'O pacote % não pode ficar ativo: o preço não financia a recompensa a partir de % por cento do cofre de clientes.',
      new.code, v_clients_pct using errcode = '23514';
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_ad_package_margin() from public, anon, authenticated;

create or replace function public.deactivate_unsafe_ad_packages()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_total integer := 0;
  v_count integer := 0;
  v_clients_pct numeric;
begin
  select coalesce(store_vault_clients_pct, 60) into v_clients_pct
  from public.finance_settings where id = 1;

  update public.ad_packages p
  set is_active = false
  from public.currency_rates r
  where r.currency = p.currency
    and p.is_active
    and p.total_views > 0
    and p.reward_per_view_usd > 0
    and (
      coalesce(v_clients_pct, 0) <= 0
      or (p.price_amount / r.units_per_usd) < (p.total_views * p.reward_per_view_usd) / (v_clients_pct / 100)
    );
  get diagnostics v_count = row_count;
  v_total := v_total + v_count;

  update public.ad_packages p
  set is_active = false
  where p.is_active
    and p.total_views > 0
    and p.reward_per_view_usd > 0
    and not exists (
      select 1
      from public.currency_rates r
      where r.currency = p.currency and r.units_per_usd > 0
    );
  get diagnostics v_count = row_count;
  v_total := v_total + v_count;

  return v_total;
end;
$$;

revoke all on function public.deactivate_unsafe_ad_packages() from public, anon, authenticated;
grant execute on function public.deactivate_unsafe_ad_packages() to service_role;

create or replace function public.admin_save_package(
  p_id uuid,
  p_code text,
  p_name text,
  p_description text,
  p_price_amount numeric,
  p_currency text,
  p_total_views integer,
  p_daily_views integer,
  p_duration_days integer,
  p_reward_per_view_usd numeric,
  p_is_active boolean,
  p_sort_order integer,
  p_price_assistant boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text := lower(trim(p_code));
  v_currency text := upper(trim(coalesce(p_currency, 'AOA')));
  v_before jsonb;
  v_row public.ad_packages;
  v_rate numeric;
  v_reward_usd numeric;
  v_clients_pct numeric;
  v_min_revenue_usd numeric;
  v_min_price_local numeric;
begin
  if not public.can_finance() then
    raise exception 'Sem permissão financeira.' using errcode = '42501';
  end if;
  if v_code = '' or trim(coalesce(p_name, '')) = '' then
    raise exception 'Código e nome do pacote são obrigatórios.' using errcode = 'P0001';
  end if;
  if v_currency = '' then
    raise exception 'Indique a moeda do pacote.' using errcode = 'P0001';
  end if;
  if p_price_amount is null or p_price_amount < 0 then
    raise exception 'Preço inválido.' using errcode = 'P0001';
  end if;
  if p_total_views is null or p_total_views < 0 or p_daily_views is null or p_daily_views < 0 then
    raise exception 'Visualizações inválidas.' using errcode = 'P0001';
  end if;
  if p_daily_views > p_total_views and p_total_views > 0 then
    raise exception 'As visualizações diárias não podem exceder o total.' using errcode = 'P0001';
  end if;
  if p_duration_days is null or p_duration_days < 1 or p_duration_days > 365 then
    raise exception 'Duração inválida.' using errcode = 'P0001';
  end if;
  if p_reward_per_view_usd is null or p_reward_per_view_usd < 0 then
    raise exception 'Recompensa inválida.' using errcode = 'P0001';
  end if;

  select coalesce(store_vault_clients_pct, 60) into v_clients_pct
  from public.finance_settings where id = 1;

  if coalesce(p_price_assistant, true) then
    select coalesce(fs.reward_per_complete_usd, p_reward_per_view_usd)
      into v_reward_usd
    from public.finance_settings fs
    where fs.id = 1;
    v_reward_usd := coalesce(v_reward_usd, p_reward_per_view_usd);

    if v_reward_usd > 0 and p_total_views > 0 then
      if coalesce(v_clients_pct, 0) <= 0 then
        raise exception 'A divisão do cofre de clientes tem de ser superior a zero.' using errcode = 'P0001';
      end if;
      select units_per_usd into v_rate
      from public.currency_rates
      where currency = v_currency;
      if v_rate is null or v_rate <= 0 then
        raise exception 'Câmbio não configurado para %.', v_currency using errcode = 'P0001';
      end if;

      v_min_revenue_usd := (v_reward_usd * p_total_views) / (v_clients_pct / 100);
      if p_price_amount / v_rate < v_min_revenue_usd then
        v_min_price_local := ceil(v_min_revenue_usd * v_rate * 100) / 100;
        raise exception 'Preço abaixo do mínimo seguro de % %.', v_min_price_local, v_currency
          using errcode = 'P0001';
      end if;
    end if;
  end if;

  if p_id is not null then
    select to_jsonb(p) into v_before from public.ad_packages p where p.id = p_id;
  end if;

  if p_id is null then
    insert into public.ad_packages
      (code, name, description, price_amount, currency, total_views, daily_views,
       duration_days, reward_per_view_usd, is_active, sort_order)
    values
      (v_code, trim(p_name), coalesce(p_description, ''), p_price_amount,
       v_currency, p_total_views, p_daily_views,
       p_duration_days, p_reward_per_view_usd, coalesce(p_is_active, false),
       coalesce(p_sort_order, 0))
    returning * into v_row;
  else
    update public.ad_packages set
      code = v_code,
      name = trim(p_name),
      description = coalesce(p_description, ''),
      price_amount = p_price_amount,
      currency = v_currency,
      total_views = p_total_views,
      daily_views = p_daily_views,
      duration_days = p_duration_days,
      reward_per_view_usd = p_reward_per_view_usd,
      is_active = coalesce(p_is_active, false),
      sort_order = coalesce(p_sort_order, 0),
      updated_at = now()
    where id = p_id
    returning * into v_row;
  end if;

  if v_row.id is null then
    raise exception 'Pacote não encontrado.' using errcode = 'P0001';
  end if;

  perform public.write_audit(
    'admin.package_saved', 'ad_packages', v_row.id,
    'Pacote ' || v_row.code, v_before, to_jsonb(v_row)
  );
  return to_jsonb(v_row);
end;
$$;

revoke all on function public.admin_save_package(
  uuid, text, text, text, numeric, text, integer, integer, integer, numeric, boolean, integer, boolean
) from public, anon;
grant execute on function public.admin_save_package(
  uuid, text, text, text, numeric, text, integer, integer, integer, numeric, boolean, integer, boolean
) to authenticated;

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
  if not public._package_offer_has_positive_margin(
    p_package_id, v_offer.resale_amount, v_offer.currency, v_offer.commission_pct
  ) then
    raise exception 'A oferta deste pacote não financia a recompensa a partir do cofre de clientes.' using errcode = 'P0001';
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
    if v_ad.status <> 'active' then
      raise exception 'O anúncio escolhido tem de estar ativo.' using errcode = 'P0001';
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
     views_total, views_daily, duration_days, commission_pct, reward_per_view_usd)
  values
    (v_user, p_store_id, p_package_id, p_ad_id, coalesce(v_profile.full_name, ''),
     v_store.name, v_store.slug, v_package.name, v_package.code,
     v_offer.resale_amount, v_offer.currency, 'proof_submitted',
     trim(p_reference), p_paid_on, v_proof_path, v_account.bank_name,
     v_account.account_holder, v_account.account_number, v_package.total_views,
     v_package.daily_views, v_package.duration_days, coalesce(v_offer.commission_pct, 0),
     v_package.reward_per_view_usd)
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
  v_package public.ad_packages;
  v_settings public.finance_settings;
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

  select * into v_package from public.ad_packages where id = v_purchase.package_id;
  select * into v_settings from public.finance_settings where id = 1;

  v_before := to_jsonb(v_purchase);
  update public.package_purchases
  set status = p_decision,
      review_reason = case when p_decision = 'rejected' then trim(p_reason) else null end,
      reviewed_by = auth.uid(),
      reviewed_at = now(),
      reward_per_view_usd = coalesce(
        v_purchase.reward_per_view_usd,
        v_package.reward_per_view_usd,
        v_settings.reward_per_complete_usd
      ),
      views_remaining = case when p_decision = 'confirmed' then views_total else views_remaining end,
      starts_at = case when p_decision = 'confirmed' then now() else starts_at end,
      expires_at = case
        when p_decision = 'confirmed' then now() + make_interval(days => duration_days)
        else expires_at
      end
  where id = p_purchase_id
  returning * into v_purchase;

  if p_decision = 'confirmed' then
    perform public._record_store_revenue(
      v_purchase.store_id, 'viewer_package', v_purchase.id,
      v_purchase.amount, v_purchase.currency, auth.uid()
    );
  end if;

  perform public.write_audit(
    'package.purchase_' || p_decision, 'package_purchases', v_purchase.id,
    trim(coalesce(p_reason, '')), v_before, to_jsonb(v_purchase)
  );
  return to_jsonb(v_purchase);
end;
$$;

grant execute on function public.review_package_purchase(uuid, text, text) to authenticated;

comment on function public.enforce_ad_package_margin() is
  'Bloqueia pacotes ativos cujo preço não financia a recompensa a partir da percentagem do cofre de clientes.';
comment on function public._package_offer_has_positive_margin(uuid, numeric, text, numeric) is
  'A revenda só é válida quando a parte do cofre de clientes cobre a recompensa do pacote.';

select public.deactivate_unsafe_ad_packages();


create or replace function public.public_platform_terms()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'auto_reward_enabled', fs.auto_reward_enabled,
    'reward_per_complete_usd', fs.reward_per_complete_usd,
    'store_charge_per_complete_usd', fs.store_charge_per_complete_usd,
    'store_vault_clients_pct', fs.store_vault_clients_pct,
    'withdrawal_limit_usd', fs.withdrawal_limit_usd,
    'withdrawal_fee_pct', fs.withdrawal_fee_pct,
    'withdrawal_sla_hours', fs.withdrawal_sla_hours,
    'min_watch_seconds', fs.min_watch_seconds,
    'kyc_verification_fee_usd', fs.kyc_verification_fee_usd,
    'terms_version', ps.terms_version,
    'privacy_version', ps.privacy_version,
    'kyc_required_for_withdrawal', true,
    'email_confirmation_required', ps.require_email_confirmation,
    'community_required', ps.community_required,
    'community_min_members', ps.community_min_members,
    'participation_enabled', fs.participation_enabled,
    'declaration_enabled', fs.declaration_enabled,
    'participation_requires_kyc', fs.participation_requires_kyc,
    'declaration_threshold_pct', fs.declaration_threshold_pct,
    'declaration_fee_pct', fs.declaration_fee_pct,
    'declaration_bonus_pct', fs.declaration_bonus_pct,
    'declaration_near_limit_pct', fs.declaration_near_limit_pct,
    'declaration_period_days', fs.declaration_period_days,
    'company_model_enabled', fs.company_model_enabled,
    'company_vault_tax_pct', fs.company_vault_tax_pct,
    'company_vault_participants_pct', fs.company_vault_participants_pct,
    'company_vault_profit_pct', fs.company_vault_profit_pct,
    'store_partner_commission_pct', fs.store_partner_commission_pct,
    'task_share_reward_usd', fs.task_share_reward_usd,
    'task_publish_reward_usd', fs.task_publish_reward_usd,
    'free_entry_enabled', fs.free_entry_enabled,
    'weekly_cycle_days', fs.weekly_cycle_days,
    'monthly_cycle_days', fs.monthly_cycle_days,
    'declaration_fee_stages', fs.declaration_fee_stages,
    'official_app_url', case when ps.official_app_enabled then nullif(ps.official_app_url, '') else null end,
    'official_app_version', ps.official_app_version,
    'official_app_enabled', ps.official_app_enabled,
    'official_app_updated_at', ps.official_app_updated_at
  )
  from public.finance_settings fs
  cross join public.platform_settings ps
  where fs.id = 1 and ps.id = 1;
$$;

revoke all on function public.public_platform_terms() from public;
grant execute on function public.public_platform_terms() to anon, authenticated;

notify pgrst, 'reload schema';
