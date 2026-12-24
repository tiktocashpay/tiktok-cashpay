-- 096: auditoria da compra de pacotes de anúncios.
-- Cobre comprovativo real, venda pela própria loja, comissão fixada e revisão.
\set ON_ERROR_STOP on

begin;

-- Fixtures usam recompensa de 0,0001 USD; alinhar com o trigger 117.
update public.finance_settings set reward_per_complete_usd = 0.0001 where id = 1;

select set_config('request.jwt.claims', '{"aal":"aal2"}', false);

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
values
  ('00000000-0000-0000-0000-000000000301', 'pack-owner@example.test', now(),
   '{"full_name":"Pack Owner","country":"Angola","currency":"AOA","terms_accepted":true,"age_confirmed":true}'::jsonb),
  ('00000000-0000-0000-0000-000000000302', 'pack-finance@example.test', now(),
   '{"full_name":"Pack Finance","country":"Angola","currency":"AOA","terms_accepted":true,"age_confirmed":true}'::jsonb),
  ('00000000-0000-0000-0000-000000000303', 'pack-buyer@example.test', now(),
   '{"full_name":"Pack Buyer","country":"Angola","currency":"AOA","terms_accepted":true,"age_confirmed":true}'::jsonb),
  ('00000000-0000-0000-0000-000000000304', 'pack-member@example.test', now(),
   '{"full_name":"Pack Member","country":"Angola","currency":"AOA","terms_accepted":true,"age_confirmed":true}'::jsonb)
on conflict (id) do nothing;

insert into public.user_roles (user_id, role)
values ('00000000-0000-0000-0000-000000000302', 'finance')
on conflict (user_id, role) do nothing;

update public.profiles
set created_at = now() - interval '11 minutes'
where id in (
  '00000000-0000-0000-0000-000000000301',
  '00000000-0000-0000-0000-000000000302',
  '00000000-0000-0000-0000-000000000303',
  '00000000-0000-0000-0000-000000000304'
);

insert into public.stores
  (id, owner_id, name, slug, description, country, status, ad_limit, daily_start_cap, is_house)
values
  ('00000000-0000-0000-0000-0000000003a1', '00000000-0000-0000-0000-000000000301',
   'Loja Pacotes', 'loja-pacotes-096',
   'Loja de teste para auditar a compra de pacotes.', 'Angola', 'active', 10, 100000, false),
  ('00000000-0000-0000-0000-0000000003a2', '00000000-0000-0000-0000-000000000303',
   'Loja Comprador Pacotes', 'loja-comprador-pacotes-096',
   'Loja do comprador usada para o anúncio do pacote.', 'Angola', 'active', 10, 100000, false);

insert into public.ads
  (id, store_id, title, description, video_url, category, price, currency, status)
values
  ('00000000-0000-0000-0000-0000000003b2', '00000000-0000-0000-0000-0000000003a2',
   'Anúncio do comprador', 'Descrição suficientemente longa para o teste.',
   'https://youtu.be/aqz-KE-bpKQ', 'Tecnologia', 1000, 'AOA', 'active'),
  ('00000000-0000-0000-0000-0000000003b3', '00000000-0000-0000-0000-0000000003a2',
   'Anúncio em rascunho', 'Descrição suficientemente longa para o teste.',
   'https://youtu.be/aqz-KE-bpKQ', 'Tecnologia', 1000, 'AOA', 'draft');

insert into public.store_payout_accounts
  (store_id, bank_name, account_holder, country, currency, account_number, status)
values
  ('00000000-0000-0000-0000-0000000003a1', 'Banco Pacotes', 'Titular Pacotes',
   'Angola', 'AOA', 'AO06000000000000000000096', 'verified');

insert into public.ad_packages
  (id, code, name, description, price_amount, currency, total_views, daily_views, duration_days, reward_per_view_usd, is_active)
values
  ('00000000-0000-0000-0000-0000000003b1', 'audit-pacotes-096', 'Pacote Auditoria',
   'Pacote de teste.', 1000, 'AOA', 100, 15, 7, 0.0001, true);

insert into public.store_package_offers
  (store_id, package_id, resale_amount, currency, commission_pct, is_active)
values
  ('00000000-0000-0000-0000-0000000003a1', '00000000-0000-0000-0000-0000000003b1',
   1200, 'AOA', 20, true);

-- 1. Comprovativo fora do bucket do comprador é rejeitado --------------------

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000303', false);
do $$
declare
  v_blocked boolean := false;
begin
  begin
    perform public.purchase_package_v2(
      '00000000-0000-0000-0000-0000000003a1',
      '00000000-0000-0000-0000-0000000003b1',
      'REF-FALSA-1', current_date, 'outro-user/proof.pdf',
      '00000000-0000-0000-0000-0000000003b2'
    );
  exception when others then
    v_blocked := true;
  end;
  if not v_blocked then raise exception 'compra aceitou comprovativo de outro utilizador'; end if;
end $$;

