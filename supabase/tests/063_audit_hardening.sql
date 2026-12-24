-- 063: dados de recebimento do próprio perfil e ligação do dispositivo.

\set ON_ERROR_STOP on

insert into auth.users (id, email, raw_user_meta_data) values
  ('99999999-9999-9999-9999-999999999999', 'audit-hardening@test.ao',
   '{"full_name":"Audit Hardening","country":"Reino Unido"}')
on conflict (id) do nothing;

update public.profiles
set created_at = now() - interval '20 minutes'
where id = '99999999-9999-9999-9999-999999999999';

select set_config('request.jwt.claim.sub', '99999999-9999-9999-9999-999999999999', false);

set role authenticated;

do $$
declare
  v_profile public.profiles;
begin
  update public.profiles
  set iban = 'GB00 0000 0000 0000 0000 00',
      bank_name = 'Banco de Auditoria',
      iban_holder = 'Audit Hardening'
  where id = '99999999-9999-9999-9999-999999999999';

  select * into v_profile from public.profiles
  where id = '99999999-9999-9999-9999-999999999999';
  assert v_profile.iban = 'GB00000000000000000000', 'IBAN normalizado e atualizado pelo próprio';
  assert v_profile.bank_name = 'Banco de Auditoria', 'banco atualizado pelo próprio';
  assert v_profile.iban_holder = 'Audit Hardening', 'titular atualizado pelo próprio';

  perform public.link_viewer_ref('audit-viewer-one-123');
  select * into v_profile from public.profiles
  where id = '99999999-9999-9999-9999-999999999999';
  assert v_profile.viewer_ref = 'audit-viewer-one-123', 'primeiro dispositivo ligado';

  perform public.link_viewer_ref('audit-viewer-two-456');
  select * into v_profile from public.profiles
  where id = '99999999-9999-9999-9999-999999999999';
  assert v_profile.viewer_ref = 'audit-viewer-one-123', 'dispositivo não pode ser reatribuído';

  begin
    update public.profiles
    set viewer_ref = 'audit-viewer-three-789'
    where id = '99999999-9999-9999-9999-999999999999';
    assert false, 'viewer_ref não deve ser atualizável diretamente';
  exception when insufficient_privilege then
    null;
  end;
end
$$;

reset role;

select 'TikTok CashPay 063 AUDIT HARDENING: OK' as resultado;
