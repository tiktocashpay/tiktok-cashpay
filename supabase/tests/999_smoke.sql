-- TikTok CashPay — teste de fumo do esquema (Postgres local com stubs Supabase)
-- Executa os fluxos principais e verifica RLS.

\set ON_ERROR_STOP on

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'owner@test.ao', '{"full_name":"Owner Teste","country":"Angola"}'),
  ('22222222-2222-2222-2222-222222222222', 'admin@test.ao', '{"full_name":"Admin Teste","country":"Angola"}'),
  ('33333333-3333-3333-3333-333333333333', 'other@test.ao', '{"full_name":"Other Teste","country":"Angola"}'),
  ('44444444-4444-4444-4444-444444444444', 'finance@test.ao', '{"full_name":"Finance Teste","country":"Angola"}'),
  ('55555555-5555-5555-5555-555555555555', 'moderator@test.ao', '{"full_name":"Moderator Teste","country":"Angola"}'),
  ('88888888-8888-8888-8888-888888888888', 'withdraw@test.ao', '{"full_name":"Withdraw Teste","country":"Angola"}')
on conflict (id) do nothing;

update public.profiles
set created_at = now() - interval '20 minutes'
where id in (
  '11111111-1111-1111-1111-111111111111',
  '22222222-2222-2222-2222-222222222222',
  '33333333-3333-3333-3333-333333333333',
  '44444444-4444-4444-4444-444444444444',
  '55555555-5555-5555-5555-555555555555',
  '88888888-8888-8888-8888-888888888888'
);

insert into public.user_roles (user_id, role)
values ('22222222-2222-2222-2222-222222222222', 'admin'),
       ('44444444-4444-4444-4444-444444444444', 'finance'),
       ('55555555-5555-5555-5555-555555555555', 'moderator')
on conflict do nothing;

-- 1. Pedido de loja ---------------------------------------------------------
-- Conta de teste para o destino da assinatura (a migração 005 não cria contas reais).
insert into public.platform_bank_accounts (country, bank_name, account_holder, currency, account_number, status)
values ('Angola', 'Banco Teste', 'TikTok CashPay Teste', 'AOA', 'AO00 0000 0000 0000 0000 0', 'active')
on conflict do nothing;

-- Este teste cobre o fluxo legado; a comunidade obrigatória é validada em 070.
update public.platform_settings set community_required = false where id = 1;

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
  assert v_payment.status = 'initiated', 'assinatura iniciada';
  assert v_payment.amount_usd = 25, 'valor da assinatura';
  assert v_payment.period_months = 6, 'período semestral';
  assert v_payment.bank_account_id is not null, 'conta de destino atribuída';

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
  insert into storage.objects (bucket_id, name) values ('join-proofs', 'proofs/teste.pdf');
  v_payment := public.submit_join_proof(
    current_setting('test.store_id')::uuid, 'TRX-99213', current_date - 1, 'proofs/teste.pdf', null);
  assert v_payment ->> 'status' = 'proof_submitted', 'comprovativo submetido';

  select status into v_store_status from public.stores where id = current_setting('test.store_id')::uuid;
  assert v_store_status = 'under_review', 'loja em análise';

  assert public.join_payment_bank_account(current_setting('test.store_id')::uuid) ->> 'bank_name' = 'Banco Teste',
    'conta atribuída visível para a loja';
end
$$;

-- 3. Aprovação pelo administrador -------------------------------------------
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);

do $$
declare
  v_status public.store_status;
  v_payment public.store_join_payments;
  v_expiry timestamptz;
  v_subscriptions integer;
begin
  perform public.admin_review_join(
    current_setting('test.payment_id')::uuid, 'confirmed', 'Comprovativo validado no extrato BFA.');

  select status into v_status from public.stores where id = current_setting('test.store_id')::uuid;
  assert v_status = 'active', 'loja ativa após confirmação';

  select * into v_payment from public.store_join_payments where id = current_setting('test.payment_id')::uuid;
  assert v_payment.status = 'confirmed', 'pagamento confirmado';
  assert v_payment.period_end = (((now() at time zone 'Africa/Luanda')::date) + interval '6 months')::date,
    'fim do período semestral';

  select subscription_expires_at into v_expiry from public.stores where id = current_setting('test.store_id')::uuid;
  assert v_expiry is not null and v_expiry > now(), 'assinatura com validade';

  select count(*) into v_subscriptions from public.store_subscriptions
  where store_id = current_setting('test.store_id')::uuid;
  assert v_subscriptions = 1, 'histórico de assinatura registado';
end
$$;

select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);

do $$
declare
  v_rules jsonb;
