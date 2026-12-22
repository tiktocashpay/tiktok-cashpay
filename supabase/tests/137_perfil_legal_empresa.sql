-- 137: dados societários estruturados no perfil da empresa.
\set ON_ERROR_STOP on

begin;

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
values (
  '00000000-0000-0000-0000-000000001370',
  'legal-finance@example.test',
  now(),
  '{"full_name":"Legal Finance","country":"Reino Unido","currency":"GBP","terms_accepted":true,"age_confirmed":true}'::jsonb
)
on conflict (id) do nothing;

insert into public.user_roles (user_id, role)
values ('00000000-0000-0000-0000-000000001370', 'finance')
on conflict (user_id, role) do nothing;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000001370', false);
select set_config('request.jwt.claims', '{"aal":"aal2","sub":"00000000-0000-0000-0000-000000001370"}', false);

do $$
declare
  v_profile jsonb;
begin
  v_profile := public.admin_save_company_profile(jsonb_build_object(
    'display_name', 'TikTok CashPay',
    'legal_name', 'TITIK CASHPAY LTD',
    'tax_id', 'TESTE-137',
    'email', 'legal@example.test',
    'phone', '+44 20 0000 0000',
    'address', 'Terrace, London, ZZ1 1ZZ, England',
    'company_type', 'Private company limited by shares',
    'registered_office', 'Terrace, London, ZZ1 1ZZ, England',
    'sic_code', '73110',
    'director_name', 'Michael Kim',
    'website', 'https://tiktokcashpay.github.io/tiktok-cashpay',
    'description', 'Teste 137',
    'logo_url', ''
  ));

  assert v_profile ->> 'legal_name' = 'TITIK CASHPAY LTD', 'razão social não guardada';
  assert v_profile ->> 'company_type' = 'Private company limited by shares', 'tipo não guardado';
  assert v_profile ->> 'sic_code' = '73110', 'SIC não guardado';
  assert v_profile ->> 'director_name' = 'Michael Kim', 'diretor não guardado';
  assert v_profile ->> 'registered_office' = 'Terrace, London, ZZ1 1ZZ, England', 'sede não guardada';
end $$;

rollback;

select 'TikTok CashPay 137 PERFIL LEGAL: OK' as resultado;
