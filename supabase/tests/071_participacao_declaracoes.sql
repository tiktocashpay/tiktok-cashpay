-- 071: compra de participação, retorno acumulado, declaração, selo e bónus.
\set ON_ERROR_STOP on

begin;

select set_config('request.jwt.claims', '{"aal":"aal2"}', false);

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
values
  ('00000000-0000-0000-0000-000000000011', 'participant@example.test', now(),
   '{"full_name":"Participant","country":"United States","currency":"USD","terms_accepted":true,"age_confirmed":true}'::jsonb),
  ('00000000-0000-0000-0000-000000000012', 'finance2@example.test', now(),
   '{"full_name":"Finance Two","country":"United States","currency":"USD","terms_accepted":true,"age_confirmed":true}'::jsonb)
on conflict (id) do nothing;

insert into public.user_roles (user_id, role)
values ('00000000-0000-0000-0000-000000000012', 'finance')
on conflict (user_id, role) do nothing;

update public.profiles
set kyc_status = 'verified',
    terms_accepted_at = coalesce(terms_accepted_at, now()),
    age_confirmed_at = coalesce(age_confirmed_at, now())
where id in (
  '00000000-0000-0000-0000-000000000011',
  '00000000-0000-0000-0000-000000000012'
);

update public.finance_settings
set participation_enabled = true,
    declaration_enabled = true,
    participation_requires_kyc = true,
    declaration_threshold_pct = 420,
    declaration_fee_pct = 15,
    declaration_bonus_pct = 18,
    declaration_near_limit_pct = 80,
    declaration_period_days = 7
where id = 1;

-- Catálogo ------------------------------------------------------------------

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000012', false);
select public.admin_save_participation_plan(
  null, 'plano_teste', 'Plano Teste', 'Plano de participação para teste.',
  100, 10, 420, 15, 18, 10, 100, 365, '2026-12-15', true, 1
);

do $$
declare
  v_plan public.participation_plans;
begin
  select * into v_plan from public.participation_plans where code = 'plano_teste';
  if v_plan.id is null then raise exception 'plano não criado'; end if;
  if v_plan.price_usd <> 100 or v_plan.declaration_threshold_pct <> 420 then
    raise exception 'valores do plano errados';
  end if;
end $$;

-- Compra --------------------------------------------------------------------

insert into storage.objects (bucket_id, name, owner)
values
  ('participation-proofs', '00000000-0000-0000-0000-000000000011/proof.pdf',
   '00000000-0000-0000-0000-000000000011'),
  ('declaration-proofs', '00000000-0000-0000-0000-000000000011/proof.pdf',
   '00000000-0000-0000-0000-000000000011'),
  ('declaration-proofs', '00000000-0000-0000-0000-000000000011/proof2.pdf',
   '00000000-0000-0000-0000-000000000011');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000011', false);
select public.purchase_participation_plan(
  (select id from public.participation_plans where code = 'plano_teste'),
  'PART-REF-001', current_date, '00000000-0000-0000-0000-000000000011/proof.pdf', true
);

do $$
declare
  v_purchase public.participation_purchases;
  v_payment public.participation_payments;
begin
  select * into v_purchase from public.participation_purchases where user_id = '00000000-0000-0000-0000-000000000011';
  select * into v_payment from public.participation_payments where purchase_id = v_purchase.id;
  if v_purchase.status <> 'pending_payment' then raise exception 'compra devia estar pendente'; end if;
  if v_purchase.amount_local <> 100 then raise exception 'valor local errado: %', v_purchase.amount_local; end if;
  if v_purchase.threshold_amount <> 420 then raise exception 'limiar errado: %', v_purchase.threshold_amount; end if;
  if v_payment.status <> 'submitted' then raise exception 'pagamento devia estar submetido'; end if;
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000012', false);
select public.admin_review_participation_payment(
  (select id from public.participation_payments where user_id = '00000000-0000-0000-0000-000000000011'),
  'confirmed', 'Pagamento confirmado'
);

do $$
declare
  v_status text;
begin
  select status into v_status from public.participation_purchases
  where user_id = '00000000-0000-0000-0000-000000000011';
  if v_status <> 'active' then raise exception 'compra não ativou: %', v_status; end if;
end $$;

-- Retornos e limiar ---------------------------------------------------------

select public.admin_credit_participation_return(
  (select id from public.participation_purchases where user_id = '00000000-0000-0000-0000-000000000011'),
  100, 'Retorno um', 'test-return-1'
);
select public.admin_credit_participation_return(
  (select id from public.participation_purchases where user_id = '00000000-0000-0000-0000-000000000011'),
  320, 'Retorno dois', 'test-return-2'
);

do $$
declare
  v_purchase public.participation_purchases;
  v_status text;
  v_earnings numeric;
