-- 113: modelo empresa -> cofres -> participantes/parceiros.
\set ON_ERROR_STOP on

begin;

select set_config('request.jwt.claims', '{"aal":"aal2"}', false);

update public.finance_settings
set company_model_enabled = true,
    company_vault_tax_pct = 20,
    company_vault_participants_pct = 60,
    company_vault_profit_pct = 20,
    store_partner_commission_pct = 10,
    task_share_reward_usd = 0.12,
    task_publish_reward_usd = 0.15,
    free_entry_enabled = true
where id = 1;

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
values
  ('00000000-0000-0000-0000-000000001301', 'company-owner@example.test', now(),
   '{"full_name":"Company Owner","country":"Angola","currency":"AOA","terms_accepted":true,"age_confirmed":true}'::jsonb),
  ('00000000-0000-0000-0000-000000001302', 'company-finance@example.test', now(),
   '{"full_name":"Company Finance","country":"Angola","currency":"AOA","terms_accepted":true,"age_confirmed":true}'::jsonb),
  ('00000000-0000-0000-0000-000000001303', 'company-buyer@example.test', now(),
   '{"full_name":"Company Buyer","country":"Angola","currency":"AOA","terms_accepted":true,"age_confirmed":true}'::jsonb),
  ('00000000-0000-0000-0000-000000001304', 'company-participant@example.test', now(),
   '{"full_name":"Company Participant","country":"Angola","currency":"AOA","terms_accepted":true,"age_confirmed":true}'::jsonb)
on conflict (id) do nothing;

update public.profiles
set created_at = now() - interval '11 minutes'
where id::text like '00000000-0000-0000-0000-0000000013%';

update public.profiles
set currency = 'AOA', viewer_ref = 'viewer-113'
where id = '00000000-0000-0000-0000-000000001304';

insert into public.user_roles (user_id, role)
values ('00000000-0000-0000-0000-000000001302', 'finance')
on conflict (user_id, role) do nothing;

insert into public.stores
  (id, owner_id, name, slug, description, country, status, ad_limit, daily_start_cap, is_house)
values
  ('00000000-0000-0000-0000-0000000013a1', '00000000-0000-0000-0000-000000001301',
   'Loja Parceira 113', 'loja-parceira-113', 'Loja de teste do modelo empresa.', 'Angola', 'active', 10, 1000, false),
  ('00000000-0000-0000-0000-0000000013a2', '00000000-0000-0000-0000-000000001303',
   'Loja Comprador 113', 'loja-comprador-113', 'Loja do comprador do modelo empresa.', 'Angola', 'active', 10, 1000, false);

insert into public.store_payout_accounts
  (store_id, bank_name, account_holder, country, currency, account_number, status)
values
  ('00000000-0000-0000-0000-0000000013a1', 'Banco 113', 'Company Owner', 'Angola', 'AOA', 'AO00 113', 'verified');

insert into public.ad_packages
  (id, code, name, description, price_amount, currency, total_views, daily_views, duration_days, reward_per_view_usd, is_active)
values
  ('00000000-0000-0000-0000-0000000013b1', 'empresa-113', 'Pacote Empresa 113',
   'Pacote de teste.', 2000, 'AOA', 10, 10, 7, 0.001, true);

insert into public.store_package_offers
  (store_id, package_id, resale_amount, currency, commission_pct, is_active)
values
  ('00000000-0000-0000-0000-0000000013a1', '00000000-0000-0000-0000-0000000013b1',
   2000, 'AOA', 10, true);

insert into public.ads
  (id, store_id, title, description, video_url, category, price, currency, status, task_type, task_reward_usd)
values
  ('00000000-0000-0000-0000-0000000013c1', '00000000-0000-0000-0000-0000000013a1',
   'Anúncio Empresa 113', 'Descrição suficientemente longa para o teste.',
   'https://youtu.be/aqz-KE-bpKQ', 'Tecnologia', 1000, 'AOA', 'active', 'share', 0.12),
  ('00000000-0000-0000-0000-0000000013c2', '00000000-0000-0000-0000-0000000013a2',
   'Anúncio Comprador 113', 'Descrição suficientemente longa para o teste.',
   'https://youtu.be/aqz-KE-bpKQ', 'Tecnologia', 1000, 'AOA', 'active', 'share', 0.12);

-- Financia o cofre de participantes, como faria a receita do anunciante.
select public._post_financial_transaction(
  'company_revenue', 'manual', null, 'Seed do cofre de participantes', 'AOA',
  'seed-113-participants', 'company_clearing', 'company_participants', 5000
);

