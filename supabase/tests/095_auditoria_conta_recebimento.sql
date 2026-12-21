-- 095: auditoria da conta de recebimento da loja.
-- Cobre submissão, validação, verificação, rejeição, reenvio e uso na compra.
\set ON_ERROR_STOP on

begin;

-- Fixtures usam recompensa de 0,0001 USD; alinhar com o trigger 117.
update public.finance_settings set reward_per_complete_usd = 0.0001 where id = 1;

select set_config('request.jwt.claims', '{"aal":"aal2"}', false);

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
values
  ('00000000-0000-0000-0000-000000000201', 'payout-owner@example.test', now(),
   '{"full_name":"Payout Owner","country":"Angola","currency":"AOA","terms_accepted":true,"age_confirmed":true}'::jsonb),
  ('00000000-0000-0000-0000-000000000202', 'payout-finance@example.test', now(),
   '{"full_name":"Payout Finance","country":"Angola","currency":"AOA","terms_accepted":true,"age_confirmed":true}'::jsonb),
  ('00000000-0000-0000-0000-000000000203', 'payout-other@example.test', now(),
   '{"full_name":"Payout Other","country":"Angola","currency":"AOA","terms_accepted":true,"age_confirmed":true}'::jsonb),
  ('00000000-0000-0000-0000-000000000204', 'payout-buyer@example.test', now(),
   '{"full_name":"Payout Buyer","country":"Angola","currency":"AOA","terms_accepted":true,"age_confirmed":true}'::jsonb)
on conflict (id) do nothing;

insert into public.user_roles (user_id, role)
values ('00000000-0000-0000-0000-000000000202', 'finance')
on conflict (user_id, role) do nothing;

update public.profiles
set created_at = now() - interval '11 minutes'
where id in (
  '00000000-0000-0000-0000-000000000201',
  '00000000-0000-0000-0000-000000000202',
  '00000000-0000-0000-0000-000000000203',
  '00000000-0000-0000-0000-000000000204'
);

insert into public.stores
  (id, owner_id, name, slug, description, country, status, ad_limit, daily_start_cap, is_house)
values
  ('00000000-0000-0000-0000-0000000002a1', '00000000-0000-0000-0000-000000000201',
   'Loja Recebimentos', 'loja-recebimentos-095',
   'Loja de teste para auditar a conta de recebimento.', 'Angola', 'active', 10, 100000, false),
  ('00000000-0000-0000-0000-0000000002a2', '00000000-0000-0000-0000-000000000204',
   'Loja Comprador', 'loja-comprador-095',
   'Loja do comprador usada apenas para o anúncio do pacote.', 'Angola', 'active', 10, 100000, false);

insert into public.ads
  (id, store_id, title, description, video_url, category, price, currency, status)
values
  ('00000000-0000-0000-0000-0000000002b1', '00000000-0000-0000-0000-0000000002a2',
   'Anúncio do comprador', 'Descrição suficientemente longa para o teste.',
   'https://youtu.be/aqz-KE-bpKQ', 'Tecnologia', 1000, 'AOA', 'active');

insert into public.ad_packages
  (code, name, description, price_amount, currency, total_views, daily_views, duration_days, reward_per_view_usd, is_active)
values
  ('audit-recebimentos-095', 'Auditoria', 'Pacote de teste.', 1000, 'AOA', 100, 15, 7, 0.0001, true);

insert into public.store_package_offers
  (store_id, package_id, resale_amount, currency, commission_pct, is_active)
select
  '00000000-0000-0000-0000-0000000002a1', id, 1200, 'AOA', 0, true
from public.ad_packages
where code = 'audit-recebimentos-095';

-- 1. Campos inválidos não podem ser aceites pelo servidor --------------------

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000201', false);
do $$
declare
  v_blocked boolean;
