-- 085: o assistente de preços passa a ser validado no backend.
-- O parâmetro p_price_assistant é enviado pelo admin. Quando é true (omissão),
-- o pacote não pode ser guardado abaixo do custo real de recompensas.

drop function if exists public.admin_save_package(
  uuid, text, text, text, numeric, text, integer, integer, integer, numeric, boolean, integer
);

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
  v_settings public.finance_settings;
  v_rate numeric;
  v_reward_usd numeric;
  v_charge_usd numeric;
  v_net_per_view_usd numeric;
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

  if coalesce(p_price_assistant, true) then
    select * into v_settings from public.finance_settings where id = 1;
    if v_settings.id is null then
      raise exception 'Configuração financeira em falta.' using errcode = 'P0001';
    end if;

    v_reward_usd := case
      when coalesce(v_settings.auto_reward_enabled, false) then coalesce(v_settings.reward_per_complete_usd, 0)
      else 0
    end;
    v_charge_usd := coalesce(v_settings.store_charge_per_complete_usd, 0);
    v_net_per_view_usd := v_charge_usd - v_reward_usd;
    v_min_revenue_usd := greatest(0, -v_net_per_view_usd * p_total_views);

    if v_min_revenue_usd > 0 then
      select units_per_usd into v_rate from public.currency_rates where currency = v_currency;
      if v_rate is null or v_rate <= 0 then
        raise exception 'Câmbio não configurado para %.', v_currency using errcode = 'P0001';
      end if;
      if p_price_amount / v_rate + v_net_per_view_usd * p_total_views < 0 then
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

grant execute on function public.admin_save_package(
  uuid, text, text, text, numeric, text, integer, integer, integer, numeric, boolean, integer, boolean
) to authenticated;
