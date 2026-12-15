-- PUBLYX — teste de fumo do esquema (Postgres local com stubs Supabase)
-- Executa os fluxos principais e verifica RLS.

\set ON_ERROR_STOP on

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'owner@test.ao', '{"full_name":"Owner Teste","country":"Angola"}'),
  ('22222222-2222-2222-2222-222222222222', 'admin@test.ao', '{"full_name":"Admin Teste","country":"Angola"}'),
  ('33333333-3333-3333-3333-333333333333', 'other@test.ao', '{"full_name":"Other Teste","country":"Angola"}'),
  ('44444444-4444-4444-4444-444444444444', 'finance@test.ao', '{"full_name":"Finance Teste","country":"Angola"}'),
  ('55555555-5555-5555-5555-555555555555', 'moderator@test.ao', '{"full_name":"Moderator Teste","country":"Angola"}')
on conflict (id) do nothing;

insert into public.user_roles (user_id, role)
values ('22222222-2222-2222-2222-222222222222', 'admin'),
       ('44444444-4444-4444-4444-444444444444', 'finance'),
       ('55555555-5555-5555-5555-555555555555', 'moderator')
on conflict do nothing;

-- 1. Pedido de loja ---------------------------------------------------------
-- Conta de teste para o destino da adesão (a migração 005 não cria contas reais).
insert into public.platform_bank_accounts (country, bank_name, account_holder, currency, account_number, status)
values ('Angola', 'Banco Teste', 'PUBLYX Teste', 'AOA', 'AO00 0000 0000 0000 0000 0', 'active')
on conflict do nothing;

select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);

do $$
declare
  v_store jsonb;
  v_payment public.store_join_payments;
begin
  v_store := public.create_store_request(
    'Loja Teste', 'Descrição da loja de teste com detalhe suficiente para validar.', 'Angola');
  assert v_store ->> 'status' = 'payment_pending', 'estado inicial da loja';
  assert (v_store ->> 'active_ads')::int = 0, 'sem anúncios ativos';

  select * into v_payment from public.store_join_payments
  where store_id = (v_store ->> 'id')::uuid;
  assert v_payment.status = 'initiated', 'adesão iniciada';
  assert v_payment.amount_usd = 25, 'taxa de adesão';

  perform set_config('test.store_id', v_store ->> 'id', false);
  perform set_config('test.payment_id', v_payment.id::text, false);
end
$$;

-- 2. Comprovativo -----------------------------------------------------------
do $$
declare
  v_payment jsonb;
  v_store_status public.store_status;
begin
  v_payment := public.submit_join_proof(
    current_setting('test.store_id')::uuid, 'TRX-99213', current_date - 1, 'proofs/teste.pdf', null);
  assert v_payment ->> 'status' = 'proof_submitted', 'comprovativo submetido';

  select status into v_store_status from public.stores where id = current_setting('test.store_id')::uuid;
  assert v_store_status = 'under_review', 'loja em análise';
end
$$;

-- 3. Aprovação pelo administrador -------------------------------------------
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);

do $$
declare
  v_status public.store_status;
  v_payment public.store_join_payments;
begin
  perform public.admin_review_join(
    current_setting('test.payment_id')::uuid, 'confirmed', 'Comprovativo validado no extrato BFA.');

  select status into v_status from public.stores where id = current_setting('test.store_id')::uuid;
  assert v_status = 'active', 'loja ativa após confirmação';

  select * into v_payment from public.store_join_payments where id = current_setting('test.payment_id')::uuid;
  assert v_payment.status = 'confirmed', 'pagamento confirmado';
end
$$;

-- 4. Anúncio: criar, submeter, aprovar, ativar ------------------------------
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);

do $$
declare
  v_ad jsonb;
  v_status public.ad_status;
begin
  v_ad := public.store_create_ad(
    current_setting('test.store_id')::uuid,
    'Campanha de teste',
    'Descrição do anúncio de teste com detalhe suficiente.',
    'https://youtu.be/aqz-KE-bpKQ', 'Comércio', 45000, 'AOA');
  assert v_ad ->> 'status' = 'draft', 'anúncio em rascunho';
  perform set_config('test.ad_id', v_ad ->> 'id', false);

  v_ad := public.store_submit_ad(current_setting('test.ad_id')::uuid);
  assert v_ad ->> 'status' = 'submitted', 'anúncio submetido';
end
$$;

select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);

do $$
declare
  v_status public.ad_status;
begin
  perform public.admin_review_ad(current_setting('test.ad_id')::uuid, 'approved', 'Link reproduzível e conteúdo conforme.');
  select status into v_status from public.ads where id = current_setting('test.ad_id')::uuid;
  assert v_status = 'approved', 'anúncio aprovado';
end
$$;

select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);

do $$
declare
  v_ad jsonb;
begin
  v_ad := public.store_set_ad_status(current_setting('test.ad_id')::uuid, 'active');
  assert v_ad ->> 'status' = 'active', 'anúncio ativo';
end
$$;

-- 5. Limite de anúncios aplicado no servidor --------------------------------
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);

select public.admin_set_ad_limit(current_setting('test.store_id')::uuid, 1, 'Teste de limite.');

select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);

do $$
declare
  v_ad jsonb;
  v_failed boolean := false;