begin
  v_blocked := false;
  begin
    perform public.store_submit_payout_account(
      '00000000-0000-0000-0000-0000000002a1', '', '', 'Angola', 'AOA', 'AO06000000000000000000001'
    );
  exception when others then
    v_blocked := true;
  end;
  if not v_blocked then raise exception 'conta sem banco e titular foi aceite'; end if;

  v_blocked := false;
  begin
    perform public.store_submit_payout_account(
      '00000000-0000-0000-0000-0000000002a1', 'Banco Teste', 'Titular Teste', 'Angola', 'ZZZ', 'AO06000000000000000000001'
    );
  exception when others then
    v_blocked := true;
  end;
  if not v_blocked then raise exception 'moeda inexistente foi aceite'; end if;

  v_blocked := false;
  begin
    perform public.store_submit_payout_account(
      '00000000-0000-0000-0000-0000000002a1', 'Banco Teste', 'Titular Teste', '', 'AOA', 'AO06000000000000000000001'
    );
  exception when others then
    v_blocked := true;
  end;
  if not v_blocked then raise exception 'conta sem país foi aceite'; end if;
end $$;

-- 2. Submissão válida fica pendente e não aparece ao comprador ----------------

select public.store_submit_payout_account(
  '00000000-0000-0000-0000-0000000002a1', 'Banco Teste', 'Titular Teste',
  'Angola', 'AOA', 'AO06000000000000000000001'
);

do $$
declare
  v_account public.store_payout_accounts;
  v_public jsonb;
begin
  select * into v_account from public.store_payout_accounts
  where store_id = '00000000-0000-0000-0000-0000000002a1';
  if v_account.status <> 'submitted' then raise exception 'conta não ficou pendente: %', v_account.status; end if;
  if v_account.reviewed_by is not null or v_account.reviewed_at is not null then
    raise exception 'conta pendente conservou revisão antiga';
  end if;

  v_public := public.public_store_payment_account('00000000-0000-0000-0000-0000000002a1');
  if v_public is not null then raise exception 'conta pendente apareceu ao comprador'; end if;
end $$;

-- 3. Compra bloqueada enquanto a conta não está verificada -------------------

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000204', false);
do $$
declare
  v_blocked boolean := false;
begin
  begin
    perform public.purchase_package_v2(
      '00000000-0000-0000-0000-0000000002a1',
      (select id from public.ad_packages where code = 'audit-recebimentos-095'),
      'REF-PENDENTE-1', current_date, '00000000-0000-0000-0000-000000000204/proof.pdf',
      '00000000-0000-0000-0000-0000000002b1'
    );
  exception when others then
    v_blocked := true;
  end;
  if not v_blocked then raise exception 'compra foi aceite sem conta verificada'; end if;
end $$;

-- 4. Financeiro verifica; comprador passa a ver a conta -----------------------

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000202', false);
select public.admin_review_payout_account(
  (select id from public.store_payout_accounts where store_id = '00000000-0000-0000-0000-0000000002a1'),
  'verified', 'Titularidade confirmada'
);

do $$
declare
  v_account public.store_payout_accounts;
  v_public jsonb;
begin
  select * into v_account from public.store_payout_accounts
  where store_id = '00000000-0000-0000-0000-0000000002a1';
  if v_account.status <> 'verified' then raise exception 'conta não foi verificada: %', v_account.status; end if;
  if v_account.reviewed_by is null or v_account.reviewed_at is null then raise exception 'revisão não registada'; end if;

  v_public := public.public_store_payment_account('00000000-0000-0000-0000-0000000002a1');
  if v_public is null then raise exception 'conta verificada não apareceu ao comprador'; end if;
  if v_public ->> 'account_number' <> 'AO06000000000000000000001' then raise exception 'número público errado'; end if;
  if v_public ? 'review_reason' or v_public ? 'reviewed_by' or v_public ? 'reviewed_at' then
    raise exception 'conta pública expôs dados internos de revisão';
  end if;
end $$;

-- 5. Nova versão volta a pendente e limpa a revisão anterior -----------------

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000201', false);
select public.store_submit_payout_account(
  '00000000-0000-0000-0000-0000000002a1', 'Banco Novo', 'Titular Novo',
  'Angola', 'AOA', 'AO06000000000000000000002'
);

do $$
declare
  v_account public.store_payout_accounts;
