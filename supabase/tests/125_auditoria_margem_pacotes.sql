-- 125: auditoria da proteção permanente de margem dos pacotes.
\set ON_ERROR_STOP on

begin;

insert into public.currency_rates (currency, units_per_usd)
values ('AOA', 920)
on conflict (currency) do update set units_per_usd = excluded.units_per_usd;

delete from public.ad_packages
where code in ('qa_margin_unsafe', 'qa_margin_safe', 'qa_margin_rpc');

-- 1. Um pacote ativo abaixo do custo não pode ser inserido.
do $$
begin
  begin
    insert into public.ad_packages
      (code, name, price_amount, currency, total_views, duration_days, reward_per_view_usd, is_active)
    values ('qa_margin_unsafe', 'QA margem insegura', 100, 'AOA', 100, 7, 0.095, true);
    raise exception 'o insert de pacote ativo inseguro passou';
  exception
    when sqlstate '23514' then null;
    when others then
      if sqlerrm like 'o insert de pacote ativo inseguro passou%' then raise; end if;
  end;
end $$;

-- 2. Inativo é permitido; a ativação posterior é bloqueada.
insert into public.ad_packages
  (code, name, price_amount, currency, total_views, duration_days, reward_per_view_usd, is_active)
values ('qa_margin_unsafe', 'QA margem insegura', 100, 'AOA', 100, 7, 0.095, false);

do $$
begin
  begin
    update public.ad_packages set is_active = true where code = 'qa_margin_unsafe';
    raise exception 'a ativação de pacote inseguro passou';
  exception
    when sqlstate '23514' then null;
    when others then
      if sqlerrm like 'a ativação de pacote inseguro passou%' then raise; end if;
  end;
end $$;

-- 3. Um pacote com margem válida continua a poder ficar ativo.
insert into public.ad_packages
  (code, name, price_amount, currency, total_views, duration_days, reward_per_view_usd, is_active)
values ('qa_margin_safe', 'QA margem válida', 20000, 'AOA', 100, 7, 0.095, true);

-- 4. Uma atualização de um pacote ativo para um preço inseguro é bloqueada.
do $$
begin
  begin
    update public.ad_packages set price_amount = 100 where code = 'qa_margin_safe';
    raise exception 'a atualização para preço inseguro passou';
  exception
    when sqlstate '23514' then null;
    when others then
      if sqlerrm like 'a atualização para preço inseguro passou%' then raise; end if;
  end;
end $$;

-- 5. admin_save_package com o assistente desligado continua sujeito à regra.
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
values
  ('00000000-0000-0000-0000-000000012501', 'qa-margem@example.test', now(),
   '{"full_name":"QA Margem","country":"Angola","currency":"AOA","terms_accepted":true,"age_confirmed":true}'::jsonb)
on conflict (id) do nothing;

insert into public.user_roles (user_id, role)
values ('00000000-0000-0000-0000-000000012501', 'admin')
on conflict do nothing;

select set_config('request.jwt.claims', '{"aal":"aal2"}', false);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000012501', false);

set role authenticated;

do $$
begin
  begin
    perform public.admin_save_package(
      null, 'qa_margin_rpc', 'QA RPC inseguro', '', 100, 'AOA', 100, 10, 7, 0.095, true, 0, false
    );
    raise exception 'admin_save_package aceitou pacote inseguro com assistente desligado';
  exception
    when sqlstate '23514' then null;
    when others then
      if sqlerrm like 'admin_save_package aceitou pacote inseguro%' then raise; end if;
  end;
end $$;

reset role;

delete from public.user_roles where user_id = '00000000-0000-0000-0000-000000012501';
delete from public.ad_packages where code in ('qa_margin_unsafe', 'qa_margin_safe', 'qa_margin_rpc');
delete from auth.users where id = '00000000-0000-0000-0000-000000012501';

rollback;
