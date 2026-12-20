-- 094: auditoria do fluxo de assinatura da loja.
-- Cobre o caminho abre/fecha: pedido -> comprovativo -> revisão -> ativação.
\set ON_ERROR_STOP on

begin;

select set_config('request.jwt.claims', '{"aal":"aal2"}', false);

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
values
  ('00000000-0000-0000-0000-000000000101', 'owner-audit@example.test', now(),
   '{"full_name":"Owner Audit","country":"Angola","currency":"AOA","terms_accepted":true,"age_confirmed":true}'::jsonb),
  ('00000000-0000-0000-0000-000000000102', 'owner-happy@example.test', now(),
   '{"full_name":"Owner Happy","country":"Angola","currency":"AOA","terms_accepted":true,"age_confirmed":true}'::jsonb),
  ('00000000-0000-0000-0000-000000000103', 'owner-reject@example.test', now(),
   '{"full_name":"Owner Reject","country":"Angola","currency":"AOA","terms_accepted":true,"age_confirmed":true}'::jsonb),
  ('00000000-0000-0000-0000-000000000104', 'finance-audit@example.test', now(),
   '{"full_name":"Finance Audit","country":"Angola","currency":"AOA","terms_accepted":true,"age_confirmed":true}'::jsonb),
  ('00000000-0000-0000-0000-000000000105', 'admin-audit@example.test', now(),
   '{"full_name":"Admin Audit","country":"Angola","currency":"AOA","terms_accepted":true,"age_confirmed":true}'::jsonb)
on conflict (id) do nothing;

insert into public.user_roles (user_id, role)
values
  ('00000000-0000-0000-0000-000000000104', 'finance'),
  ('00000000-0000-0000-0000-000000000105', 'admin')
on conflict (user_id, role) do nothing;

update public.profiles
set created_at = now() - interval '11 minutes'
where id in (
  '00000000-0000-0000-0000-000000000101',
  '00000000-0000-0000-0000-000000000102',
  '00000000-0000-0000-0000-000000000103',
  '00000000-0000-0000-0000-000000000104',
  '00000000-0000-0000-0000-000000000105'
);

insert into public.platform_bank_accounts
  (country, bank_name, account_holder, currency, account_number, method, status)
values
  ('Angola', 'Banco Auditoria', 'TikTok CashPay', 'AOA', 'AO00000000000000000000099', 'iban', 'active')
on conflict do nothing;

update public.platform_settings
set community_required = true,
    community_min_members = 100
where id = 1;

-- 1. Confirmar sem comprovativo deve ser bloqueado ---------------------------

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000101', false);
select public.create_store_request_v3(
  'Loja Sem Comprovativo', 'Descrição suficientemente longa para o teste.', 'Angola',
  'loja_semestral', 'whatsapp', 'https://chat.whatsapp.com/AUDITSEMPROOF',
  'Comunidade Sem Comprovativo', 150, true, null
);

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000104', false);
do $$
declare
  v_payment_id uuid;
  v_confirmed boolean := false;
begin
  select id into v_payment_id
  from public.store_join_payments
  where store_id = (select id from public.stores where owner_id = '00000000-0000-0000-0000-000000000101');

  begin
    perform public.admin_review_join(v_payment_id, 'confirmed', 'Tentativa sem comprovativo');
    v_confirmed := true;
  exception when others then
    null;
  end;

  if v_confirmed then
    raise exception 'assinatura foi confirmada sem comprovativo';
  end if;
end $$;

-- 2. Rejeição e reabertura com novo comprovativo -----------------------------

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000103', false);
select public.create_store_request_v3(
  'Loja Rejeitada', 'Descrição suficientemente longa para o teste.', 'Angola',
  'loja_semestral', 'whatsapp', 'https://chat.whatsapp.com/AUDITREJECT',
  'Comunidade Rejeitada', 150, true, null
);

do $$
declare
  v_payment public.store_join_payments;
  v_proof text;
begin
  select * into v_payment
  from public.store_join_payments
  where store_id = (select id from public.stores where owner_id = '00000000-0000-0000-0000-000000000103');

  v_proof := v_payment.store_id::text || '/comprovativo.pdf';
  insert into storage.objects (bucket_id, name) values ('join-proofs', v_proof);

  perform public.submit_join_proof(v_payment.store_id, 'REF-REJEITADA-1', current_date, v_proof, v_payment.bank_account_id);

  select * into v_payment from public.store_join_payments where id = v_payment.id;
  if v_payment.status <> 'proof_submitted' then raise exception 'comprovativo não mudou o estado: %', v_payment.status; end if;
  if (select status from public.stores where id = v_payment.store_id) <> 'under_review' then raise exception 'loja não entrou em análise'; end if;
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000104', false);
select public.admin_review_join(
  (select id from public.store_join_payments where store_id = (select id from public.stores where owner_id = '00000000-0000-0000-0000-000000000103')),
  'rejected', 'Comprovativo ilegível'
);

do $$
declare
  v_store_status text;
  v_payment_status text;
begin
  select status into v_store_status from public.stores where owner_id = '00000000-0000-0000-0000-000000000103';
  select status into v_payment_status from public.store_join_payments where store_id = (select id from public.stores where owner_id = '00000000-0000-0000-0000-000000000103');
  if v_store_status <> 'rejected' then raise exception 'loja rejeitada com estado errado: %', v_store_status; end if;
  if v_payment_status <> 'rejected' then raise exception 'pagamento rejeitado com estado errado: %', v_payment_status; end if;
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000103', false);
do $$
declare
  v_payment public.store_join_payments;
  v_proof text;
