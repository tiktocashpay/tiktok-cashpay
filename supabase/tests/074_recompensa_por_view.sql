begin;

do $$
declare
  v_reward numeric;
  v_packages integer;
begin
  select reward_per_complete_usd into v_reward
  from public.finance_settings
  where id = 1;

  if v_reward <> 0.095 then
    raise exception 'recompensa global errada: %', v_reward;
  end if;

  select count(*) into v_packages
  from public.ad_packages
  where reward_per_view_usd <> 0.095;

  if v_packages > 0 then
    raise exception '% pacotes com recompensa diferente de 0,095 USD', v_packages;
  end if;
end $$;

rollback;
