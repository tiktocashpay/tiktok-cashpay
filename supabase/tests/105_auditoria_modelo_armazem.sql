-- 105: compra de participação pela loja, três cofres e retorno 2x.
\set ON_ERROR_STOP on

begin;

select set_config('request.jwt.claims', '{"aal":"aal2"}', false);

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
values
  ('00000000-0000-0000-0000-000000000701', 'owner105@example.test', now(),
   '{"full_name":"Owner 105","country":"Cabo Verde","currency":"CVE","terms_accepted":true,"age_confirmed":true}'::jsonb),
  ('00000000-0000-0000-0000-000000000702', 'client105@example.test', now(),
   '{"full_name":"Client 105","country":"Cabo Verde","currency":"CVE","terms_accepted":true,"age_confirmed":true}'::jsonb),
  ('00000000-0000-0000-0000-000000000703', 'finance105@example.test', now(),
   '{"full_name":"Finance 105","country":"Cabo Verde","currency":"CVE","terms_accepted":true,"age_confirmed":true}'::jsonb),
  ('00000000-0000-0000-0000-000000000704', 'outsider105@example.test', now(),
   '{"full_name":"Outsider 105","country":"Cabo Verde","currency":"CVE","terms_accepted":true,"age_confirmed":true}'::jsonb)
on conflict (id) do nothing;

insert into public.user_roles (user_id, role)
values ('00000000-0000-0000-0000-000000000703', 'finance')
on conflict (user_id, role) do nothing;

update public.profiles
set kyc_status = 'verified',
    terms_accepted_at = coalesce(terms_accepted_at, now()),
    age_confirmed_at = coalesce(age_confirmed_at, now())
where id in (
  '00000000-0000-0000-0000-000000000701',
  '00000000-0000-0000-0000-000000000702',
  '00000000-0000-0000-0000-000000000703',
  '00000000-0000-0000-0000-000000000704'
);

update public.finance_settings
set participation_enabled = true,
    declaration_enabled = true,
    participation_requires_kyc = true,
    store_vault_declaration_pct = 15,
    store_vault_clients_pct = 60,
    store_vault_profit_pct = 25,
    participation_return_multiplier = 2
where id = 1;

insert into public.stores
  (id, owner_id, name, slug, description, country, status, ad_limit, daily_start_cap, is_house)
values
  ('00000000-0000-0000-0000-0000000007a1', '00000000-0000-0000-0000-000000000701',
   'Loja Armazém', 'loja-armazem-105',
   'Loja para testar o modelo do armazém.', 'Cabo Verde', 'active', 10, 100000, false);

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000703', false);
select public.admin_save_participation_plan(
  null, 'armazem_105', 'Plano Armazém', 'Plano de participação do armazém.',
  100, 10, 420, 15, 18, 10, 100, 365, '2026-12-15', true, 1
);

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000701', false);
do $$
declare
  v_blocked boolean := false;
begin
  begin
    perform public.store_save_participation_offer(
      '00000000-0000-0000-0000-0000000007a1',
      (select id from public.participation_plans where code = 'armazem_105'),
      100, 'USD', 10, true);
  exception when others then
    v_blocked := true;
  end;
  if not v_blocked then raise exception 'oferta foi criada sem canal TikTok'; end if;
end $$;

select public.store_set_tiktok_channel(
  '00000000-0000-0000-0000-0000000007a1',
  'https://www.tiktok.com/@lojaarmazem'
);

select public.store_save_participation_offer(
  '00000000-0000-0000-0000-0000000007a1',
  (select id from public.participation_plans where code = 'armazem_105'),
  100, 'USD', 10, true
);

do $$
declare
  v_offer public.store_participation_offers;
begin
  select * into v_offer
  from public.store_participation_offers
  where store_id = '00000000-0000-0000-0000-0000000007a1';
  if v_offer.id is null then raise exception 'oferta não criada'; end if;
  if v_offer.resale_amount <> 100 or v_offer.currency <> 'USD' then
    raise exception 'oferta com valores errados';
  end if;
end $$;

insert into storage.objects (bucket_id, name, owner)
values (
  'participation-proofs',
  '00000000-0000-0000-0000-000000000702/comprovativo-105.pdf',
  '00000000-0000-0000-0000-000000000702'
);

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000702', false);
select public.purchase_participation_from_store(
  (select id from public.store_participation_offers
   where store_id = '00000000-0000-0000-0000-0000000007a1'),
  'REF-105', current_date,
  '00000000-0000-0000-0000-000000000702/comprovativo-105.pdf', true
);