-- 1.1. Compra sem anúncio é rejeitada ---------------------------------------

do $$
declare
  v_blocked boolean := false;
begin
  begin
    perform public.purchase_package_v2(
      '00000000-0000-0000-0000-0000000003a1',
      '00000000-0000-0000-0000-0000000003b1',
      'REF-SEM-ANUNCIO', current_date,
      '00000000-0000-0000-0000-000000000303/proof.pdf', null
    );
  exception when others then
    v_blocked := true;
  end;
  if not v_blocked then raise exception 'compra sem anúncio foi aceite'; end if;
end $$;

-- 1.2. Compra com anúncio não ativo é rejeitada ------------------------------

do $$
declare
  v_blocked boolean := false;
begin
  begin
    perform public.purchase_package_v2(
      '00000000-0000-0000-0000-0000000003a1',
      '00000000-0000-0000-0000-0000000003b1',
      'REF-ANUNCIO-RASCUNHO', current_date,
      '00000000-0000-0000-0000-000000000303/proof.pdf',
      '00000000-0000-0000-0000-0000000003b3'
    );
  exception when others then
    v_blocked := true;
  end;
  if not v_blocked then raise exception 'compra com anúncio em rascunho foi aceite'; end if;
end $$;

-- 2. Membro da loja não pode comprar da própria loja -------------------------

insert into public.store_members (store_id, user_id, role)
values ('00000000-0000-0000-0000-0000000003a1', '00000000-0000-0000-0000-000000000304', 'manager');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000304', false);
do $$
declare
  v_blocked boolean := false;
begin
  begin
    perform public.purchase_package_v2(
      '00000000-0000-0000-0000-0000000003a1',
      '00000000-0000-0000-0000-0000000003b1',
      'REF-MEMBRO-1', current_date, '00000000-0000-0000-0000-000000000304/proof.pdf',
      '00000000-0000-0000-0000-0000000003b2'
    );
  exception when others then
    v_blocked := true;
  end;
  if not v_blocked then raise exception 'membro comprou pacote da própria loja'; end if;
end $$;

delete from public.store_members
where store_id = '00000000-0000-0000-0000-0000000003a1'
  and user_id = '00000000-0000-0000-0000-000000000304';

-- 3. Compra válida guarda a comissão da oferta nesse momento -----------------

insert into storage.objects (bucket_id, name)
values ('package-proofs', '00000000-0000-0000-0000-000000000303/proof.pdf');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000303', false);
select public.purchase_package_v2(
  '00000000-0000-0000-0000-0000000003a1',
  '00000000-0000-0000-0000-0000000003b1',
  'REF-PACOTE-1', current_date,
  '00000000-0000-0000-0000-000000000303/proof.pdf',
  '00000000-0000-0000-0000-0000000003b2'
);

do $$
declare
  v_purchase public.package_purchases;
begin
  select * into v_purchase from public.package_purchases
  where buyer_id = '00000000-0000-0000-0000-000000000303';
  if v_purchase.id is null then raise exception 'compra não foi registada'; end if;
  if v_purchase.status <> 'proof_submitted' then raise exception 'compra ficou em estado errado'; end if;
  if v_purchase.commission_pct <> 20 then raise exception 'comissão da oferta não foi guardada: %', v_purchase.commission_pct; end if;
end $$;

-- 4. Alterar a oferta depois da compra não altera a comissão devida ----------

update public.store_package_offers
set commission_pct = 50
where store_id = '00000000-0000-0000-0000-0000000003a1'
  and package_id = '00000000-0000-0000-0000-0000000003b1';

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000301', false);
select public.review_package_purchase(
  (select id from public.package_purchases where buyer_id = '00000000-0000-0000-0000-000000000303'),
  'confirmed', 'Comprovativo conferido'
);

do $$
declare
  v_purchase public.package_purchases;
  v_revenue numeric;
  v_declaration numeric;
  v_clients numeric;
  v_profit numeric;
begin
  select * into v_purchase from public.package_purchases
  where buyer_id = '00000000-0000-0000-0000-000000000303';
  if v_purchase.status <> 'confirmed' then raise exception 'compra não foi confirmada'; end if;

  select amount into v_revenue from public.store_revenues
  where source_type = 'viewer_package' and source_id = v_purchase.id;
  if v_revenue <> 1200 then raise exception 'receita da loja devia ser 1200, foi %', v_revenue; end if;

  v_declaration := public._store_vault_balance('00000000-0000-0000-0000-0000000003a1', 'declaration', 'AOA');
  v_clients := public._store_vault_balance('00000000-0000-0000-0000-0000000003a1', 'clients', 'AOA');
  v_profit := public._store_vault_balance('00000000-0000-0000-0000-0000000003a1', 'profit', 'AOA');
  if v_declaration <> 180 or v_clients <> 720 or v_profit <> 300 then
    raise exception 'split 15/60/25 errado: % / % / %', v_declaration, v_clients, v_profit;
  end if;

  if exists (
    select 1 from public.company_revenues
    where source_type = 'package_purchase' and source_id = v_purchase.id
  ) then raise exception 'pacote ainda criou receita da empresa'; end if;
