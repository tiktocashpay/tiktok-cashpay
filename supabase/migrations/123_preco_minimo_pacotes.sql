-- 123: desativa pacotes ativos cujo preço não cobre o custo bruto das
-- recompensas. O cálculo usa o câmbio configurado e não desconta a taxa da
-- loja, para que nenhum pacote ativo fique exposto a prejuízo operacional.

create or replace function public.deactivate_unsafe_ad_packages()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_total integer := 0;
  v_count integer := 0;
begin
  update public.ad_packages p
  set is_active = false
  from public.currency_rates r
  where r.currency = p.currency
    and p.is_active
    and p.total_views > 0
    and p.reward_per_view_usd > 0
    and (p.price_amount / r.units_per_usd) < (p.total_views * p.reward_per_view_usd);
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

select public.deactivate_unsafe_ad_packages();

comment on function public.deactivate_unsafe_ad_packages() is
  'Desativa pacotes ativos cujo preço convertido para USD não cobre total_views * reward_per_view_usd.';
