-- 132: política de margem configurável e auditada.
\set ON_ERROR_STOP on

begin;

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
values
  ('00000000-0000-0000-0000-000000013201', 'qa-margin-policy@example.test', now(),
   '{"full_name":"QA Margin Policy","country":"Angola","currency":"AOA","terms_accepted":true,"age_confirmed":true}'::jsonb)
on conflict (id) do nothing;

insert into public.user_roles (user_id, role)
values ('00000000-0000-0000-0000-000000013201', 'finance')
on conflict do nothing;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000013201', false);
select set_config('request.jwt.claims', '{"aal":"aal2"}', false);

insert into public.currency_rates (currency, units_per_usd)
values ('AOA', 920)
on conflict (currency) do update set units_per_usd = excluded.units_per_usd;

update public.finance_settings
set package_margin_enforced = true
where id = 1;

delete from public.ad_packages where code = 'qa-margin-policy';

do $$
begin
  assert public.admin_package_margin_policy(), 'a política devia começar ativa';
  begin
    insert into public.ad_packages
      (code, name, price_amount, currency, total_views, duration_days, reward_per_view_usd, is_active)
    values ('qa-margin-policy', 'QA política', 100, 'AOA', 100, 7, 0.095, true);
    raise exception 'pacote inseguro aceite com política ativa';
  exception when sqlstate '23514' then null;
  end;
end $$;

select public.admin_set_package_margin_policy(false);
do $$
begin
  assert not public.admin_package_margin_policy(), 'a política devia ficar desativada';
  insert into public.ad_packages
    (code, name, price_amount, currency, total_views, duration_days, reward_per_view_usd, is_active)
  values ('qa-margin-policy', 'QA política', 100, 'AOA', 100, 7, 0.095, true);
  assert exists (
    select 1 from public.audit_logs
    where action = 'finance.package_margin_policy'
      and after ->> 'package_margin_enforced' = 'false'
  ), 'a alteração da política devia ficar auditada';
end $$;

select public.admin_set_package_margin_policy(true);
do $$
begin
  assert public.admin_package_margin_policy(), 'a política devia voltar a ativa';
  begin
    update public.ad_packages set is_active = true where code = 'qa-margin-policy';
    raise exception 'reativação insegura aceite com política ativa';
  exception when sqlstate '23514' then null;
  end;
end $$;

rollback;

select 'TikTok CashPay 132 POLÍTICA DE MARGEM: OK' as resultado;
