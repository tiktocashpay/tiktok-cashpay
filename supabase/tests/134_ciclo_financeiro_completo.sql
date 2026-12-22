-- 134: ciclo financeiro completo em ambiente controlado, com rollback.
-- Compra -> confirmação -> ativação -> distribuição -> recompensa ->
-- carteira -> levantamento -> aprovação -> pagamento -> histórico.
\set ON_ERROR_STOP on

begin;

select set_config('request.jwt.claims', '{"aal":"aal2"}', false);
select set_config('request.headers',
  '{"x-app-runtime":"installed","x-forwarded-for":"203.0.113.134","user-agent":"QA-134"}', false);

insert into public.currency_rates (currency, units_per_usd)
values ('AOA', 920)
on conflict (currency) do update set units_per_usd = excluded.units_per_usd;

update public.finance_settings
set company_model_enabled = true,
    reward_per_complete_usd = 0.5,
    store_charge_per_complete_usd = 0.02,
    package_margin_enforced = true
where id = 1;

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
values
  ('00000000-0000-0000-0000-000000013401', 'qa-cycle-owner@example.test', now(),
   '{"full_name":"QA Cycle Owner","country":"Angola","currency":"AOA","terms_accepted":true,"age_confirmed":true}'::jsonb),
  ('00000000-0000-0000-0000-000000013402', 'qa-cycle-buyer@example.test', now(),
   '{"full_name":"QA Cycle Buyer","country":"Angola","currency":"AOA","terms_accepted":true,"age_confirmed":true}'::jsonb),
  ('00000000-0000-0000-0000-000000013403', 'qa-cycle-member@example.test', now(),
   '{"full_name":"QA Cycle Member","country":"Angola","currency":"AOA","terms_accepted":true,"age_confirmed":true}'::jsonb),
  ('00000000-0000-0000-0000-000000013404', 'qa-cycle-admin@example.test', now(),
   '{"full_name":"QA Cycle Admin","country":"Angola","currency":"AOA","terms_accepted":true,"age_confirmed":true}'::jsonb)
on conflict (id) do nothing;

update public.profiles
set created_at = now() - interval '11 minutes',
    terms_accepted_at = now(),
    age_confirmed_at = now(),
    kyc_status = 'verified',
    viewer_ref = case when id = '00000000-0000-0000-0000-000000013403' then 'qa-cycle-viewer-134' else viewer_ref end
where id in (
  '00000000-0000-0000-0000-000000013401',
  '00000000-0000-0000-0000-000000013402',
  '00000000-0000-0000-0000-000000013403',
  '00000000-0000-0000-0000-000000013404'
);

insert into public.user_roles (user_id, role)
values ('00000000-0000-0000-0000-000000013404', 'admin')
on conflict do nothing;

insert into public.stores
  (id, owner_id, name, slug, description, country, status, ad_limit, daily_start_cap, is_house)
values
  ('00000000-0000-0000-0000-0000000134a1', '00000000-0000-0000-0000-000000013401',
   'Loja Ciclo', 'loja-ciclo-134', 'Loja que vende o pacote.', 'Angola', 'active', 10, 100000, false),
  ('00000000-0000-0000-0000-0000000134a2', '00000000-0000-0000-0000-000000013402',
   'Loja Anunciante', 'loja-anunciante-134', 'Loja do anúncio comprado.', 'Angola', 'active', 10, 100000, false);

insert into public.ads
  (id, store_id, title, description, video_url, category, price, currency, status)
values
  ('00000000-0000-0000-0000-0000000134b1', '00000000-0000-0000-0000-0000000134a2',
   'Anúncio do ciclo', 'Anúncio usado no ciclo financeiro completo.', 'https://youtu.be/aqz-KE-bpKQ',
   'Tecnologia', 1000, 'AOA', 'active');

update public.ads set status = 'archived' where id <> '00000000-0000-0000-0000-0000000134b1';

insert into public.store_payout_accounts
  (store_id, bank_name, account_holder, country, currency, account_number, status)
values
  ('00000000-0000-0000-0000-0000000134a1', 'Banco Ciclo', 'QA Cycle Owner',
   'Angola', 'AOA', 'AO06000000000000000000134', 'verified');

insert into public.ad_packages
  (id, code, name, description, price_amount, currency, total_views, daily_views, duration_days, reward_per_view_usd, is_active)
values
  ('00000000-0000-0000-0000-0000000134b2', 'qa-ciclo-134', 'Pacote Ciclo',
   'Pacote do ciclo financeiro.', 50000, 'AOA', 100, 20, 7, 0.5, true);

insert into public.store_package_offers
  (store_id, package_id, resale_amount, currency, commission_pct, is_active)
values
  ('00000000-0000-0000-0000-0000000134a1', '00000000-0000-0000-0000-0000000134b2',
   60000, 'AOA', 20, true);

insert into storage.objects (bucket_id, name)
values ('package-proofs', '00000000-0000-0000-0000-000000013402/proof.pdf');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000013402', false);
select public.purchase_package_v2(
  '00000000-0000-0000-0000-0000000134a1',
  '00000000-0000-0000-0000-0000000134b2',
  'REF-CICLO-134', current_date,
  '00000000-0000-0000-0000-000000013402/proof.pdf',
  '00000000-0000-0000-0000-0000000134b1'
);

