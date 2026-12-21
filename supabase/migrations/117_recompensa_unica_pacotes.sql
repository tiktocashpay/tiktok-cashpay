-- 117: a recompensa do pacote passa a ser a recompensa global de Distribuição.
-- Evita que o catálogo, o pagamento efetivo e a verificação de margem usem valores diferentes.

update public.ad_packages
set reward_per_view_usd = coalesce(
      (select reward_per_complete_usd from public.finance_settings where id = 1),
      reward_per_view_usd
    ),
    updated_at = now();

create or replace function public._sync_package_reward_from_finance()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_reward numeric;
begin
  select reward_per_complete_usd into v_reward
  from public.finance_settings
  where id = 1;

  if v_reward is not null then
    new.reward_per_view_usd := v_reward;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_sync_package_reward_from_finance on public.ad_packages;
create trigger trg_sync_package_reward_from_finance
before insert or update of reward_per_view_usd
on public.ad_packages
for each row execute function public._sync_package_reward_from_finance();

create or replace function public._sync_packages_reward_from_finance()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.ad_packages
  set reward_per_view_usd = new.reward_per_complete_usd,
      updated_at = now()
  where reward_per_view_usd is distinct from new.reward_per_complete_usd;
  return new;
end;
$$;

drop trigger if exists trg_sync_packages_reward_from_finance on public.finance_settings;
create trigger trg_sync_packages_reward_from_finance
after update of reward_per_complete_usd
on public.finance_settings
for each row execute function public._sync_packages_reward_from_finance();

notify pgrst, 'reload schema';
