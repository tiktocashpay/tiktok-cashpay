-- 126: o assistente de preços usa o custo bruto das recompensas.
\set ON_ERROR_STOP on

begin;

insert into public.currency_rates (currency, units_per_usd)
values ('AOA', 920)
on conflict (currency) do update set units_per_usd = excluded.units_per_usd;

update public.finance_settings
set reward_per_complete_usd = 0.095
where id = 1;

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
values
  ('00000000-0000-0000-0000-000000012601', 'qa-preco-126@example.test', now(),
   '{"full_name":"QA Preço 126","country":"Angola","currency":"AOA","terms_accepted":true,"age_confirmed":true}'::jsonb)
on conflict (id) do nothing;

insert into public.user_roles (user_id, role)
values ('00000000-0000-0000-0000-000000012601', 'admin')
on conflict do nothing;

select set_config('request.jwt.claims', '{"aal":"aal2"}', false);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000012601', false);

do $$
declare
  v_package jsonb;
begin
  begin
    perform public.admin_save_package(
      null, 'qa_126_unsafe', 'QA 126 inseguro', '', 14566.66, 'AOA', 100, 100, 7, 0.095,
      true, 0, true
    );
    raise exception 'o assistente aceitou preço abaixo do custo bruto';
  exception
    when sqlstate 'P0001' then
      if sqlerrm not like '%mínimo seguro%' then raise; end if;
  end;

  v_package := public.admin_save_package(
    null, 'qa_126_safe', 'QA 126 seguro', '', 14566.67, 'AOA', 100, 100, 7, 0.095,
    true, 0, true
  );

  if (v_package ->> 'price_amount')::numeric <> 14566.67 then
    raise exception 'pacote seguro não foi guardado com o preço esperado';
  end if;
end $$;

delete from public.ad_packages where code in ('qa_126_unsafe', 'qa_126_safe');
delete from public.user_roles where user_id = '00000000-0000-0000-0000-000000012601';
delete from auth.users where id = '00000000-0000-0000-0000-000000012601';

rollback;
