-- 143: modelo loja-centrico, 420% da assinatura, 15/60/25, declaração e bónus 18%.
\set ON_ERROR_STOP on

begin;

select set_config('request.jwt.claims', '{"aal":"aal2"}', false);

insert into public.currency_rates (currency, units_per_usd)
values ('AOA', 920)
on conflict (currency) do update set units_per_usd = excluded.units_per_usd;

update public.finance_settings
set store_vault_declaration_pct = 15,
    store_vault_clients_pct = 60,
    store_vault_profit_pct = 25,
    store_declaration_threshold_pct = 420,
    store_plan_bonus_pct = 18,
    reward_per_complete_usd = 0.5,
    auto_reward_enabled = true
where id = 1;

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
values
  ('00000000-0000-0000-0000-000000143001', 'owner143@example.test', now(),
   '{"full_name":"Owner 143","country":"Angola","currency":"AOA","terms_accepted":true,"age_confirmed":true}'::jsonb),
  ('00000000-0000-0000-0000-000000143002', 'buyer143@example.test', now(),
   '{"full_name":"Buyer 143","country":"Angola","currency":"AOA","terms_accepted":true,"age_confirmed":true}'::jsonb),
  ('00000000-0000-0000-0000-000000143003', 'viewer143@example.test', now(),
   '{"full_name":"Viewer 143","country":"Angola","currency":"AOA","terms_accepted":true,"age_confirmed":true}'::jsonb),
  ('00000000-0000-0000-0000-000000143004', 'admin143@example.test', now(),
   '{"full_name":"Admin 143","country":"Angola","currency":"AOA","terms_accepted":true,"age_confirmed":true}'::jsonb)
on conflict (id) do nothing;

update public.profiles
set created_at = now() - interval '11 minutes',
    terms_accepted_at = now(),
    age_confirmed_at = now(),
    kyc_status = 'verified',
    currency = 'AOA',
    viewer_ref = case when id = '00000000-0000-0000-0000-000000143003' then 'viewer143' else viewer_ref end
where id::text like '00000000-0000-0000-0000-000000143%';

insert into public.user_roles (user_id, role)
values ('00000000-0000-0000-0000-000000143004', 'admin')
on conflict do nothing;

insert into public.stores
  (id, owner_id, name, slug, description, country, status, ad_limit, daily_start_cap,
   subscription_amount_usd)
values
  ('00000000-0000-0000-0000-0000000143a1', '00000000-0000-0000-0000-000000143001',
   'Loja 143', 'loja-143', 'Loja do teste do modelo loja-centrico.', 'Angola', 'active',
   100, 1000, 25)
on conflict (id) do nothing;

insert into public.store_members (store_id, user_id, role)
values ('00000000-0000-0000-0000-0000000143a1', '00000000-0000-0000-0000-000000143001', 'owner')
on conflict do nothing;

-- O comprador anuncia na sua própria loja; o pacote é vendido pela loja 143a1.
insert into public.stores
  (id, owner_id, name, slug, description, country, status, ad_limit, daily_start_cap,
   subscription_amount_usd)
values
  ('00000000-0000-0000-0000-0000000143a2', '00000000-0000-0000-0000-000000143002',
   'Loja Comprador 143', 'loja-comprador-143', 'Loja do comprador.', 'Angola', 'active',
   100, 1000, 25)
on conflict (id) do nothing;

insert into public.store_members (store_id, user_id, role)
values ('00000000-0000-0000-0000-0000000143a2', '00000000-0000-0000-0000-000000143002', 'owner')
on conflict do nothing;

insert into public.ads
  (id, store_id, title, description, video_url, category, price, currency, status)
values
  ('00000000-0000-0000-0000-0000000143b1', '00000000-0000-0000-0000-0000000143a2',
   'Anúncio 143', 'Anúncio do teste loja-centrico.', 'https://youtu.be/aqz-KE-bpKQ',
   'Tecnologia', 1000, 'AOA', 'active');

insert into public.ad_packages
  (id, code, name, description, price_amount, currency, total_views, daily_views,
   duration_days, reward_per_view_usd, is_active)
values
  ('00000000-0000-0000-0000-0000000143c1', 'qa-143', 'Pacote 143',
   'Pacote do teste loja-centrico.', 100000, 'AOA', 100, 20, 7, 0.5, true);

