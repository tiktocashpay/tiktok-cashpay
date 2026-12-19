-- 108: impede ofertas e compras de pacotes com margem negativa.
-- O painel já mostrava "Abaixo do custo", mas a regra não era aplicada no
-- servidor. A receita da plataforma é a revenda menos a comissão da loja; a
-- recompensa é paga por visualização concluída.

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
  v_charge_usd numeric;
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
  v_revenue_usd := (coalesce(p_resale_amount, 0) / v_units) * (1 - least(100, greatest(0, coalesce(p_commission_pct, 0))) / 100);
  v_charge_usd := coalesce(v_package.total_views, 0) * coalesce((select store_charge_per_complete_usd from public.finance_settings where id = 1), 0);
  v_reward_usd := coalesce(v_package.total_views, 0) * coalesce(v_package.reward_per_view_usd, 0);
  return v_revenue_usd + v_charge_usd + 0.005 >= v_reward_usd;
end;
$$;

revoke all on function public._package_offer_has_positive_margin(uuid, numeric, text, numeric) from public, anon;

create or replace function public._validate_package_offer_margin()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.is_active and not public._package_offer_has_positive_margin(
    new.package_id, new.resale_amount, new.currency, new.commission_pct
  ) then
    raise exception 'Preço de revenda abaixo do custo de recompensas. Aumente o preço ou reduza a recompensa.'
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_validate_package_offer_margin on public.store_package_offers;
create trigger trg_validate_package_offer_margin
before insert or update of resale_amount, currency, commission_pct, is_active, package_id
on public.store_package_offers
for each row execute function public._validate_package_offer_margin();

create or replace function public._validate_package_purchase_margin()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public._package_offer_has_positive_margin(
    new.package_id, new.amount, new.currency, new.commission_pct
  ) then
    raise exception 'Pacote com margem negativa. A compra foi bloqueada; contacte o suporte.'
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_validate_package_purchase_margin on public.package_purchases;
create trigger trg_validate_package_purchase_margin
before insert on public.package_purchases
for each row execute function public._validate_package_purchase_margin();

notify pgrst, 'reload schema';