begin
  select * into v_purchase from public.participation_purchases
  where user_id = '00000000-0000-0000-0000-000000000011';
  v_status := public._participation_declaration_status(v_purchase.id);
  select coalesce(sum(amount), 0) into v_earnings
  from public.user_earnings
  where user_id = '00000000-0000-0000-0000-000000000011'
    and source_type = 'participation_return';
  if v_purchase.return_accrued <> 420 then raise exception 'retorno acumulado errado: %', v_purchase.return_accrued; end if;
  if v_status <> 'required' then raise exception 'estado devia ser required: %', v_status; end if;
  if v_earnings <> 420 then raise exception 'ganhos na carteira errados: %', v_earnings; end if;
end $$;

-- Declaração ----------------------------------------------------------------

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000011', false);
select public.submit_participation_declaration(
  (select id from public.participation_purchases where user_id = '00000000-0000-0000-0000-000000000011'),
  (now() at time zone 'Africa/Luanda')::date - 6,
  (now() at time zone 'Africa/Luanda')::date,
  'DECL-REF-001',
  (now() at time zone 'Africa/Luanda')::date,
  '00000000-0000-0000-0000-000000000011/proof.pdf'
);

do $$
declare
  v_declaration public.declaration_records;
  v_payment public.declaration_payments;
begin
  select * into v_declaration from public.declaration_records
  where user_id = '00000000-0000-0000-0000-000000000011';
  select * into v_payment from public.declaration_payments
  where declaration_id = v_declaration.id;
  if v_declaration.transactions_total <> 420 then raise exception 'total semanal errado: %', v_declaration.transactions_total; end if;
  if v_declaration.fee_amount <> 63 then raise exception 'taxa errada: %', v_declaration.fee_amount; end if;
  if v_declaration.status <> 'payment_pending' then raise exception 'declaração devia estar pendente'; end if;
  if v_payment.amount <> 63 then raise exception 'pagamento da declaração errado'; end if;
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000012', false);
select public.admin_review_declaration_payment(
  (select id from public.declaration_records where user_id = '00000000-0000-0000-0000-000000000011'),
  'confirmed', 'Pagamento da declaração confirmado'
);

do $$
declare
  v_declaration public.declaration_records;
  v_seal public.declaration_seals;
  v_benefit public.declaration_benefits;
  v_fee_tx integer;
begin
  select * into v_declaration from public.declaration_records
  where user_id = '00000000-0000-0000-0000-000000000011';
  select * into v_seal from public.declaration_seals where declaration_id = v_declaration.id;
  select * into v_benefit from public.declaration_benefits where declaration_id = v_declaration.id;
  select count(*) into v_fee_tx from public.financial_transactions
  where reference_type = 'declaration_payments' and reference_id = v_declaration.payment_id;
  if v_declaration.status <> 'completed' then raise exception 'declaração não concluiu'; end if;
  if v_seal.id is null or v_seal.code not like 'SELO-%' then raise exception 'selo não emitido'; end if;
  if v_benefit.ad_limit_bonus <> 1 then raise exception 'bónus de anúncios errado: %', v_benefit.ad_limit_bonus; end if;
  if v_benefit.daily_start_cap_bonus <> 18 then raise exception 'bónus diário errado: %', v_benefit.daily_start_cap_bonus; end if;
  if v_fee_tx <> 1 then raise exception 'lançamento da taxa não registado'; end if;
end $$;

-- Resumo e termos -----------------------------------------------------------

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000011', false);
do $$
declare
  v_summary jsonb;
  v_terms jsonb;
begin
  v_summary := public.my_participation_summary();
  v_terms := public.public_platform_terms();
  if (v_summary ->> 'weekly_total')::numeric <> 420 then raise exception 'resumo semanal errado'; end if;
  if (v_summary ->> 'estimated_fee')::numeric <> 63 then raise exception 'taxa estimada errada'; end if;
  if (v_summary #>> '{purchases,0,declaration_status}') <> 'completed' then raise exception 'estado no resumo errado'; end if;
  if (v_terms ->> 'declaration_threshold_pct')::numeric <> 420 then raise exception 'termos sem limiar'; end if;
end $$;

-- Declaração duplicada ------------------------------------------------------

do $$
declare
  v_failed boolean := false;
begin
  begin
    perform public.submit_participation_declaration(
      (select id from public.participation_purchases where user_id = '00000000-0000-0000-0000-000000000011'),
      (now() at time zone 'Africa/Luanda')::date - 6,
      (now() at time zone 'Africa/Luanda')::date,
      'DECL-REF-002',
      (now() at time zone 'Africa/Luanda')::date,
      '00000000-0000-0000-0000-000000000011/proof2.pdf'
    );
  exception when others then
    v_failed := true;
  end;
  if not v_failed then raise exception 'declaração duplicada foi aceite'; end if;
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000012', false);
do $$
declare
  v_overview jsonb;
begin
  v_overview := public.admin_participation_overview();
  if jsonb_array_length(v_overview) <> 1 then raise exception 'visão administrativa errada'; end if;
  if (v_overview #>> '{0,declaration_status}') <> 'completed' then raise exception 'estado administrativo errado'; end if;
end $$;

rollback;