do $$
declare
  v_purchase public.participation_purchases;
begin
  select * into v_purchase
  from public.participation_purchases
  where user_id = '00000000-0000-0000-0000-000000000702';
  if v_purchase.status <> 'pending_payment' then raise exception 'compra devia estar pendente'; end if;
  if v_purchase.store_id <> '00000000-0000-0000-0000-0000000007a1' then raise exception 'loja errada'; end if;
  if v_purchase.payout_multiplier <> 2 then raise exception 'multiplicador errado'; end if;
  if v_purchase.payout_target <> 200 then raise exception 'alvo do dobro errado: %', v_purchase.payout_target; end if;
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000701', false);
select public.store_review_participation_payment(
  (select id from public.participation_payments
   where user_id = '00000000-0000-0000-0000-000000000702'),
  'confirmed', 'Pagamento recebido'
);

do $$
declare
  v_status public.participation_purchases;
  v_summary jsonb;
  v_clients numeric;
begin
  select * into v_status from public.participation_purchases
  where user_id = '00000000-0000-0000-0000-000000000702';
  if v_status.status <> 'active' then raise exception 'compra devia estar ativa'; end if;

  v_summary := public.store_vault_summary('00000000-0000-0000-0000-0000000007a1');
  select (x ->> 'balance')::numeric into v_clients
  from jsonb_array_elements(v_summary -> 'vaults') x
  where x ->> 'kind' = 'clients';
  if v_clients <> 60 then raise exception 'cofre de clientes errado: %', v_clients; end if;
end $$;

select public.store_credit_participation_return(
  (select id from public.participation_purchases
   where user_id = '00000000-0000-0000-0000-000000000702'),
  20, 'Pagamento de retorno', 'ret-105-1'
);

do $$
declare
  v_balance numeric;
  v_earning numeric;
begin
  v_balance := public._store_vault_balance(
    '00000000-0000-0000-0000-0000000007a1', 'clients', 'USD');
  if v_balance <> 40 then raise exception 'cofre depois do pagamento errado: %', v_balance; end if;

  select coalesce(sum(amount), 0) into v_earning
  from public.user_earnings
  where user_id = '00000000-0000-0000-0000-000000000702'
    and source_type = 'participation_return';
  if v_earning <> 1850 then raise exception 'ganho do cliente errado: %', v_earning; end if;
end $$;

do $$
declare
  v_blocked boolean := false;
begin
  begin
    perform public.store_credit_participation_return(
      (select id from public.participation_purchases
       where user_id = '00000000-0000-0000-0000-000000000702'),
      100, 'Pagamento acima do cofre', 'ret-105-2');
  exception when others then
    v_blocked := true;
  end;
  if not v_blocked then raise exception 'cofre permitiu pagar sem saldo'; end if;
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000704', false);
do $$
declare
  v_blocked boolean := false;
begin
  begin
    perform public.store_vault_summary('00000000-0000-0000-0000-0000000007a1');
  exception when others then
    v_blocked := true;
  end;
  if not v_blocked then raise exception 'estranho viu os cofres'; end if;
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000703', false);
do $$
declare
  v_blocked boolean := false;
begin
  begin
    perform public.admin_update_store_vault_settings(15, 60, 30, 2, 0);
  exception when others then
    v_blocked := true;
  end;
  if not v_blocked then raise exception 'percentagens que não somam 100 foram aceites'; end if;
end $$;

select public.admin_update_store_vault_settings(15, 60, 25, 2, 0.5);

insert into storage.objects (bucket_id, name, owner)
values (
  'participation-proofs',
  '00000000-0000-0000-0000-000000000704/comprovativo-105.pdf',
  '00000000-0000-0000-0000-000000000704'
);

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000704', false);
select public.purchase_participation_plan(
  (select id from public.participation_plans where code = 'armazem_105'),
  'REF-DIRECT-105', current_date,
  '00000000-0000-0000-0000-000000000704/comprovativo-105.pdf', true
);

do $$
declare
  v_purchase public.participation_purchases;
begin
  select * into v_purchase
  from public.participation_purchases
  where user_id = '00000000-0000-0000-0000-000000000704';
  if v_purchase.store_id is not null then raise exception 'compra direta ficou ligada a loja'; end if;
  if v_purchase.payout_target <> round(v_purchase.amount_local * 2, 2) then raise exception 'compra direta sem alvo 2x: %', v_purchase.payout_target; end if;
end $$;

rollback;
