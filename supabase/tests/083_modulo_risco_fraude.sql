-- Teste focado do módulo de risco e fraude (083).
\set ON_ERROR_STOP on

insert into auth.users (id, email, raw_user_meta_data) values
  ('99999999-9999-9999-9999-999999999991', 'risk-finance@test.ao', '{"full_name":"Risk Finance","country":"Angola"}'),
  ('99999999-9999-9999-9999-999999999992', 'risk-other@test.ao', '{"full_name":"Risk Other","country":"Angola"}')
on conflict (id) do nothing;

insert into public.user_roles (user_id, role)
values ('99999999-9999-9999-9999-999999999991', 'finance')
on conflict do nothing;

select set_config('request.jwt.claim.sub', '99999999-9999-9999-9999-999999999991', false);
select set_config('request.jwt.claims', '{"aal":"aal2"}', false);

do $$
declare
  v_id uuid;
  v_overview jsonb;
  v_hash text := repeat('a', 64);
begin
  v_id := public.admin_save_fraud_watch_account(
    null, 'Conta de teste 083', v_hash, '•••• 1234', 'BFA', 'Angola', 'AOA', 'high', 'Teste automático'
  );

  if not exists (
    select 1 from public.fraud_watch_accounts
    where id = v_id and account_hash = v_hash and status = 'active'
  ) then
    raise exception 'A conta de vigilância não foi criada corretamente.';
  end if;

  v_overview := public.admin_risk_overview(7);
  if not (v_overview ? 'days' and v_overview ? 'reserve_balance_usd' and v_overview ? 'active_watch_accounts') then
    raise exception 'O retrato de risco não devolveu os campos esperados: %', v_overview;
  end if;
  if (v_overview ->> 'active_watch_accounts')::int < 1 then
    raise exception 'O retrato não contou a conta ativa.';
  end if;

  perform public.admin_set_fraud_watch_status(v_id, 'inactive');
  if (select status from public.fraud_watch_accounts where id = v_id) <> 'inactive' then
    raise exception 'A conta não ficou inativa.';
  end if;

  begin
    perform public.admin_save_fraud_watch_account(
      null, 'Duplicada', v_hash, '•••• 1234', 'BFA', 'Angola', 'AOA', 'high', ''
    );
    raise exception 'A conta duplicada foi aceite.';
  exception when unique_violation then
    null;
  end;

  begin
    perform public.admin_save_fraud_watch_account(
      null, 'Hash inválido', 'abc', '•••• 0000', 'BFA', 'Angola', 'AOA', 'high', ''
    );
    raise exception 'O hash inválido foi aceite.';
  exception when sqlstate '22023' then
    null;
  end;

  perform set_config('request.jwt.claim.sub', '99999999-9999-9999-9999-999999999992', false);
  begin
    perform public.admin_risk_overview(7);
    raise exception 'Um utilizador sem permissão financeira leu o risco.';
  exception when insufficient_privilege then
    null;
  end;
end
$$;

select 'TikTok CashPay 083 RISCO: OK' as resultado;
