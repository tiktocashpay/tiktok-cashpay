-- 123: auditoria da desativação de pacotes abaixo do custo bruto.
\set ON_ERROR_STOP on

begin;

insert into public.currency_rates (currency, units_per_usd)
values ('AOA', 920)
on conflict (currency) do update set units_per_usd = excluded.units_per_usd;

delete from public.ad_packages where code in ('qa_below_cost', 'qa_valid_cost', 'qa_no_rate');

-- A migração 125 impede criar pacotes ativos abaixo do custo. Para testar a
-- função de limpeza de linhas legadas, o trigger é desativado só neste teste.
alter table public.ad_packages disable trigger trg_validate_ad_package_margin;

insert into public.ad_packages
  (code, name, price_amount, currency, total_views, duration_days, reward_per_view_usd, is_active)
values
  ('qa_below_cost', 'QA abaixo do custo', 100, 'AOA', 100, 7, 0.095, true),
  ('qa_valid_cost', 'QA custo válido', 10000, 'AOA', 100, 7, 0.095, true),
  ('qa_no_rate', 'QA sem câmbio', 10000, 'ZZZ', 100, 7, 0.095, true);

select public.deactivate_unsafe_ad_packages();

do $$
begin
  if (select is_active from public.ad_packages where code = 'qa_below_cost') then
    raise exception 'o pacote abaixo do custo continua ativo';
  end if;
  if not (select is_active from public.ad_packages where code = 'qa_valid_cost') then
    raise exception 'o pacote com custo coberto foi desativado';
  end if;
  if (select is_active from public.ad_packages where code = 'qa_no_rate') then
    raise exception 'o pacote sem câmbio continua ativo';
  end if;
end $$;

delete from public.ad_packages where code in ('qa_below_cost', 'qa_valid_cost', 'qa_no_rate');

rollback;