end $$;

-- 5. Confirmação sem comprovativo submetido é bloqueada ----------------------

insert into public.package_purchases
  (buyer_id, store_id, package_id, ad_id, buyer_name, store_name, store_slug,
   package_name, package_code, amount, currency, status, reference, paid_on,
   views_total, views_daily, duration_days, commission_pct)
values
  ('00000000-0000-0000-0000-000000000303', '00000000-0000-0000-0000-0000000003a1',
   '00000000-0000-0000-0000-0000000003b1', '00000000-0000-0000-0000-0000000003b2', 'Pack Buyer', 'Loja Pacotes', 'loja-pacotes-096',
   'Pacote Auditoria', 'audit-pacotes-096', 1200, 'AOA', 'requested', 'REF-SEM-PROVA',
   current_date, 100, 15, 7, 20);

do $$
declare
  v_purchase_id uuid;
  v_confirmed boolean := false;
begin
  select id into v_purchase_id from public.package_purchases
  where reference = 'REF-SEM-PROVA';
  begin
    perform public.review_package_purchase(v_purchase_id, 'confirmed', 'Tentativa sem prova');
    v_confirmed := true;
  exception when others then
    null;
  end;
  if v_confirmed then raise exception 'compra sem comprovativo foi confirmada'; end if;
  if (select status from public.package_purchases where id = v_purchase_id) <> 'requested' then
    raise exception 'estado mudou após confirmação inválida';
  end if;
end $$;

-- 5.1. Comprovativo em falta no Storage também bloqueia a confirmação --------

insert into public.package_purchases
  (buyer_id, store_id, package_id, ad_id, buyer_name, store_name, store_slug,
   package_name, package_code, amount, currency, status, reference, paid_on,
   proof_path, views_total, views_daily, duration_days, commission_pct)
values
  ('00000000-0000-0000-0000-000000000303', '00000000-0000-0000-0000-0000000003a1',
   '00000000-0000-0000-0000-0000000003b1', '00000000-0000-0000-0000-0000000003b2', 'Pack Buyer', 'Loja Pacotes', 'loja-pacotes-096',
   'Pacote Auditoria', 'audit-pacotes-096', 1200, 'AOA', 'proof_submitted', 'REF-FICHEIRO-EM-FALTA',
   current_date, '00000000-0000-0000-0000-000000000303/em-falta.pdf', 100, 15, 7, 20);

do $$
declare
  v_purchase_id uuid;
  v_confirmed boolean := false;
begin
  select id into v_purchase_id from public.package_purchases
  where reference = 'REF-FICHEIRO-EM-FALTA';
  begin
    perform public.review_package_purchase(v_purchase_id, 'confirmed', 'Tentativa sem ficheiro');
    v_confirmed := true;
  exception when others then
    null;
  end;
  if v_confirmed then raise exception 'compra foi confirmada sem ficheiro no Storage'; end if;
end $$;

-- 6. Comprovativo já purgado pode ser decidido pelo histórico ----------------

insert into public.package_purchases
  (buyer_id, store_id, package_id, ad_id, buyer_name, store_name, store_slug,
   package_name, package_code, amount, currency, status, reference, paid_on,
   proof_path, views_total, views_daily, duration_days, commission_pct)
values
  ('00000000-0000-0000-0000-000000000303', '00000000-0000-0000-0000-0000000003a1',
   '00000000-0000-0000-0000-0000000003b1', '00000000-0000-0000-0000-0000000003b2', 'Pack Buyer', 'Loja Pacotes', 'loja-pacotes-096',
   'Pacote Auditoria', 'audit-pacotes-096', 1200, 'AOA', 'proof_submitted', 'REF-PURGADA',
   current_date, 'purged:303/old.pdf', 100, 15, 7, 20);

do $$
declare
  v_purchase_id uuid;
begin
  select id into v_purchase_id from public.package_purchases where reference = 'REF-PURGADA';
  perform public.review_package_purchase(v_purchase_id, 'confirmed', 'Histórico auditado');
  if (select status from public.package_purchases where id = v_purchase_id) <> 'confirmed' then
    raise exception 'compra purgada não fechou';
  end if;
end $$;

-- 7. Compra já confirmada não pode ser confirmada outra vez ------------------

do $$
declare
  v_purchase_id uuid;
  v_reconfirmed boolean := false;
begin
  select id into v_purchase_id from public.package_purchases
  where buyer_id = '00000000-0000-0000-0000-000000000303'
    and reference = 'REF-PACOTE-1';
  begin
    perform public.review_package_purchase(v_purchase_id, 'confirmed', 'Repetição');
    v_reconfirmed := true;
  exception when others then
    null;
  end;
  if v_reconfirmed then raise exception 'compra confirmada foi confirmada novamente'; end if;
end $$;

rollback;
