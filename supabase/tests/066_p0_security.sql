-- 066: confirmação de email, termos/idade, KYC e recuperação de dispositivo.

\set ON_ERROR_STOP on

insert into auth.users (id, email, raw_user_meta_data) values
  ('66666666-6666-6666-6666-666666666666', 'p0-user@test.ao',
   '{"full_name":"P0 User","country":"Reino Unido","currency":"GBP"}'),
  ('77777777-7777-7777-7777-777777777777', 'p0-admin@test.ao',
   '{"full_name":"P0 Admin","country":"Reino Unido","currency":"GBP"}')
on conflict (id) do nothing;

insert into public.user_roles (user_id, role)
values ('77777777-7777-7777-7777-777777777777', 'admin')
on conflict (user_id, role) do nothing;

do $$
begin
  assert not (select require_email_confirmation from public.platform_settings where id = 1),
    'confirmação de email deve estar desativada';
end
$$;

insert into storage.objects (bucket_id, name)
values ('kyc-documents', '66666666-6666-6666-6666-666666666666/documento.pdf')
on conflict do nothing;

select set_config('request.jwt.claim.sub', '66666666-6666-6666-6666-666666666666', false);
set role authenticated;

do $$
declare
  v_profile public.profiles;
  v_status jsonb;
begin
  perform public.accept_legal_terms('2026-12-15', true);
  select * into v_profile from public.profiles where id = auth.uid();
  assert v_profile.terms_accepted_at is not null, 'termos aceites';
  assert v_profile.age_confirmed_at is not null, 'idade confirmada';

  perform public.submit_kyc(jsonb_build_object(
    'full_name', 'P0 User Legal',
    'date_of_birth', '1990-01-01',
    'country', 'Reino Unido',
    'document_type', 'passport',
    'document_number', 'P0123456',
    'document_path', auth.uid()::text || '/documento.pdf',
    'tiktok_url', 'https://www.tiktok.com/@p0user',
    'profile_photo_path', auth.uid()::text || '/foto.jpg'
  ));
  select * into v_profile from public.profiles where id = auth.uid();
  assert v_profile.kyc_status = 'pending', 'KYC fica pendente';

  v_status := public.my_kyc_status();
  assert v_status ->> 'status' = 'pending', 'estado KYC visível';

  perform public.link_viewer_ref('p0-device-old-123');
  perform public.repair_viewer_ref('p0-device-new-456');
  select * into v_profile from public.profiles where id = auth.uid();
  assert v_profile.viewer_ref = 'p0-device-new-456', 'dispositivo recuperado';

  begin
    perform public.repair_viewer_ref('p0-device-third-789');
    assert false, 'segunda recuperação em 30 dias deve falhar';
  exception when others then
    null;
  end;
end
$$;

reset role;

select set_config('request.jwt.claim.sub', '77777777-7777-7777-7777-777777777777', false);
set role authenticated;

do $$
declare
  v_queue jsonb;
  v_reserves jsonb;
  v_ready jsonb;
begin
  v_queue := public.admin_kyc_queue();
  assert jsonb_array_length(v_queue) >= 1, 'fila KYC contém o pedido';

  perform public.admin_review_kyc('66666666-6666-6666-6666-666666666666', 'verified', 'Documento verificado');

  v_reserves := public.admin_reserve_overview();
  assert jsonb_typeof(v_reserves) = 'array', 'reservas por moeda disponíveis';

  v_ready := public.platform_launch_readiness();
  assert (v_ready ? 'active_bank_accounts'), 'prontidão inclui bancos';
  assert (v_ready ? 'reserve_funded_currencies'), 'prontidão inclui reservas';
  assert (v_ready ? 'company_legal_complete'), 'prontidão inclui dados legais';
end
$$;

reset role;

do $$
begin
  assert (select kyc_status from public.profiles where id = '66666666-6666-6666-6666-666666666666') = 'verified',
    'KYC aprovado';
  assert not has_function_privilege('anon', 'public.submit_kyc(jsonb)', 'EXECUTE'),
    'anon não submete KYC';
  assert not has_function_privilege('anon', 'public.repair_viewer_ref(text)', 'EXECUTE'),
    'anon não repara viewer_ref';
  assert not has_function_privilege('anon', 'public.admin_kyc_queue()', 'EXECUTE'),
    'anon não vê fila KYC';
  assert not has_function_privilege('anon', 'public.request_user_withdrawal(numeric, text, text)', 'EXECUTE'),
    'anon não pede levantamentos';
  assert has_function_privilege('anon', 'public.public_platform_terms()', 'EXECUTE'),
    'termos públicos disponíveis sem sessão';
end
$$;

select 'TikTok CashPay 066 P0 SECURITY: OK' as resultado;
