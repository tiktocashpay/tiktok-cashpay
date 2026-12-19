-- 070: comunidade obrigatória, cupões e ativação condicionada.
\set ON_ERROR_STOP on

begin;

select set_config('request.jwt.claims', '{"aal":"aal2"}', false);

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
values
  ('00000000-0000-0000-0000-000000000001', 'owner@example.test', now(),
   '{"full_name":"Owner","country":"Angola","currency":"AOA","terms_accepted":true,"age_confirmed":true}'::jsonb),
  ('00000000-0000-0000-0000-000000000002', 'coupon1@example.test', now(),
   '{"full_name":"Coupon One","country":"Angola","currency":"AOA","terms_accepted":true,"age_confirmed":true}'::jsonb),
  ('00000000-0000-0000-0000-000000000003', 'coupon2@example.test', now(),
   '{"full_name":"Coupon Two","country":"Angola","currency":"AOA","terms_accepted":true,"age_confirmed":true}'::jsonb),
  ('00000000-0000-0000-0000-000000000005', 'coupon3@example.test', now(),
   '{"full_name":"Coupon Three","country":"Angola","currency":"AOA","terms_accepted":true,"age_confirmed":true}'::jsonb),
  ('00000000-0000-0000-0000-00000000000a', 'admin@example.test', now(),
   '{"full_name":"Admin","country":"Angola","currency":"AOA","terms_accepted":true,"age_confirmed":true}'::jsonb),
  ('00000000-0000-0000-0000-00000000000b', 'finance@example.test', now(),
   '{"full_name":"Finance","country":"Angola","currency":"AOA","terms_accepted":true,"age_confirmed":true}'::jsonb)
on conflict (id) do nothing;

insert into public.user_roles (user_id, role)
values
  ('00000000-0000-0000-0000-00000000000a', 'admin'),
  ('00000000-0000-0000-0000-00000000000b', 'finance')
on conflict (user_id, role) do nothing;

update public.profiles
set created_at = now() - interval '11 minutes'
where id in (
  '00000000-0000-0000-0000-000000000001',
  '00000000-0000-0000-0000-000000000002',
  '00000000-0000-0000-0000-000000000003',
  '00000000-0000-0000-0000-000000000005',
  '00000000-0000-0000-0000-00000000000a',
  '00000000-0000-0000-0000-00000000000b'
);

insert into public.platform_bank_accounts
  (country, bank_name, account_holder, currency, account_number, method, status)
values
  ('Angola', 'Banco Teste', 'TikTok CashPay', 'AOA', 'AO00000000000000000000000', 'iban', 'active')
on conflict do nothing;

update public.platform_settings
set community_required = true,
    community_min_members = 100
where id = 1;

-- Link inválido não cria loja -------------------------------------------------

do $$
declare
  v_failed boolean := false;
begin
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', false);
  begin
    perform public.create_store_request_v3(
      'Loja Inválida', 'Descrição suficientemente longa para o teste.', 'Angola',
      'loja_semestral', 'whatsapp', 'https://evil.example/group', 'Comunidade', 150, true, null
    );
  exception when others then
    v_failed := true;
  end;
  if not v_failed then
    raise exception 'link inválido foi aceite';
  end if;
  if exists (select 1 from public.stores where owner_id = '00000000-0000-0000-0000-000000000001') then
    raise exception 'loja criada com link inválido';
  end if;
end $$;

-- v2 bloqueada quando a comunidade é obrigatória ------------------------------

do $$
declare
  v_blocked boolean := false;
begin
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', false);
  begin
    perform public.create_store_request_v2(
      'Loja Antiga', 'Descrição suficientemente longa para o teste.', 'Angola', 'loja_semestral'
    );
  exception when others then
    v_blocked := true;
  end;
  if not v_blocked then
    raise exception 'v2 não foi bloqueada';
  end if;
end $$;

-- Loja paga: comunidade pendente; pagamento confirmado; ativação só depois ---

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', false);

select public.create_store_request_v3(
  'Loja Paga', 'Descrição suficientemente longa para o teste.', 'Angola',
  'loja_semestral', 'whatsapp', 'https://chat.whatsapp.com/ABCDEFGHIJK',
  'Comunidade Paga', 150, true, null
);

do $$
declare
  v_store public.stores;
  v_community public.store_communities;
  v_payment public.store_join_payments;
begin
  select * into v_store from public.stores where owner_id = '00000000-0000-0000-0000-000000000001';
  select * into v_community from public.store_communities where store_id = v_store.id;
  select * into v_payment from public.store_join_payments where store_id = v_store.id;
  if v_store.status <> 'payment_pending' then raise exception 'estado inicial errado: %', v_store.status; end if;
  if v_community.status <> 'pending' then raise exception 'comunidade devia estar pendente'; end if;
  if v_payment.status <> 'initiated' then raise exception 'pagamento devia estar iniciado'; end if;
  if v_payment.amount_usd <> 25 then raise exception 'valor do plano errado'; end if;
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
select public.admin_review_community(
  (select id from public.stores where owner_id = '00000000-0000-0000-0000-000000000001'),
  'approved', 150, 'Comunidade verificada'
);

do $$
declare
  v_status text;
begin
  select status into v_status from public.stores where owner_id = '00000000-0000-0000-0000-000000000001';
  if v_status <> 'payment_pending' then raise exception 'loja ativou antes do pagamento: %', v_status; end if;
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', false);
do $$
declare
  v_payment public.store_join_payments;
