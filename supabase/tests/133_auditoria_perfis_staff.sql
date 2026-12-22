-- 133: staff deixa de ler perfis alheios diretamente.
\set ON_ERROR_STOP on

begin;

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
values
  ('00000000-0000-0000-0000-000000013301', 'qa-staff-reader@example.test', now(),
   '{"full_name":"QA Staff Reader","country":"Angola","currency":"AOA","terms_accepted":true,"age_confirmed":true}'::jsonb),
  ('00000000-0000-0000-0000-000000013302', 'qa-other-profile@example.test', now(),
   '{"full_name":"QA Other Profile","country":"Angola","currency":"AOA","terms_accepted":true,"age_confirmed":true}'::jsonb)
on conflict (id) do nothing;

insert into public.user_roles (user_id, role)
values ('00000000-0000-0000-0000-000000013301', 'admin')
on conflict do nothing;

update public.profiles
set iban = 'AO06000000000000000000001', bank_name = 'QA Bank', iban_holder = 'QA Other Profile'
where id = '00000000-0000-0000-0000-000000013302';

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000013301', false);
select set_config('request.jwt.claims', '{"aal":"aal2"}', false);
set role authenticated;

do $$
begin
  assert (select count(*) from public.profiles where id = '00000000-0000-0000-0000-000000013301') = 1,
    'staff deve continuar a ler o próprio perfil';
  assert (select count(*) from public.profiles where id = '00000000-0000-0000-0000-000000013302') = 0,
    'staff não deve ler perfis alheios diretamente';
end $$;

reset role;
rollback;

select 'TikTok CashPay 133 PERFIS STAFF: OK' as resultado;
