-- 085: o backend só aceita preços abaixo do custo quando o assistente é desativado.
\set ON_ERROR_STOP on

insert into auth.users (id, email, raw_user_meta_data) values
  ('99999999-9999-9999-9999-999999999985', 'price-finance@test.ao', '{"full_name":"Price Finance","country":"Angola"}')
on conflict (id) do nothing;

insert into public.user_roles (user_id, role)
values ('99999999-9999-9999-9999-999999999985', 'finance')
on conflict do nothing;

select set_config('request.jwt.claim.sub', '99999999-9999-9999-9999-999999999985', false);
select set_config('request.jwt.claims', '{"aal":"aal2"}', false);

insert into public.currency_rates (currency, units_per_usd)
values ('AOA', 920)
on conflict (currency) do update set units_per_usd = excluded.units_per_usd;

update public.finance_settings
set auto_reward_enabled = true,
    reward_per_complete_usd = 0.095,
    store_charge_per_complete_usd = 0.02
where id = 1;

delete from public.ad_packages where code in ('assist-unsafe', 'assist-safe', 'assist-off', 'assist-no-rate');

do $$
declare
  v_id uuid;
  v_min numeric;
begin
  -- A chamada antiga, sem o parâmetro novo, continua a usar o assistente.
  begin
    perform public.admin_save_package(
      null, 'assist-unsafe', 'Pacote inseguro', 'Teste 085', 500, 'AOA', 100, 20, 7, 0.095, true, 0
    );
    raise exception 'O pacote inseguro foi aceite com o assistente ativo.';
  exception when sqlstate 'P0001' then
    if sqlerrm not like 'Preço abaixo do mínimo seguro%' then
      raise;
    end if;
  end;

  -- Mesmo com o assistente desativado, a tabela bloqueia o pacote ativo inseguro.
  begin
    perform public.admin_save_package(
      null, 'assist-off', 'Pacote livre', 'Teste 085', 500, 'AOA', 100, 20, 7, 0.095, true, 0, false
    );
    raise exception 'O pacote inseguro foi aceite com o assistente desativado.';
  exception when sqlstate '23514' then null;
  end;

  -- O preço mínimo para o Starter é 14 566,67 AOA (100 * 0.095 * 920 / 60%).
  select (public.admin_save_package(
    null, 'assist-safe', 'Pacote seguro', 'Teste 085', 15000, 'AOA', 100, 20, 7, 0.095, true, 0, true
  ))->>'id' into v_id;
  if v_id is null then
    raise exception 'O pacote com o preço mínimo seguro não foi criado.';
  end if;

  -- Uma moeda sem câmbio não pode ser guardada com o assistente ativo.
  begin
    perform public.admin_save_package(
      null, 'assist-no-rate', 'Sem câmbio', 'Teste 085', 1000, 'ZZZ', 100, 20, 7, 0.095, true, 0, true
    );
    raise exception 'O pacote sem câmbio foi aceite.';
  exception when sqlstate 'P0001' then
    if sqlerrm not like 'Câmbio não configurado%' then
      raise;
    end if;
  end;

  -- Sem recompensa configurada, não há custo de recompensa a proteger.
  update public.finance_settings
  set auto_reward_enabled = false, reward_per_complete_usd = 0
  where id = 1;
  select (public.admin_save_package(
    null, 'assist-no-rate', 'Sem recompensa', 'Teste 085', 500, 'AOA', 100, 20, 7, 0.095, true, 0, true
  ))->>'id' into v_id;
  if v_id is null then
    raise exception 'O pacote sem recompensa automática não foi criado.';
  end if;
  delete from public.ad_packages where code = 'assist-no-rate';
  update public.finance_settings
  set auto_reward_enabled = true, reward_per_complete_usd = 0.095
  where id = 1;

  select ceil(((100 * 0.095) / 0.6) * 920 * 100) / 100 into v_min;
  if v_min <> 14566.67 then
    raise exception 'O mínimo esperado era 14566.67, mas o cálculo deu %.', v_min;
  end if;
end
$$;

delete from public.ad_packages where code in ('assist-unsafe', 'assist-safe', 'assist-off', 'assist-no-rate');

select 'TikTok CashPay 085 PREÇO ASSISTIDO: OK' as resultado;