begin
  v_rules := public.admin_save_distribution_rules('{"house_share_pct": 60}'::jsonb);
  assert (v_rules ->> 'house_share_pct')::numeric = 60, 'quota de inventário próprio guardada';
end
$$;

do $$
declare
  v_before timestamptz;
  v_after timestamptz;
  v_count integer;
begin
  select subscription_expires_at into v_before from public.stores
  where id = current_setting('test.store_id')::uuid;

  perform public.admin_renew_subscription(
    current_setting('test.store_id')::uuid, 6, 'Renovação semestral de teste.');

  select subscription_expires_at into v_after from public.stores
  where id = current_setting('test.store_id')::uuid;
  assert v_after > v_before, 'renovação estende a assinatura';

  select count(*) into v_count from public.store_subscriptions
  where store_id = current_setting('test.store_id')::uuid;
  assert v_count = 2, 'renovação registada no histórico';
end
$$;

select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);


-- 4. Anúncio: criar, submeter, aprovar, ativar ------------------------------
-- A criação direta por lojas comuns é validada em 089_banco_anuncios.sql.
-- Aqui o admin cria o anúncio diretamente para testar o ciclo de vida.
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);

do $$
declare
  v_ad_id uuid;
begin
  insert into public.ads
    (store_id, title, description, video_url, category, price, currency, status)
  values
    (current_setting('test.store_id')::uuid, 'Campanha de teste',
     'Descrição do anúncio de teste com detalhe suficiente.',
     'https://youtu.be/aqz-KE-bpKQ', 'Comércio', 45000, 'AOA', 'draft')
  returning id into v_ad_id;

  assert (select status from public.ads where id = v_ad_id) = 'draft', 'anúncio em rascunho';
  perform set_config('test.ad_id', v_ad_id::text, false);
end
$$;

select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);

do $$
declare
  v_ad jsonb;
begin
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

-- O feed 090 só serve inventário pago. Cria uma compra confirmada para o anúncio.
insert into public.package_purchases
  (buyer_id, store_id, package_id, ad_id, buyer_name, store_name, store_slug,
   package_name, package_code, amount, currency, status,
   views_total, views_remaining, duration_days, starts_at, expires_at)
select
  '11111111-1111-1111-1111-111111111111',
  current_setting('test.store_id')::uuid,
  p.id,
  current_setting('test.ad_id')::uuid,
  'Owner Teste', 'Loja Teste', 'loja-teste',
  p.name, p.code, 1000, 'AOA', 'confirmed',
  100, 100, 7, now() - interval '1 hour', now() + interval '7 days'
from public.ad_packages p
where p.code = 'basic';

-- 5. Limite de anúncios aplicado no servidor --------------------------------
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);

select public.admin_set_ad_limit(current_setting('test.store_id')::uuid, 1, 'Teste de limite.');

do $$
declare
  v_ad_id uuid;
begin
  insert into public.ads
    (store_id, title, description, video_url, category, price, currency, status)
  values
    (current_setting('test.store_id')::uuid, 'Segundo anúncio de teste',
     'Descrição do segundo anúncio com detalhe suficiente.',
     'https://youtu.be/aqz-KE-bpKQ', 'Tecnologia', 10000, 'AOA', 'draft')
  returning id into v_ad_id;
  perform set_config('test.ad2_id', v_ad_id::text, false);
end
$$;

select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);

do $$
declare
  v_ad jsonb;
begin
  v_ad := public.store_submit_ad(current_setting('test.ad2_id')::uuid);
  assert v_ad ->> 'status' = 'submitted', 'segundo anúncio submetido';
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
  perform set_config('request.jwt.claim.sub', '', false);
  perform set_config('request.jwt.claims', '{}', false);
  perform set_config('request.headers', '{"x-forwarded-for":"203.0.113.40","user-agent":"QA-999","x-app-runtime":"installed"}', false);
  v_result := public.next_ad('viewer-teste');
  assert jsonb_typeof(v_result -> 'ad') = 'object', 'deve devolver um anúncio elegível';
  assert v_result -> 'ad' ->> 'id' = current_setting('test.ad_id'), 'anúncio correto';
  assert v_result ? 'distribution_token', 'token de distribuição emitido';

  update public.ad_distributions
  set created_at = now() - interval '15 seconds'
  where session_token = (v_result ->> 'distribution_token')::uuid;

  perform public.record_ad_event(
    current_setting('test.ad_id')::uuid, 'complete', 14, 'viewer-teste',
    (v_result ->> 'distribution_token')::uuid);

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
  perform set_config('request.jwt.claim.sub', '', false);
  perform set_config('request.jwt.claims', '{}', false);
  perform set_config('request.headers', '{"x-forwarded-for":"203.0.113.50","user-agent":"QA-999","x-app-runtime":"installed"}', false);
  for i in 1..3 loop
    v_result := public.next_ad('viewer-limite');
    assert jsonb_typeof(v_result -> 'ad') = 'object', 'início dentro do limite';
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
  assert v_visible = 1, 'vê apenas a própria assinatura';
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
  v_overview jsonb;
  v_reports jsonb;
