-- 140: dados bancários opcionais não podem bloquear o perfil.
\set ON_ERROR_STOP on

begin;

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
values (
  '00000000-0000-0000-0000-000000001400',
  'sem-banco-140@example.test',
  now(),
  '{"full_name":"Sem Banco 140","country":"Angola","currency":"AOA","terms_accepted":true,"age_confirmed":true}'::jsonb
)
on conflict (id) do nothing;

update public.profiles
set iban = '', bank_name = '', iban_holder = ''
where id = '00000000-0000-0000-0000-000000001400';

do $$
declare
  v_profile public.profiles;
begin
  select * into v_profile from public.profiles
  where id = '00000000-0000-0000-0000-000000001400';

  assert v_profile.iban is null, 'IBAN vazio devia ficar null';
  assert v_profile.bank_name is null, 'banco vazio devia ficar null';
  assert v_profile.iban_holder is null, 'titular vazio devia ficar null';
end $$;

update public.profiles
set iban = 'ao06 0000 0000 0000 0000 0000 1',
    bank_name = '  BAI  ',
    iban_holder = '  Titular 140  '
where id = '00000000-0000-0000-0000-000000001400';

do $$
declare
  v_profile public.profiles;
begin
  select * into v_profile from public.profiles
  where id = '00000000-0000-0000-0000-000000001400';

  assert v_profile.iban = 'AO06000000000000000000001', 'IBAN devia ficar normalizado';
  assert v_profile.bank_name = 'BAI', 'banco devia ficar sem espaços';
  assert v_profile.iban_holder = 'Titular 140', 'titular devia ficar sem espaços';
end $$;

rollback;
