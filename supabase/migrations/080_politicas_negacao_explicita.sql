-- TikTok CashPay — 080 — Políticas explícitas de negação.
--
-- Estas tabelas só são acedidas por funções SECURITY DEFINER. A política
-- explícita documenta a negação e evita que uma alteração futura de grants
-- abra acesso direto por engano.

do $$
declare
  v_table text;
begin
  foreach v_table in array array[
    'external_ad_manager_settings',
    'external_ad_requests',
    'external_payout_methods',
    'user_suspensions',
    'rpc_rate_limits'
  ]
  loop
    if to_regclass('public.' || v_table) is not null then
      execute format('drop policy if exists %I on public.%I', v_table || '_sem_acesso', v_table);
      execute format(
        'create policy %I on public.%I for all to anon, authenticated using (false) with check (false)',
        v_table || '_sem_acesso',
        v_table
      );
    end if;
  end loop;
end
$$;