begin
  begin
    perform public.admin_join_payments();
  exception when insufficient_privilege then
    v_blocked := true;
  end;
  assert v_blocked, 'moderador não pode listar adesões';

  v_overview := public.admin_overview();
  assert (v_overview ->> 'pending_payments')::integer = 0, 'moderador não vê pagamentos no resumo';
  assert (v_overview ->> 'join_confirmed_usd')::numeric = 0, 'moderador não vê receita no resumo';

  v_reports := public.admin_reports();
  assert (v_reports #>> '{joins,confirmed_usd}')::numeric = 0, 'moderador não vê receita nos relatórios';
  assert (v_reports #>> '{joins,confirmed_count}')::integer = 0, 'moderador não vê assinaturas nos relatórios';
  assert (v_reports #>> '{payouts,verified}')::integer = 0, 'moderador não vê recebimentos nos relatórios';

  select count(*) into v_count
  from jsonb_array_elements(public.admin_audit_logs(500)) item
  where item ->> 'entity' = 'store_join_payments';
  assert v_count = 0, 'moderador não vê auditoria de pagamentos';

  select count(*) into v_count from public.store_join_payments;
  assert v_count = 0, 'moderador não vê comprovativos';
  select count(*) into v_count from public.platform_bank_accounts;
  assert v_count = 0, 'moderador não vê contas TikTok CashPay';
  select count(*) into v_count from public.store_payout_accounts;
  assert v_count = 0, 'moderador não vê contas de recepção';
end
$$;

select set_config('request.jwt.claim.sub', '44444444-4444-4444-4444-444444444444', false);

do $$
declare
  v_queue jsonb;
  v_reports jsonb;
  v_count integer;
begin
  v_queue := public.admin_join_payments();
  assert jsonb_array_length(v_queue) >= 1, 'financeiro vê a fila de adesões';

  v_reports := public.admin_reports();
  assert (v_reports #>> '{joins,confirmed_count}')::integer >= 1, 'financeiro vê assinaturas nos relatórios';

  select count(*) into v_count
  from jsonb_array_elements(public.admin_audit_logs(500)) item
  where item ->> 'entity' = 'store_join_payments';
  assert v_count >= 1, 'financeiro vê auditoria de pagamentos';
end
$$;

reset role;

-- 12. Rotação entre inventário próprio e lojas ------------------------------
do $$
declare
  v_house_store uuid;
  v_house_ad uuid;
  v_partner uuid;
  v_result jsonb;
  v_house_json jsonb;
  v_cap integer;
begin
  delete from public.ad_distributions;
  update public.package_purchases
  set views_remaining = 0
  where ad_id = current_setting('test.ad_id')::uuid;

  perform set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
  v_house_json := public.admin_create_house_store(
    'TikTok CashPay Teste', 'Inventário interno usado para validar a rotação diária.', 'Angola');
  v_house_store := (v_house_json ->> 'id')::uuid;
  assert not (v_house_json ? 'is_house'), 'marcador interno não é exposto';
  assert not (v_house_json ? 'daily_start_cap'), 'limite diário não é exposto à loja';
  begin
    delete from public.stores where id = v_house_store;
    assert false, 'loja da plataforma não pode ser eliminada';
  exception when sqlstate 'P0001' then
    null;
  end;

  perform public.admin_set_store_distribution(v_house_store, 90000, true, 'Limite de teste da plataforma.');
  select daily_start_cap into v_cap from public.stores where id = v_house_store;
  assert v_cap = 90000, 'limite diário da loja interna atualizado';

  begin
    perform public.admin_renew_subscription(v_house_store, 6, 'Não deve renovar plataforma.');
    raise exception 'renovação de loja da plataforma devia falhar';
  exception when others then
    assert position('plataforma' in sqlerrm) > 0, 'renovação bloqueada: ' || sqlerrm;
  end;

  begin
    perform public.admin_set_store_distribution(v_house_store, 90000, false, 'Não deve remover marcador.');
    raise exception 'remoção do marcador devia falhar';
  exception when others then
    assert position('marcador' in sqlerrm) > 0, 'marcador bloqueado: ' || sqlerrm;
  end;

  insert into public.ads
    (store_id, title, description, video_url, category, price, currency, status, approved_at)
  values
    (v_house_store, 'Casa teste', 'Anúncio interno para validar a quota de inventário próprio.',
     'https://youtu.be/aqz-KE-bpKQ', 'Comércio', 0, 'AOA', 'active', now())
  returning id into v_house_ad;

  select id into v_partner from public.ads where id = current_setting('test.ad_id')::uuid;

  perform set_config('request.jwt.claim.sub', '', false);
  perform set_config('request.jwt.claims', '{}', false);
  perform set_config('request.headers', '{"x-forwarded-for":"203.0.113.60","user-agent":"QA-999","x-app-runtime":"installed"}', false);
  v_result := public.next_ad('viewer-house-1');
  assert (v_result -> 'ad' ->> 'store_id')::uuid = v_house_store, 'inventário próprio entra primeiro';

  v_result := public.next_ad('viewer-house-2');
  assert (v_result -> 'ad' ->> 'store_id')::uuid = v_house_store, 'inventário próprio continua elegível';

  v_result := public.next_ad('viewer-house-3');
  assert (v_result -> 'ad' ->> 'store_id')::uuid = v_house_store, 'inventário próprio mantém a quota';
end
$$;

-- 13. Fundação financeira ----------------------------------------------------
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);

do $$
declare
  v_summary jsonb;
  v_profit numeric;
  v_reserve numeric;
  v_obligation uuid;
  v_store uuid := current_setting('test.store_id')::uuid;
begin
  v_summary := public.admin_finance_summary();
  assert jsonb_array_length(v_summary -> 'vaults') >= 2, 'dois cofres visíveis';

  select (item ->> 'balance')::numeric into v_profit
  from jsonb_array_elements(v_summary -> 'vaults') item
  where item ->> 'code' = 'platform_profit' and item ->> 'currency' = 'USD';
  assert v_profit >= 25, 'receita da assinatura no cofre de lucro';

  perform public.admin_transfer_to_reserve(5, 'Reserva de teste do smoke.');
  v_summary := public.admin_finance_summary();
  select (item ->> 'balance')::numeric into v_profit
  from jsonb_array_elements(v_summary -> 'vaults') item
  where item ->> 'code' = 'platform_profit' and item ->> 'currency' = 'USD';
  select (item ->> 'balance')::numeric into v_reserve
  from jsonb_array_elements(v_summary -> 'vaults') item
  where item ->> 'code' = 'payment_reserve' and item ->> 'currency' = 'USD';
  assert v_profit >= 20, 'lucro reduzido após transferência';
  assert v_reserve >= 5, 'reserva aumentada após transferência';

  v_obligation := public.admin_create_store_obligation(
    v_store, 'user_payout', 1000, 'AOA', current_date + 7, 'Obrigação de teste do smoke.');
  perform public.admin_set_store_obligation_status(v_obligation, 'approved', 'Aprovação de teste.');
  perform public.admin_set_store_obligation_status(v_obligation, 'paid', 'Pagamento de teste.');

  v_summary := public.admin_finance_summary();
  assert jsonb_array_length(v_summary -> 'obligations') >= 1, 'obrigação registada';
  assert (v_summary -> 'obligations' -> 0 ->> 'status') = 'paid', 'obrigação paga';
end
$$;

select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);

do $$
declare
  v_store uuid := current_setting('test.store_id')::uuid;
  v_finance jsonb;
begin
  v_finance := public.store_finance(v_store);
  assert (v_finance ->> 'store_id')::uuid = v_store, 'loja vê as suas finanças';
  assert jsonb_array_length(v_finance -> 'obligations') >= 1, 'loja vê a obrigação';
end
$$;

-- 14. Carteira, levantamentos e compras --------------------------------------
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);

do $$
declare
  v_overview jsonb;
begin
  perform public.admin_record_company_revenue(
    'Empresa Smoke', 1000, 'AOA', 'REF-SMOKE', 'Receita para financiar a carteira.');
  perform public.admin_transfer_to_reserve(1000, 'Reserva AOA para o teste da carteira.', 'AOA');
  perform public.admin_declare_user_earning(
    '88888888-8888-8888-8888-888888888888', 50, 'AOA', 'Valor de teste da carteira.');
  update public.profiles
  set terms_accepted_at = now(), age_confirmed_at = now(), kyc_status = 'verified'
  where id = '88888888-8888-8888-8888-888888888888';

  v_overview := public.admin_wallet_overview();
  assert ((v_overview -> 'settings') ->> 'withdrawal_limit_usd')::numeric = 100, 'limite de 100 USD';
  assert ((v_overview -> 'totals') ->> 'liability_usd')::numeric > 0, 'saldo devido registado';
end
$$;

select set_config('request.jwt.claim.sub', '88888888-8888-8888-8888-888888888888', false);

do $$
declare
  v_wallet jsonb;
  v_id uuid;
begin
  v_wallet := public.my_wallet();
  assert (v_wallet ->> 'currency') = 'AOA', 'moeda do utilizador derivada do país';
  assert (v_wallet -> 'balance' ->> 'available')::numeric = 50, 'saldo disponível';
  assert (v_wallet ->> 'can_request')::boolean, 'utilizador normal pode pedir';

  v_id := public.request_user_withdrawal(
    50, 'Transferência bancária', 'AO00 0000 0000 0000 0000 0');
  perform set_config('test.withdrawal_id', v_id::text, false);

  v_wallet := public.my_wallet();
  assert (v_wallet -> 'balance' ->> 'reserved')::numeric = 50, 'valor reservado';
  assert (v_wallet -> 'balance' ->> 'available')::numeric = 0, 'saldo disponível após reserva';
end
$$;

select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);

