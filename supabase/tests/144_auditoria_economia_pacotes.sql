-- 144: a margem dos pacotes tem de financiar a recompensa a partir dos 60%
-- do cofre de clientes, e a compra guarda a recompensa desse momento.
\set ON_ERROR_STOP on

begin;

select set_config('request.jwt.claims', '{"aal":"aal2"}', false);
select set_config('request.headers', '{}', false);

insert into public.currency_rates (currency, units_per_usd)
values ('AOA', 920)
on conflict (currency) do update set units_per_usd = excluded.units_per_usd;

update public.finance_settings
set store_vault_declaration_pct = 15,
    store_vault_clients_pct = 60,
    store_vault_profit_pct = 25,
    reward_per_complete_usd = 0.5,
    package_margin_enforced = true,
    auto_reward_enabled = true
where id = 1;

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
values
  ('00000000-0000-0000-0000-000000144001', 'owner144@example.test', now(),
   '{"full_name":"Owner 144","country":"Angola","currency":"AOA","terms_accepted":true,"age_confirmed":true}'::jsonb),
  ('00000000-0000-0000-0000-000000144002', 'buyer144@example.test', now(),
   '{"full_name":"Buyer 144","country":"Angola","currency":"AOA","terms_accepted":true,"age_confirmed":true}'::jsonb),
  ('00000000-0000-0000-0000-000000144003', 'viewer144@example.test', now(),
   '{"full_name":"Viewer 144","country":"Angola","currency":"AOA","terms_accepted":true,"age_confirmed":true}'::jsonb)
on conflict (id) do nothing;

update public.profiles
set created_at = now() - interval '11 minutes',
    terms_accepted_at = now(),
    age_confirmed_at = now(),
    kyc_status = 'verified',
    currency = 'AOA'
where id::text like '00000000-0000-0000-0000-000000144%';

insert into public.stores
  (id, owner_id, name, slug, description, country, status, ad_limit, daily_start_cap, subscription_amount_usd)
values
  ('00000000-0000-0000-0000-0000000144a1', '00000000-0000-0000-0000-000000144001',
   'Loja 144', 'loja-144', 'Loja do teste de economia de pacotes.', 'Angola', 'active', 100, 1000, 25),
  ('00000000-0000-0000-0000-0000000144a2', '00000000-0000-0000-0000-000000144002',
   'Loja Comprador 144', 'loja-comprador-144', 'Loja do comprador 144.', 'Angola', 'active', 100, 1000, 25)
on conflict (id) do nothing;

insert into public.store_members (store_id, user_id, role)
values
  ('00000000-0000-0000-0000-0000000144a1', '00000000-0000-0000-0000-000000144001', 'owner'),
  ('00000000-0000-0000-0000-0000000144a2', '00000000-0000-0000-0000-000000144002', 'owner')
on conflict do nothing;

insert into public.ads
  (id, store_id, title, description, video_url, category, price, currency, status)
values
  ('00000000-0000-0000-0000-0000000144b1', '00000000-0000-0000-0000-0000000144a2',
   'Anúncio 144', 'Anúncio do teste de economia.', 'https://youtu.be/aqz-KE-bpKQ',
   'Tecnologia', 1000, 'AOA', 'active');

-- 46 000 AOA é o custo bruto; com 60% no cofre de clientes, o mínimo é 76 666,67.
insert into public.ad_packages
  (id, code, name, description, price_amount, currency, total_views, daily_views,
   duration_days, reward_per_view_usd, is_active)
values
  ('00000000-0000-0000-0000-0000000144c1', 'qa-144-unsafe', 'Pacote inseguro 144',
   'Pacote que não financia o cofre de clientes.', 46000, 'AOA', 100, 20, 7, 0.5, false);

do $$
declare
  v_blocked boolean := false;
begin
  begin
    update public.ad_packages set is_active = true
    where id = '00000000-0000-0000-0000-0000000144c1';
  exception when sqlstate '23514' then
    v_blocked := true;
  end;
  if not v_blocked then
    raise exception 'pacote abaixo do mínimo do cofre de clientes ficou ativo';
  end if;
end $$;

insert into public.ad_packages
  (id, code, name, description, price_amount, currency, total_views, daily_views,
   duration_days, reward_per_view_usd, is_active)
