-- 145: o cofre paga na moeda da receita e a carteira recebe na moeda do perfil.
-- Cobre também o limite do payout_target nos retornos de participação.
\set ON_ERROR_STOP on

begin;

select set_config('request.jwt.claims', '{"aal":"aal2"}', false);
select set_config('request.headers', '{"x-app-runtime":"installed"}', false);

insert into public.currency_rates (currency, units_per_usd)
values
  ('AOA', 920),
  ('MZN', 63.9)
on conflict (currency) do update set units_per_usd = excluded.units_per_usd;

update public.finance_settings
set store_vault_declaration_pct = 15,
    store_vault_clients_pct = 60,
    store_vault_profit_pct = 25,
    reward_per_complete_usd = 0.5,
    package_margin_enforced = true,
    auto_reward_enabled = true,
    participation_return_multiplier = 2
where id = 1;

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
values
  ('00000000-0000-0000-0000-000000145001', 'owner145@example.test', now(),
   '{"full_name":"Owner 145","country":"Angola","currency":"AOA","terms_accepted":true,"age_confirmed":true}'::jsonb),
  ('00000000-0000-0000-0000-000000145002', 'buyer145@example.test', now(),
   '{"full_name":"Buyer 145","country":"Angola","currency":"AOA","terms_accepted":true,"age_confirmed":true}'::jsonb),
  ('00000000-0000-0000-0000-000000145003', 'viewer145@example.test', now(),
   '{"full_name":"Viewer 145","country":"Moçambique","currency":"MZN","terms_accepted":true,"age_confirmed":true}'::jsonb)
on conflict (id) do nothing;

update public.profiles
set created_at = now() - interval '11 minutes',
    terms_accepted_at = now(),
    age_confirmed_at = now(),
    kyc_status = 'verified',
    currency = case when id = '00000000-0000-0000-0000-000000145003' then 'MZN' else 'AOA' end
where id::text like '00000000-0000-0000-0000-000000145%';

insert into public.stores
  (id, owner_id, name, slug, description, country, status, ad_limit, daily_start_cap, subscription_amount_usd)
values
  ('00000000-0000-0000-0000-0000000145a1', '00000000-0000-0000-0000-000000145001',
   'Loja 145', 'loja-145', 'Loja do teste multi-moeda.', 'Angola', 'active', 100, 1000, 25),
  ('00000000-0000-0000-0000-0000000145a2', '00000000-0000-0000-0000-000000145002',
   'Loja Comprador 145', 'loja-comprador-145', 'Loja do comprador 145.', 'Angola', 'active', 100, 1000, 25)
on conflict (id) do nothing;

insert into public.store_members (store_id, user_id, role)
values
  ('00000000-0000-0000-0000-0000000145a1', '00000000-0000-0000-0000-000000145001', 'owner'),
  ('00000000-0000-0000-0000-0000000145a2', '00000000-0000-0000-0000-000000145002', 'owner')
on conflict do nothing;

insert into public.ads
  (id, store_id, title, description, video_url, category, price, currency, status)
values
  ('00000000-0000-0000-0000-0000000145b1', '00000000-0000-0000-0000-0000000145a2',
   'Anúncio 145', 'Anúncio do teste multi-moeda.', 'https://youtu.be/aqz-KE-bpKQ',
   'Tecnologia', 1000, 'AOA', 'active');

insert into public.ad_packages
  (id, code, name, description, price_amount, currency, total_views, daily_views,
   duration_days, reward_per_view_usd, is_active)
values
  ('00000000-0000-0000-0000-0000000145c1', 'qa-145', 'Pacote 145',
   'Pacote AOA vendido a um perfil MZN.', 80000, 'AOA', 100, 20, 7, 0.5, true);

insert into public.store_package_offers
  (store_id, package_id, resale_amount, currency, commission_pct, is_active)
values
  ('00000000-0000-0000-0000-0000000145a1', '00000000-0000-0000-0000-0000000145c1',
   80000, 'AOA', 0, true);

insert into public.package_purchases
  (buyer_id, store_id, package_id, ad_id, buyer_name, store_name, store_slug,
   package_name, package_code, amount, currency, status, reference, paid_on,
   proof_path, views_total, views_remaining, duration_days)