begin
  select * into v_payment
  from public.store_join_payments
  where store_id = (select id from public.stores where owner_id = '00000000-0000-0000-0000-000000000001');
  insert into storage.objects (bucket_id, name)
  values ('join-proofs', v_payment.store_id::text || '/comprovativo.pdf');
  perform public.submit_join_proof(
    v_payment.store_id, 'REF-COMUNIDADE-1', current_date,
    v_payment.store_id::text || '/comprovativo.pdf', v_payment.bank_account_id
  );
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
select public.admin_review_join(
  (select id from public.store_join_payments where store_id = (select id from public.stores where owner_id = '00000000-0000-0000-0000-000000000001')),
  'confirmed', 'Pagamento verificado'
);

do $$
declare
  v_status text;
begin
  select status into v_status from public.stores where owner_id = '00000000-0000-0000-0000-000000000001';
  if v_status <> 'active' then raise exception 'loja não ativou após pagamento e comunidade: %', v_status; end if;
end $$;

-- Cupão ---------------------------------------------------------------------

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
select public.admin_save_store_coupon(
  null, 'LOJAGRATIS2027', 'Loja gratuita de teste', 2, null, null, true
);

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', false);
select public.create_store_request_v3(
  'Loja Cupão', 'Descrição suficientemente longa para o teste.', 'Angola',
  'loja_semestral', 'telegram', 'https://t.me/comunidade_teste',
  'Comunidade Cupão', 150, true, 'LOJAGRATIS2027'
);

do $$
declare
  v_store public.stores;
  v_payment public.store_join_payments;
  v_coupon public.store_coupons;
begin
  select * into v_store from public.stores where owner_id = '00000000-0000-0000-0000-000000000002';
  select * into v_payment from public.store_join_payments where store_id = v_store.id;
  select * into v_coupon from public.store_coupons where code = 'LOJAGRATIS2027';
  if v_store.status <> 'under_review' then raise exception 'loja com cupão devia estar em análise'; end if;
  if v_payment.status <> 'confirmed' then raise exception 'pagamento de cupão devia estar confirmado'; end if;
  if v_payment.amount_usd <> 0 or v_payment.payment_method <> 'coupon' then raise exception 'pagamento de cupão errado'; end if;
  if v_coupon.used_count <> 1 then raise exception 'cupão não foi contabilizado'; end if;
  if not exists (select 1 from public.store_coupon_redemptions where store_id = v_store.id) then
    raise exception 'resgate do cupão não registado';
  end if;
  if exists (
    select 1 from public.financial_transactions
    where reference_type = 'store_join_payments' and reference_id = v_payment.id
  ) then
    raise exception 'cupão gerou receita de assinatura';
  end if;
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
select public.admin_review_community(
  (select id from public.stores where owner_id = '00000000-0000-0000-0000-000000000002'),
  'approved', 150, 'Comunidade verificada'
);

do $$
declare
  v_status text;
begin
  select status into v_status from public.stores where owner_id = '00000000-0000-0000-0000-000000000002';
  if v_status <> 'active' then raise exception 'loja com cupão não ativou após comunidade'; end if;
end $$;

-- Segundo uso do mesmo cupão por outro utilizador ----------------------------

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000003', false);
select public.create_store_request_v3(
  'Loja Cupão Dois', 'Descrição suficientemente longa para o teste.', 'Angola',
  'loja_semestral', 'whatsapp', 'https://chat.whatsapp.com/ABCDEFGHIJL',
  'Comunidade Cupão Dois', 150, true, 'LOJAGRATIS2027'
);

do $$
declare
  v_used integer;
begin
  select used_count into v_used from public.store_coupons where code = 'LOJAGRATIS2027';
  if v_used <> 2 then raise exception 'cupão devia ter 2 usos, tem %', v_used; end if;
end $$;

-- Terceiro uso: esgotado ------------------------------------------------------

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000005', false);
do $$
declare
  v_failed boolean := false;
begin
  begin
    perform public.create_store_request_v3(
      'Loja Cupão Três', 'Descrição suficientemente longa para o teste.', 'Angola',
      'loja_semestral', 'whatsapp', 'https://chat.whatsapp.com/ABCDEFGHIJM',
      'Comunidade Cupão Três', 150, true, 'LOJAGRATIS2027'
    );
  exception when others then
    v_failed := true;
  end;
  if not v_failed then raise exception 'cupão esgotado foi aceite'; end if;
  if exists (select 1 from public.stores where owner_id = '00000000-0000-0000-0000-000000000005') then
    raise exception 'loja criada com cupão esgotado';
  end if;
end $$;

-- Validação pública e privacidade --------------------------------------------

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', false);
do $$
declare
  v_result jsonb;
begin
  v_result := public.validate_store_coupon('LOJAGRATIS2027');
  if (v_result ->> 'valid')::boolean then raise exception 'utilizador já usado devia ver cupão inválido'; end if;
end $$;

do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_name = 'v_public_stores' and column_name = 'community_url'
  ) then
    raise exception 'v_public_stores expõe community_url';
  end if;
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', false);
do $$
declare
  v_row jsonb;
begin
  v_row := (select to_jsonb(v) from public.v_my_stores v where v.owner_id = '00000000-0000-0000-0000-000000000001');
  if v_row ->> 'community_status' <> 'approved' then raise exception 'v_my_stores sem estado da comunidade'; end if;
end $$;

rollback;
