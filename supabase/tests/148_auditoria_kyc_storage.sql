-- 148: o KYC só pode ser submetido com o documento realmente no Storage.
\set ON_ERROR_STOP on

begin;

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
values
  ('00000000-0000-0000-0000-000000148001', 'kyc148@example.test', now(),
   '{"full_name":"KYC 148","country":"Angola","currency":"AOA","terms_accepted":true,"age_confirmed":true}'::jsonb)
on conflict (id) do nothing;

do $$
declare
  v_blocked boolean := false;
begin
  begin
    insert into public.kyc_verifications
      (user_id, full_name, date_of_birth, country, document_type, document_number, document_path)
    values
      ('00000000-0000-0000-0000-000000148001', 'KYC 148', '1990-01-01', 'Angola',
       'passport', 'P1480001', '00000000-0000-0000-0000-000000148001/nao-existe.pdf');
  exception when others then
    v_blocked := true;
  end;
  if not v_blocked then
    raise exception 'KYC sem ficheiro no Storage foi aceite';
  end if;
end $$;

insert into storage.objects (bucket_id, name)
values ('kyc-documents', '00000000-0000-0000-0000-000000148001/documento.pdf');

insert into public.kyc_verifications
  (user_id, full_name, date_of_birth, country, document_type, document_number, document_path)
values
  ('00000000-0000-0000-0000-000000148001', 'KYC 148', '1990-01-01', 'Angola',
   'passport', 'P1480001', '00000000-0000-0000-0000-000000148001/documento.pdf');

do $$
begin
  assert exists (
    select 1 from public.kyc_verifications
    where user_id = '00000000-0000-0000-0000-000000148001'
      and document_path = '00000000-0000-0000-0000-000000148001/documento.pdf'
  ), 'KYC válido não foi guardado';
end $$;

rollback;

select 'TikTok CashPay 148 KYC STORAGE: OK' as resultado;