do $$
declare
  v_overview jsonb;
begin
  v_overview := public.admin_wallet_overview();
  assert ((v_overview -> 'totals') ->> 'pending_withdrawals_usd')::numeric > 0, 'pedido pendente listado';

  perform public.admin_review_user_withdrawal(
    current_setting('test.withdrawal_id')::uuid, 'approved', 'Aprovado no teste de fumo.');
  perform public.admin_pay_user_withdrawal(
    current_setting('test.withdrawal_id')::uuid, 'TRF-SMOKE', 'Pago no teste de fumo.');
end
$$;

select set_config('request.jwt.claim.sub', '88888888-8888-8888-8888-888888888888', false);

do $$
declare
  v_wallet jsonb;
begin
  v_wallet := public.my_wallet();
  assert (v_wallet -> 'balance' ->> 'paid')::numeric = 50, 'levantamento pago';
  assert (v_wallet -> 'balance' ->> 'available')::numeric = 0, 'sem saldo após pagamento';
end
$$;

select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);

do $$
declare
  v_id uuid;
  v_overview jsonb;
begin
  v_id := public.admin_record_purchase(
    '33333333-3333-3333-3333-333333333333', 'ad', 20, 'AOA', 'COMPRA-SMOKE', 'Compra de teste.');
  assert v_id is not null, 'compra registada';

  v_overview := public.admin_wallet_overview();
  assert ((v_overview -> 'totals') ->> 'purchases_usd')::numeric > 0, 'compra somada';
  assert ((v_overview -> 'totals') ->> 'paid_withdrawals_usd')::numeric > 0, 'levantamento pago somado';