insert into public.ad_packages
  (id, code, name, description, price_amount, currency, total_views, daily_views,
   duration_days, reward_per_view_usd, is_active)
values
  ('00000000-0000-0000-0000-0000000143c2', 'qa-143b', 'Pacote 143B',
   'Pacote pequeno sem custo de recompensa.', 1000, 'AOA', 1, 1, 7, 0, true);

insert into public.store_package_offers
  (store_id, package_id, resale_amount, currency, commission_pct, is_active)
values
  ('00000000-0000-0000-0000-0000000143a1', '00000000-0000-0000-0000-0000000143c1',
   100000, 'AOA', 20, true),
  ('00000000-0000-0000-0000-0000000143a1', '00000000-0000-0000-0000-0000000143c2',
   1000, 'AOA', 20, true);

insert into public.package_purchases
  (buyer_id, store_id, package_id, ad_id, buyer_name, store_name, store_slug,
   package_name, package_code, amount, currency, status, reference, paid_on,
   proof_path, views_total, views_remaining, duration_days, starts_at, expires_at)
values
  ('00000000-0000-0000-0000-000000143002', '00000000-0000-0000-0000-0000000143a1',
   '00000000-0000-0000-0000-0000000143c1', '00000000-0000-0000-0000-0000000143b1',
   'Buyer 143', 'Loja 143', 'loja-143', 'Pacote 143', 'qa-143',
   100000, 'AOA', 'proof_submitted', 'REF-143-1', current_date, 'purged:143',
   100, 100, 7, null, null);

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000143001', false);
select public.review_package_purchase(
  (select id from public.package_purchases where reference = 'REF-143-1'),
  'confirmed', 'Confirmado no teste 143'
);

do $$
declare
  v_store public.stores;
  v_decl public.store_declarations;
begin
  select * into v_store from public.stores where id = '00000000-0000-0000-0000-0000000143a1';
  assert v_store.gross_revenue_usd > 105, 'receita bruta devia passar o limiar';
  assert v_store.declaration_started_at is not null, 'declaração não começou aos 420%';
  assert v_store.declaration_bonus_applied, 'bónus de 18% não foi aplicado';
  assert v_store.ad_limit = 118, 'limite total devia subir 18%%, ficou ' || v_store.ad_limit;
  assert v_store.daily_start_cap = 1180, 'limite diário devia subir 18%%, ficou ' || v_store.daily_start_cap;

  assert public._store_vault_balance('00000000-0000-0000-0000-0000000143a1', 'declaration', 'AOA') = 15000,
    'cofre de declaração errado';
  assert public._store_vault_balance('00000000-0000-0000-0000-0000000143a1', 'clients', 'AOA') = 60000,
    'cofre de clientes errado';
  assert public._store_vault_balance('00000000-0000-0000-0000-0000000143a1', 'profit', 'AOA') = 25000,
    'cofre de lucro errado';

  select * into v_decl from public.store_declarations
  where store_id = '00000000-0000-0000-0000-0000000143a1' and source_type = 'threshold';
  assert v_decl.id is not null, 'declaração do limiar não criada';
  assert v_decl.amount = 15000, 'declaração do limiar devia ser 15000';
end $$;

-- Segunda venda: já em declaração, cria declaração de 15% da venda.
insert into public.package_purchases
  (buyer_id, store_id, package_id, ad_id, buyer_name, store_name, store_slug,
   package_name, package_code, amount, currency, status, reference, paid_on,
   proof_path, views_total, views_remaining, duration_days, starts_at, expires_at)
values
  ('00000000-0000-0000-0000-000000143002', '00000000-0000-0000-0000-0000000143a1',
   '00000000-0000-0000-0000-0000000143c2', '00000000-0000-0000-0000-0000000143b1',
   'Buyer 143', 'Loja 143', 'loja-143', 'Pacote 143B', 'qa-143b',
   1000, 'AOA', 'proof_submitted', 'REF-143-2', current_date, 'purged:143',
   1, 1, 7, null, null);

select public.review_package_purchase(
  (select id from public.package_purchases where reference = 'REF-143-2'),
  'confirmed', 'Segunda venda 143'
);