begin
  v_ad := public.store_create_ad(
    current_setting('test.store_id')::uuid,
    'Segundo anúncio de teste',
    'Descrição do segundo anúncio com detalhe suficiente.',
    'https://youtu.be/aqz-KE-bpKQ', 'Tecnologia', 10000, 'AOA');
  perform public.store_submit_ad((v_ad ->> 'id')::uuid);
  perform set_config('test.ad2_id', v_ad ->> 'id', false);
end
$$;

select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
select public.admin_review_ad(current_setting('test.ad2_id')::uuid, 'approved', 'Conteúdo conforme.');
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);

do $$
declare
  v_failed boolean := false;
begin
  begin
    perform public.store_set_ad_status(current_setting('test.ad2_id')::uuid, 'active');
  exception when others then
    v_failed := true;
    assert position('Limite' in sqlerrm) > 0, 'mensagem de limite: ' || sqlerrm;
  end;
  assert v_failed, 'o limite de anúncios deve bloquear a ativação';
end
$$;

-- 6. Distribuição e métricas -------------------------------------------------
do $$
declare
  v_result jsonb;
  v_metrics public.ad_metrics;
begin
  v_result := public.next_ad('viewer-teste');
  assert jsonb_typeof(v_result -> 'ad') = 'object', 'deve devolver um anúncio elegível';
  assert v_result -> 'ad' ->> 'id' = current_setting('test.ad_id'), 'anúncio correto';

  perform public.record_ad_event(current_setting('test.ad_id')::uuid, 'complete', 14, 'viewer-teste');

  select * into v_metrics from public.ad_metrics where ad_id = current_setting('test.ad_id')::uuid;
  assert v_metrics.impressions = 1, 'uma impressão';
  assert v_metrics.completions = 1, 'uma conclusão';
end
$$;

-- 7. Frequência --------------------------------------------------------------
do $$
declare
  v_result jsonb;
  i integer;
begin
  for i in 1..3 loop
    perform public.record_ad_event(current_setting('test.ad_id')::uuid, 'start', 0, 'viewer-limite');
  end loop;
  v_result := public.next_ad('viewer-limite');
  -- 3 inícios (limite) já contam: o próximo deve ser nulo para este anúncio
  assert jsonb_typeof(v_result -> 'ad') = 'null', 'limite de frequência deve bloquear';
end
$$;

-- 8. Isolamento entre lojas e RLS -------------------------------------------
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', false);

do $$
declare
  v_store jsonb;
begin
  v_store := public.create_store_request(
    'Outra Loja', 'Descrição de outra loja com detalhe suficiente para validar.', 'Angola');
  perform set_config('test.other_store', v_store ->> 'id', false);
end
$$;

set role authenticated;

do $$
declare
  v_visible integer;
begin
  select count(*) into v_visible from public.stores;
  assert v_visible = 2, 'utilizador comum vê a loja ativa pública e a própria (viu ' || v_visible || ')';

  select count(*) into v_visible from public.stores where id = current_setting('test.other_store')::uuid;
  assert v_visible = 1, 'vê a própria loja';

  select count(*) into v_visible from public.store_join_payments;
  assert v_visible = 1, 'vê apenas a própria adesão';
end
$$;

do $$
declare
  v_failed boolean := false;
begin
  begin
    insert into public.ads (store_id, title, description, video_url, category)
    values (current_setting('test.store_id')::uuid, 'Invasão', 'x', 'https://youtu.be/aqz-KE-bpKQ', 'Comércio');
  exception when insufficient_privilege then
    v_failed := true;
  end;
  assert v_failed, 'escrita direta em ads deve ser negada';
end
$$;

reset role;

-- 9. Vista pública e anon ----------------------------------------------------
set role anon;

do $$
declare
  v_ads integer;
  v_stores integer;
begin
  select count(*) into v_ads from public.v_public_ads;
  assert v_ads = 1, 'anon vê apenas o anúncio ativo';
  select count(*) into v_stores from public.v_public_stores;
  assert v_stores = 1, 'anon vê apenas a loja ativa';
end
$$;

reset role;

-- 10. Auditoria --------------------------------------------------------------
do $$
declare
  v_count integer;
begin
  select count(*) into v_count from public.audit_logs;
  assert v_count >= 6, 'ações auditadas (encontradas ' || v_count || ')';
end
$$;

-- 11. Separação de funções financeiras -------------------------------------
set role authenticated;
select set_config('request.jwt.claim.sub', '55555555-5555-5555-5555-555555555555', false);

do $$
declare
  v_count integer;
  v_blocked boolean := false;
begin
  begin
    perform public.admin_join_payments();
  exception when insufficient_privilege then
    v_blocked := true;
  end;
  assert v_blocked, 'moderador não pode listar adesões';

  select count(*) into v_count from public.store_join_payments;
  assert v_count = 0, 'moderador não vê comprovativos';
  select count(*) into v_count from public.platform_bank_accounts;
  assert v_count = 0, 'moderador não vê contas PUBLYX';
  select count(*) into v_count from public.store_payout_accounts;
  assert v_count = 0, 'moderador não vê contas de recepção';
end
$$;

select set_config('request.jwt.claim.sub', '44444444-4444-4444-4444-444444444444', false);

do $$
declare
  v_queue jsonb;
begin
  v_queue := public.admin_join_payments();
  assert jsonb_array_length(v_queue) >= 1, 'financeiro vê a fila de adesões';
end
$$;

reset role;

select 'PUBLYX SQL SMOKE: OK' as resultado;