begin
  select * into v_account from public.store_payout_accounts
  where store_id = '00000000-0000-0000-0000-0000000002a1';
  if v_account.status <> 'submitted' then raise exception 'nova versão não ficou pendente'; end if;
  if v_account.reviewed_by is not null or v_account.reviewed_at is not null or v_account.review_reason is not null then
    raise exception 'nova versão conservou revisão anterior';
  end if;
  if public.public_store_payment_account('00000000-0000-0000-0000-0000000002a1') is not null then
    raise exception 'conta em reapreciação apareceu ao comprador';
  end if;
end $$;

-- 6. Rejeição, bloqueio de nova verificação e reenvio ------------------------

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000202', false);
select public.admin_review_payout_account(
  (select id from public.store_payout_accounts where store_id = '00000000-0000-0000-0000-0000000002a1'),
  'rejected', 'Titular não corresponde'
);

do $$
declare
  v_account public.store_payout_accounts;
  v_reverified boolean := false;
begin
  select * into v_account from public.store_payout_accounts
  where store_id = '00000000-0000-0000-0000-0000000002a1';
  if v_account.status <> 'rejected' or v_account.review_reason <> 'Titular não corresponde' then
    raise exception 'rejeição não ficou registada';
  end if;

  begin
    perform public.admin_review_payout_account(v_account.id, 'verified', 'Tentativa após rejeição');
    v_reverified := true;
  exception when others then
    null;
  end;
  if v_reverified then raise exception 'conta rejeitada foi verificada sem novo pedido'; end if;
  if (select status from public.store_payout_accounts where id = v_account.id) <> 'rejected' then
    raise exception 'estado mudou após verificação inválida';
  end if;
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000201', false);
select public.store_submit_payout_account(
  '00000000-0000-0000-0000-0000000002a1', 'Banco Final', 'Titular Final',
  'Angola', 'AOA', 'AO06000000000000000000003'
);

do $$
declare
  v_account public.store_payout_accounts;
begin
  select * into v_account from public.store_payout_accounts
  where store_id = '00000000-0000-0000-0000-0000000002a1';
  if v_account.status <> 'submitted' or v_account.review_reason is not null then
    raise exception 'reenvio após rejeição não limpou o pedido';
  end if;
end $$;

-- 7. Não membro não pode alterar a conta -------------------------------------

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000203', false);
do $$
declare
  v_blocked boolean := false;
begin
  begin
    perform public.store_submit_payout_account(
      '00000000-0000-0000-0000-0000000002a1', 'Banco Invasor', 'Invasor',
      'Angola', 'AOA', 'AO06000000000000000000009'
    );
  exception when others then
    v_blocked := true;
  end;
  if not v_blocked then raise exception 'não membro alterou a conta de recebimento'; end if;
end $$;

-- 8. Verificação final e compra com a conta já visível -----------------------

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000202', false);
select public.admin_review_payout_account(
  (select id from public.store_payout_accounts where store_id = '00000000-0000-0000-0000-0000000002a1'),
  'verified', 'Documentação final confirmada'
);

insert into storage.objects (bucket_id, name)
values ('package-proofs', '00000000-0000-0000-0000-000000000204/proof.pdf');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000204', false);
select public.purchase_package_v2(
  '00000000-0000-0000-0000-0000000002a1',
  (select id from public.ad_packages where code = 'audit-recebimentos-095'),
  'REF-FINAL-1', current_date, '00000000-0000-0000-0000-000000000204/proof.pdf',
  '00000000-0000-0000-0000-0000000002b1'
);

do $$
declare
  v_purchase public.package_purchases;
begin
  select * into v_purchase from public.package_purchases
  where buyer_id = '00000000-0000-0000-0000-000000000204';
  if v_purchase.id is null then raise exception 'compra não foi registada'; end if;
  if v_purchase.status <> 'proof_submitted' then raise exception 'compra ficou com estado errado: %', v_purchase.status; end if;
  if v_purchase.payment_account_number <> 'AO06000000000000000000003' then
    raise exception 'compra não usou a conta verificada atual';
  end if;
end $$;

rollback;