values
  ('00000000-0000-0000-0000-0000000144c2', 'qa-144-safe', 'Pacote seguro 144',
   'Pacote que financia os 60% do cofre de clientes.', 80000, 'AOA', 100, 20, 7, 0.5, true);

insert into public.store_package_offers
  (store_id, package_id, resale_amount, currency, commission_pct, is_active)
values
  ('00000000-0000-0000-0000-0000000144a1', '00000000-0000-0000-0000-0000000144c2',
   80000, 'AOA', 0, true);

do $$
declare
  v_blocked boolean := false;
begin
  begin
    insert into public.store_package_offers
      (store_id, package_id, resale_amount, currency, commission_pct, is_active)
    values
      ('00000000-0000-0000-0000-0000000144a1', '00000000-0000-0000-0000-0000000144c2',
       46000, 'AOA', 0, true);
  exception when sqlstate 'P0001' then
    v_blocked := true;
  end;
  if not v_blocked then
    raise exception 'revenda abaixo do mínimo do cofre de clientes foi aceite';
  end if;
end $$;

insert into public.package_purchases
  (buyer_id, store_id, package_id, ad_id, buyer_name, store_name, store_slug,
   package_name, package_code, amount, currency, status, reference, paid_on,
   proof_path, views_total, views_remaining, duration_days)
values
  ('00000000-0000-0000-0000-000000144002', '00000000-0000-0000-0000-0000000144a1',
   '00000000-0000-0000-0000-0000000144c2', '00000000-0000-0000-0000-0000000144b1',
   'Buyer 144', 'Loja 144', 'loja-144', 'Pacote seguro 144', 'qa-144-safe',
   80000, 'AOA', 'proof_submitted', 'REF-144-1', current_date, 'purged:144', 100, 100, 7);

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000144001', false);
select public.review_package_purchase(
  (select id from public.package_purchases where reference = 'REF-144-1'),
  'confirmed', 'Confirmado no teste 144'
);

do $$
declare
  v_purchase public.package_purchases;
begin
  select * into v_purchase from public.package_purchases where reference = 'REF-144-1';
  assert v_purchase.reward_per_view_usd = 0.5,
    'a compra devia guardar 0.5 USD por view, ficou ' || v_purchase.reward_per_view_usd;
  assert public._store_vault_balance('00000000-0000-0000-0000-0000000144a1', 'clients', 'AOA') = 48000,
    'o cofre de clientes devia receber 60% de 80000';
end $$;

-- Alterar a recompensa do pacote depois da compra não pode desfinanciar a compra.
alter table public.ad_packages disable trigger trg_sync_package_reward_from_finance;
alter table public.ad_packages disable trigger trg_validate_ad_package_margin;
update public.ad_packages set reward_per_view_usd = 2.0
where id = '00000000-0000-0000-0000-0000000144c2';
alter table public.ad_packages enable trigger trg_sync_package_reward_from_finance;
alter table public.ad_packages enable trigger trg_validate_ad_package_margin;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000144003', false);
insert into public.ad_distributions
  (ad_id, store_id, event, watched_seconds, viewer_ref, user_id, package_purchase_id)
values
  ('00000000-0000-0000-0000-0000000144b1', '00000000-0000-0000-0000-0000000144a2',
   'complete', 15, 'viewer144', '00000000-0000-0000-0000-000000144003',
   (select id from public.package_purchases where reference = 'REF-144-1'));

select public._settle_completed_distribution(
  (select id from public.ad_distributions where viewer_ref = 'viewer144' order by created_at desc limit 1)
);

do $$
declare
  v_earning numeric;
begin
  select amount into v_earning from public.user_earnings
  where user_id = '00000000-0000-0000-0000-000000144003' and source_type = 'distribution'
  order by created_at desc limit 1;
  assert v_earning = 460,
    'a recompensa devia usar o snapshot de 0.5 USD (460 AOA), ficou ' || v_earning;
  assert public._store_vault_balance('00000000-0000-0000-0000-0000000144a1', 'clients', 'AOA') = 47540,
    'a recompensa devia sair do cofre de clientes da loja vendedora';
end $$;

rollback;

select 'TikTok CashPay 144 ECONOMIA DE PACOTES: OK' as resultado;