values
  ('00000000-0000-0000-0000-000000145002', '00000000-0000-0000-0000-0000000145a1',
   '00000000-0000-0000-0000-0000000145c1', '00000000-0000-0000-0000-0000000145b1',
   'Buyer 145', 'Loja 145', 'loja-145', 'Pacote 145', 'qa-145',
   80000, 'AOA', 'proof_submitted', 'REF-145-1', current_date, 'purged:145', 100, 100, 7);

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000145001', false);
select public.review_package_purchase(
  (select id from public.package_purchases where reference = 'REF-145-1'),
  'confirmed', 'Confirmado no teste 145'
);

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000145003', false);
insert into public.ad_distributions
  (ad_id, store_id, event, watched_seconds, viewer_ref, user_id, package_purchase_id)
values
  ('00000000-0000-0000-0000-0000000145b1', '00000000-0000-0000-0000-0000000145a2',
   'complete', 15, 'viewer145', '00000000-0000-0000-0000-000000145003',
   (select id from public.package_purchases where reference = 'REF-145-1'));

select public._settle_completed_distribution(
  (select id from public.ad_distributions where viewer_ref = 'viewer145' order by created_at desc limit 1)
);

do $$
declare
  v_earning numeric;
  v_currency text;
begin
  select amount, currency into v_earning, v_currency
  from public.user_earnings
  where user_id = '00000000-0000-0000-0000-000000145003' and source_type = 'distribution'
  order by created_at desc limit 1;
  assert v_currency = 'MZN', 'a carteira devia ser creditada em MZN, ficou ' || v_currency;
  assert v_earning = 31.95, '0.5 USD devia converter para 31.95 MZN, ficou ' || v_earning;
  assert public._store_vault_balance('00000000-0000-0000-0000-0000000145a1', 'clients', 'AOA') = 47540,
    'o débito devia ser feito em AOA no cofre da receita';
end $$;

insert into public.participation_plans
  (id, code, name, description, price_usd, is_active, duration_days)
values
  ('00000000-0000-0000-0000-0000000145d1', 'qa-145-plan', 'Plano 145', 'Plano do teste 145.', 100, true, 365);

insert into public.participation_purchases
  (id, user_id, plan_id, plan_code, plan_name, amount_usd, amount_local,
   local_currency, exchange_rate, status, return_accrued, declaration_threshold_pct,
   declaration_fee_pct, declaration_bonus_pct, threshold_amount, ad_limit,
   daily_start_cap, duration_days, terms_version, store_id, resale_amount,
   resale_currency, payout_multiplier, payout_target)
values
  ('00000000-0000-0000-0000-0000000145e1', '00000000-0000-0000-0000-000000145003',
   '00000000-0000-0000-0000-0000000145d1', 'qa-145-plan', 'Plano 145',
   1.09, 1000, 'AOA', 920, 'active', 0, 420, 15, 18, 420, 10, 100, 365,
   '2026-12-15', '00000000-0000-0000-0000-0000000145a1', 1000, 'AOA', 2, 2000);

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000145001', false);
select public.store_credit_participation_return(
  '00000000-0000-0000-0000-0000000145e1', 600, 'Retorno 145', 'ret-145-1'
);

do $$
declare
  v_earning numeric;
  v_currency text;
  v_blocked boolean := false;
begin
  select amount, currency into v_earning, v_currency
  from public.user_earnings
  where source_type = 'participation_return'
  order by created_at desc limit 1;
  assert v_currency = 'MZN', 'o retorno devia ser creditado em MZN';
  assert v_earning = 41.67, '600 AOA deviam converter para 41.67 MZN, ficou ' || v_earning;
  assert public._store_vault_balance('00000000-0000-0000-0000-0000000145a1', 'clients', 'AOA') = 46940,
    'o retorno devia debitar o cofre em AOA';

  begin
    perform public.store_credit_participation_return(
      '00000000-0000-0000-0000-0000000145e1', 1500, 'Retorno acima do alvo', 'ret-145-2');
  exception when others then
    v_blocked := true;
  end;
  if not v_blocked then
    raise exception 'retorno acima do payout_target foi aceite';
  end if;
end $$;

rollback;

select 'TikTok CashPay 145 LIQUIDAÇÃO MULTI-MOEDA: OK' as resultado;
