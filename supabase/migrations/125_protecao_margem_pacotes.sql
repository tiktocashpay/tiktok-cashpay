-- 125: impede ativar, criar ou atualizar pacotes cujo preço não cobre o
-- custo bruto das recompensas. A regra é aplicada na tabela, por isso vale
-- também quando o administrador desativa o assistente de preços ou usa
-- admin_save_package diretamente.

create or replace function public.enforce_ad_package_margin()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_rate numeric;
begin
  if not coalesce(new.is_active, false) then
    return new;
  end if;
  if coalesce(new.total_views, 0) <= 0 or coalesce(new.reward_per_view_usd, 0) <= 0 then
    return new;
  end if;

  select r.units_per_usd into v_rate
  from public.currency_rates r
  where r.currency = new.currency;

  if v_rate is null or v_rate <= 0 then
    raise exception 'Câmbio não configurado para %.', new.currency using errcode = '23514';
  end if;

  if new.price_amount / v_rate < new.total_views * new.reward_per_view_usd then
    raise exception
      'O pacote % não pode ficar ativo: o preço não cobre o custo bruto das recompensas.',
      new.code using errcode = '23514';
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_ad_package_margin() from public, anon, authenticated;

drop trigger if exists trg_enforce_ad_package_margin on public.ad_packages;
drop trigger if exists trg_validate_ad_package_margin on public.ad_packages;
create trigger trg_validate_ad_package_margin
before insert or update of price_amount, currency, total_views, reward_per_view_usd, is_active
on public.ad_packages
for each row execute function public.enforce_ad_package_margin();

select public.deactivate_unsafe_ad_packages();

comment on function public.enforce_ad_package_margin() is
  'Bloqueia pacotes ativos cujo preço convertido para USD não cobre total_views * reward_per_view_usd.';