do $$
declare
  v_purchase public.package_purchases;
begin
  select * into v_purchase from public.package_purchases where reference = 'REF-CICLO-134';
  assert v_purchase.id is not null, 'compra não criada';
  assert v_purchase.status = 'proof_submitted', 'compra devia aguardar confirmação';
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000013401', false);
select public.review_package_purchase(
  (select id from public.package_purchases where reference = 'REF-CICLO-134'),
  'confirmed', 'Comprovativo do ciclo conferido'
);

do $$
declare
  v_purchase public.package_purchases;
  v_revenue numeric;
begin
  select * into v_purchase from public.package_purchases where reference = 'REF-CICLO-134';
  assert v_purchase.status = 'confirmed', 'compra não confirmada';
  assert v_purchase.views_remaining = 100, 'pacote não ativado com 100 visualizações';
  select amount into v_revenue from public.company_revenues
  where source_type = 'package_purchase' and source_id = v_purchase.id;
  assert v_revenue = 60000, 'receita da empresa devia ser 60000, foi ' || v_revenue;
  assert public._company_vault_balance('company_tax', 'AOA') = 12000, 'cofre de imposto errado';
  assert public._company_vault_balance('company_participants', 'AOA') = 36000, 'cofre de participantes errado';
  assert public._company_vault_balance('company_profit', 'AOA') = 6000, 'cofre de lucro da empresa errado';
  assert public._store_vault_balance('00000000-0000-0000-0000-0000000134a1', 'profit', 'AOA') = 6000, 'comissão de parceiro errada';
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000013403', false);
do $$
declare
  v_next jsonb;
  v_token uuid;
begin
  v_next := public.next_ad('qa-cycle-viewer-134');
  assert jsonb_typeof(v_next -> 'ad') = 'object', 'distribuição não entregou o anúncio';
  assert v_next -> 'ad' ->> 'id' = '00000000-0000-0000-0000-0000000134b1', 'anúncio errado';
  v_token := (v_next ->> 'distribution_token')::uuid;
  update public.ad_distributions set created_at = now() - interval '15 seconds'
  where session_token = v_token;
  perform public.record_ad_event(
    '00000000-0000-0000-0000-0000000134b1', 'complete', 14,
    'qa-cycle-viewer-134', v_token);
end $$;

do $$
declare
  v_earning numeric;
  v_balance jsonb;
  v_purchase public.package_purchases;
begin
  select amount into v_earning from public.user_earnings
  where user_id = '00000000-0000-0000-0000-000000013403'
    and source_type = 'distribution'
  order by created_at desc limit 1;
  assert v_earning = 460, 'recompensa devia ser 460 AOA, foi ' || v_earning;
  assert public._company_vault_balance('company_participants', 'AOA') = 35540, 'cofre de participantes não pagou a recompensa';
  v_balance := public._user_wallet_balance('00000000-0000-0000-0000-000000013403');
  assert coalesce((v_balance ->> 'available')::numeric, 0) >= 460, 'carteira não refletiu a recompensa';
  select * into v_purchase from public.package_purchases where reference = 'REF-CICLO-134';
  assert v_purchase.views_remaining = 99, 'visualização não foi descontada do pacote';
end $$;

do $$
declare
  v_withdrawal uuid;
begin
  v_withdrawal := public.request_user_withdrawal(
    400, 'Transferência bancária', 'AO06000000000000000000134');
  perform set_config('test.withdrawal_134', v_withdrawal::text, false);
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000013404', false);
select public.admin_review_user_withdrawal(
  current_setting('test.withdrawal_134')::uuid, 'approved', 'Aprovado no ciclo 134');

do $$
declare
  v_available numeric;
begin
  perform public.admin_record_company_revenue(
    'Empresa Ciclo 134', 1000, 'AOA', 'REF-CICLO-134-RESERVA',
    'Receita para financiar a reserva do ciclo.');
  perform public.admin_transfer_to_reserve(1000, 'Reserva do ciclo 134.', 'AOA');
  perform public.admin_pay_user_withdrawal(
    current_setting('test.withdrawal_134')::uuid, 'TRF-CICLO-134',
    'Pagamento do ciclo 134.');
  select (public._user_wallet_balance('00000000-0000-0000-0000-000000013403') ->> 'available')::numeric
  into v_available;
  assert v_available = 60, 'saldo final devia ser 60 AOA, foi ' || v_available;
end $$;

do $$
declare
  v_withdrawal public.user_withdrawals;
  v_purchase public.package_purchases;
begin
  select * into v_withdrawal from public.user_withdrawals
  where id = current_setting('test.withdrawal_134')::uuid;
  assert v_withdrawal.status = 'paid', 'levantamento não ficou pago';
  assert v_withdrawal.payment_reference = 'TRF-CICLO-134', 'referência de pagamento não guardada';
  select * into v_purchase from public.package_purchases where reference = 'REF-CICLO-134';
  assert v_purchase.views_remaining = 99, 'histórico do pacote inconsistente';
  assert exists (
    select 1 from public.audit_logs
    where action in ('wallet.withdrawal_requested', 'wallet.withdrawal_paid')
  ), 'histórico de auditoria do levantamento em falta';
end $$;

rollback;

select 'TikTok CashPay 134 CICLO FINANCEIRO: OK' as resultado;