do $$
begin
  assert public._store_vault_balance('00000000-0000-0000-0000-0000000143a1', 'declaration', 'AOA') = 15150,
    '15%% da segunda venda não entrou na declaração';
  assert exists (
    select 1 from public.store_declarations
    where store_id = '00000000-0000-0000-0000-0000000143a1'
      and source_type = 'viewer_package' and amount = 150
  ), 'declaração da segunda venda não criada';
end $$;

-- Visualização paga pelo cofre de clientes da loja que vendeu o pacote.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000143003', false);
insert into public.ad_distributions
  (ad_id, store_id, event, watched_seconds, viewer_ref, user_id, package_purchase_id)
values
  ('00000000-0000-0000-0000-0000000143b1', '00000000-0000-0000-0000-0000000143a2',
   'complete', 15, 'viewer143', '00000000-0000-0000-0000-000000143003',
   (select id from public.package_purchases where reference = 'REF-143-1'))
returning id;

select public._settle_completed_distribution(
  (select id from public.ad_distributions where viewer_ref = 'viewer143' order by created_at desc limit 1)
);

do $$
declare
  v_earning numeric;
begin
  select amount into v_earning from public.user_earnings
  where user_id = '00000000-0000-0000-0000-000000143003' and source_type = 'distribution'
  order by created_at desc limit 1;
  assert v_earning = 460, 'recompensa devia ser 460 AOA, ficou ' || v_earning;
  assert public._store_vault_balance('00000000-0000-0000-0000-0000000143a1', 'clients', 'AOA') = 60140,
    'recompensa não saiu do cofre de clientes: '
      || public._store_vault_balance('00000000-0000-0000-0000-0000000143a1', 'clients', 'AOA')
      || ' / loja anúncio: '
      || public._store_vault_balance('00000000-0000-0000-0000-0000000143a2', 'clients', 'AOA');
  assert public._company_vault_balance('company_participants', 'AOA') = 0,
    'cofre global de participantes não devia pagar a visualização';
end $$;

-- Admin paga a declaração do limiar.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000143004', false);
select public.admin_pay_store_declaration(
  (select id from public.store_declarations
   where store_id = '00000000-0000-0000-0000-0000000143a1' and source_type = 'threshold'),
  'DECL-143-1'
);

do $$
begin
  assert public._store_vault_balance('00000000-0000-0000-0000-0000000143a1', 'declaration', 'AOA') = 150,
    'pagamento da declaração não debitou o cofre';
  assert exists (
    select 1 from public.store_declarations
    where store_id = '00000000-0000-0000-0000-0000000143a1'
      and source_type = 'threshold' and status = 'paid'
  ), 'declaração não ficou paga';
  assert exists (
    select 1 from public.company_revenues
    where source_type = 'store_declaration'
  ), 'receita da declaração não reconhecida';
  assert jsonb_array_length(public.admin_store_declarations()) >= 2, 'admin não lista declarações';
end $$;

do $$
declare
  v_report jsonb := public.admin_package_finance_report(null, null);
begin
  assert (v_report->'totals'->>'sales_count')::int >= 2,
    'relatório devia contar as vendas do teste';
  assert jsonb_array_length(v_report->'by_store') >= 1, 'relatório sem lojas';
  assert jsonb_array_length(v_report->'by_package') >= 2, 'relatório sem pacotes';
end $$;

-- O admin financia o cofre de clientes de uma loja própria.
insert into public.stores
  (id, owner_id, name, slug, description, country, status, ad_limit, daily_start_cap,
   subscription_amount_usd, is_house)
values
  ('00000000-0000-0000-0000-0000000143a3', '00000000-0000-0000-0000-000000143004',
   'Loja Admin 143', 'loja-admin-143', 'Loja própria da plataforma.', 'Angola', 'active',
   100, 1000, 25, true);

select public.admin_fund_store_clients(
  '00000000-0000-0000-0000-0000000143a3', 5000, 'AOA', 'Aporte QA 143'
);

do $$
begin
  assert public._store_vault_balance('00000000-0000-0000-0000-0000000143a3', 'clients', 'AOA') = 5000,
    'aporte não entrou no cofre de clientes da loja do admin';
  assert exists (
    select 1 from public.financial_transactions
    where reference_type = 'capital_contributions'
      and description like '%Aporte QA 143%'
  ), 'aporte não gerou lançamento financeiro';
end $$;

rollback;

select 'TikTok CashPay 143 MODELO LOJA CENTRAL: OK' as resultado;
