-- Recompensa por visualização/conclusão definida em 0,095 USD.
alter table public.finance_settings
  alter column reward_per_complete_usd set default 0.095;

alter table public.ad_packages
  alter column reward_per_view_usd set default 0.095;

update public.finance_settings
set reward_per_complete_usd = 0.095,
    updated_at = now()
where id = 1;

update public.ad_packages
set reward_per_view_usd = 0.095;