do $$
declare
  v_balance numeric;
begin
  v_balance := public._company_vault_balance('company_participants', 'AOA');
  assert v_balance = 5000, 'cofre de participantes financiado';
end $$;

insert into public.package_purchases
  (buyer_id, store_id, package_id, ad_id, buyer_name, store_name, store_slug,
   package_name, package_code, amount, currency, status, proof_path,
   views_total, views_remaining, duration_days, starts_at, expires_at)
values
  ('00000000-0000-0000-0000-000000001303', '00000000-0000-0000-0000-0000000013a1',
   '00000000-0000-0000-0000-0000000013b1', '00000000-0000-0000-0000-0000000013c2',
   'Company Buyer', 'Loja Parceira 113', 'loja-parceira-113',
   'Pacote Empresa 113', 'empresa-113', 2000, 'AOA', 'proof_submitted', 'purged:113',
   100, 100, 7, null, null)
returning id;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000001302', false);

select public.review_package_purchase(
  (select id from public.package_purchases where buyer_id = '00000000-0000-0000-0000-000000001303'),
  'confirmed', ''
);

do $$
declare
  v_purchase public.package_purchases;
  v_revenue public.store_revenues;
  v_store_profit numeric;
begin
  select * into v_purchase from public.package_purchases
  where buyer_id = '00000000-0000-0000-0000-000000001303';
  assert v_purchase.status = 'confirmed', 'compra confirmada';

  select * into v_revenue from public.store_revenues
  where source_type = 'viewer_package' and source_id = v_purchase.id;
  assert v_revenue.id is not null, 'receita da loja registada';
  assert v_revenue.amount = 2000, 'receita total da loja';

  assert public._store_vault_balance('00000000-0000-0000-0000-0000000013a1', 'declaration', 'AOA') = 300,
    'cofre de declaração';
  assert public._store_vault_balance('00000000-0000-0000-0000-0000000013a1', 'clients', 'AOA') = 1200,
    'cofre de clientes';
  assert public._store_vault_balance('00000000-0000-0000-0000-0000000013a1', 'profit', 'AOA') = 500,
    'cofre de lucro';

  select coalesce(sum(case when direction = 'credit' then amount else -amount end), 0)
  into v_store_profit
  from public.store_vault_entries
  where store_id = '00000000-0000-0000-0000-0000000013a1' and kind = 'profit';
  assert v_store_profit = 500, 'lucro da loja creditado';

  assert not exists (
    select 1 from public.store_financial_obligations
    where store_id = '00000000-0000-0000-0000-0000000013a1'
      and source_type = 'package_purchase'
  ), 'pacote não cria obrigação antiga';
end $$;

insert into storage.objects (bucket_id, name)
values ('task-proofs', '00000000-0000-0000-0000-000000001304/prova-113.jpg');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000001304', false);

select public.submit_ad_task_proof(
  '00000000-0000-0000-0000-0000000013c1', 'share',
  '00000000-0000-0000-0000-000000001304/prova-113.jpg', 'Prova de partilha'
);

do $$
declare
  v_sub public.ad_task_submissions;
begin
  select * into v_sub from public.ad_task_submissions
  where ad_id = '00000000-0000-0000-0000-0000000013c1'
    and user_id = '00000000-0000-0000-0000-000000001304';
  assert v_sub.id is not null, 'prova submetida';
  assert v_sub.status = 'submitted', 'prova pendente';
  assert v_sub.reward_usd = 0.12, 'valor da tarefa guardado';
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000001302', false);

select public.admin_review_ad_task_submission(
  (select id from public.ad_task_submissions where ad_id = '00000000-0000-0000-0000-0000000013c1'),
  'approved', ''
);

do $$
declare
  v_earning public.user_earnings;
begin
  select * into v_earning from public.user_earnings
  where source_type = 'ad_task' and user_id = '00000000-0000-0000-0000-000000001304';
  assert v_earning.id is not null, 'tarefa paga';
  assert v_earning.amount = 110.40, 'valor convertido para AOA';
  assert public._company_vault_balance('company_participants', 'AOA') = 4889.60, 'cofre pagou a tarefa';
end $$;

do $$
declare
  v_terms jsonb;
begin
  v_terms := public.public_platform_terms();
  assert (v_terms ->> 'company_model_enabled')::boolean, 'modelo publicado';
  assert (v_terms ->> 'company_vault_participants_pct')::numeric = 60, 'percentagem publicada';
  assert (v_terms ->> 'task_share_reward_usd')::numeric = 0.12, 'valor da partilha publicado';
end $$;

rollback;