end
$$;

-- 15. Números públicos editáveis -------------------------------------------
do $$
declare
  v_count int;
  v_value text;
begin
  select count(*) into v_count from public.site_stats where is_active;
  assert v_count >= 4, 'números públicos semeados';

  update public.site_stats set value = '99' where id = '8f5e2b0a-1c1a-4c1f-9b0a-000000000011';
  select value into v_value from public.site_stats where id = '8f5e2b0a-1c1a-4c1f-9b0a-000000000011';
  assert v_value = '99', 'número editável';

  update public.site_stats set is_active = false where id = '8f5e2b0a-1c1a-4c1f-9b0a-000000000011';
  select count(*) into v_count from public.site_stats where id = '8f5e2b0a-1c1a-4c1f-9b0a-000000000011' and is_active;
  assert v_count = 0, 'número pode ser ocultado';
end
$$;

-- 16. Vídeo do YouTube ------------------------------------------------------
insert into public.site_videos (id, youtube_url, title, subtitle, sort_order, is_active, autoplay)
values ('8f5e2b0a-1c1a-4c1f-9b0a-000000000021', 'https://youtu.be/dQw4w9WgXcQ',
        'Vídeo de teste', 'Descrição do vídeo de teste.', 1, true, true)
on conflict (id) do nothing;

do $$
declare
  v_count int;
begin
  select count(*) into v_count from public.site_videos where is_active;
  assert v_count >= 1, 'vídeo ativo registado';

  update public.site_videos set is_active = false where id = '8f5e2b0a-1c1a-4c1f-9b0a-000000000021';
  select count(*) into v_count from public.site_videos
  where id = '8f5e2b0a-1c1a-4c1f-9b0a-000000000021' and is_active;
  assert v_count = 0, 'vídeo pode ser ocultado';
end
$$;

update public.platform_settings set community_required = true where id = 1;

reset role;

select 'TikTok CashPay SQL SMOKE: OK' as resultado;
