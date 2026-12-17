-- TikTok CashPay — 080 — Verifica as políticas de negação explícita.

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
    assert exists (
      select 1
      from pg_policies
      where schemaname = 'public'
        and tablename = v_table
        and policyname = v_table || '_sem_acesso'
        and cmd = 'ALL'
        and qual is not null
        and qual::text = 'false'
    ), format('política de negação em falta para %s', v_table);
  end loop;
end
$$;