begin
  select * into v_payment from public.store_join_payments
  where store_id = (select id from public.stores where owner_id = '00000000-0000-0000-0000-000000000103');
  v_proof := v_payment.store_id::text || '/comprovativo-2.pdf';
  insert into storage.objects (bucket_id, name) values ('join-proofs', v_proof);
  perform public.submit_join_proof(v_payment.store_id, 'REF-REJEITADA-2', current_date, v_proof, v_payment.bank_account_id);
  if (select status from public.store_join_payments where id = v_payment.id) <> 'proof_submitted' then
    raise exception 'reenvio após rejeição não reabriu o pedido';
  end if;
end $$;

-- 2.1. Comprovativo em análise não pode ser trocado --------------------------

do $$
declare
  v_payment public.store_join_payments;
  v_blocked boolean := false;
begin
  select * into v_payment from public.store_join_payments
  where store_id = (select id from public.stores where owner_id = '00000000-0000-0000-0000-000000000103');
  begin
    perform public.submit_join_proof(v_payment.store_id, 'REF-REJEITADA-3', current_date, v_payment.proof_path, v_payment.bank_account_id);
  exception when others then
    v_blocked := true;
  end;
  if not v_blocked then raise exception 'pedido em análise aceitou troca de comprovativo'; end if;
end $$;

-- 2.2. Comprovativo removido do Storage não pode ser confirmado --------------

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000104', false);
do $$
declare
  v_payment public.store_join_payments;
  v_confirmed boolean := false;
begin
  select * into v_payment from public.store_join_payments
  where store_id = (select id from public.stores where owner_id = '00000000-0000-0000-0000-000000000103');
  delete from storage.objects where bucket_id = 'join-proofs' and name = v_payment.proof_path;

  begin
    perform public.admin_review_join(v_payment.id, 'confirmed', 'Tentativa sem ficheiro');
    v_confirmed := true;
  exception when others then
    null;
  end;

  if v_confirmed then raise exception 'assinatura foi confirmada sem ficheiro no Storage'; end if;
  if (select status from public.store_join_payments where id = v_payment.id) <> 'proof_submitted' then
    raise exception 'estado mudou após confirmação inválida';
  end if;

  update public.store_join_payments
  set proof_path = 'purged:' || proof_path
  where id = v_payment.id;

  perform public.admin_review_join(v_payment.id, 'confirmed', 'Histórico auditado após retenção');
  if (select status from public.store_join_payments where id = v_payment.id) <> 'confirmed' then
    raise exception 'pedido purgado não fechou após revisão';
  end if;
end $$;

-- 3. Caminho completo: comprovativo, comunidade e pagamento ------------------

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000102', false);
select public.create_store_request_v3(
  'Loja Completa', 'Descrição suficientemente longa para o teste.', 'Angola',
  'loja_semestral', 'whatsapp', 'https://chat.whatsapp.com/AUDITHAPPY',
  'Comunidade Completa', 150, true, null
);

do $$
declare
  v_payment public.store_join_payments;
  v_proof text;
begin
  select * into v_payment from public.store_join_payments
  where store_id = (select id from public.stores where owner_id = '00000000-0000-0000-0000-000000000102');
  v_proof := v_payment.store_id::text || '/comprovativo-happy.pdf';
  insert into storage.objects (bucket_id, name) values ('join-proofs', v_proof);
  perform public.submit_join_proof(v_payment.store_id, 'REF-HAPPY-1', current_date, v_proof, v_payment.bank_account_id);
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000105', false);
select public.admin_review_community(
  (select id from public.stores where owner_id = '00000000-0000-0000-0000-000000000102'),
  'approved', 150, 'Comunidade verificada'
);

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000104', false);
select public.admin_review_join(
  (select id from public.store_join_payments where store_id = (select id from public.stores where owner_id = '00000000-0000-0000-0000-000000000102')),
  'confirmed', 'Pagamento confirmado'
);

do $$
declare
  v_store public.stores;
  v_payment public.store_join_payments;
  v_subscription public.store_subscriptions;
  v_ledger integer;
begin
  select * into v_store from public.stores where owner_id = '00000000-0000-0000-0000-000000000102';
  select * into v_payment from public.store_join_payments where store_id = v_store.id;
  select * into v_subscription from public.store_subscriptions where store_id = v_store.id;

  if v_payment.status <> 'confirmed' then raise exception 'pagamento não foi confirmado: %', v_payment.status; end if;
  if v_store.status <> 'active' then raise exception 'loja não ficou ativa: %', v_store.status; end if;
  if v_subscription.id is null or v_subscription.status <> 'active' then raise exception 'subscrição ativa não foi criada'; end if;
  if v_store.subscription_expires_at is null then raise exception 'validade da loja não foi definida'; end if;

  select count(*) into v_ledger
  from public.financial_transactions
  where reference_type = 'store_join_payments' and reference_id = v_payment.id;
  if v_ledger <> 1 then raise exception 'receita da assinatura não foi lançada uma vez: %', v_ledger; end if;
end $$;

-- 4. Reenvio depois de confirmado deve ser bloqueado -------------------------

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000102', false);
do $$
declare
  v_payment public.store_join_payments;
  v_blocked boolean := false;
begin
  select * into v_payment from public.store_join_payments
  where store_id = (select id from public.stores where owner_id = '00000000-0000-0000-0000-000000000102');
  begin
    perform public.submit_join_proof(v_payment.store_id, 'REF-HAPPY-2', current_date, v_payment.proof_path, v_payment.bank_account_id);
  exception when others then
    v_blocked := true;
  end;
  if not v_blocked then raise exception 'pedido confirmado aceitou novo comprovativo'; end if;
end $$;

rollback;
