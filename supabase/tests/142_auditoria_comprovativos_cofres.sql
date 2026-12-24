-- 142: validação de comprovativos e permissões dos resumos financeiros.
\set ON_ERROR_STOP on

begin;

select set_config('request.jwt.claims', '{"aal":"aal2"}', false);

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
values
  ('00000000-0000-0000-0000-000000001421', 'proof-142@example.test', now(),
   '{"full_name":"Proof 142","country":"United States","currency":"USD","terms_accepted":true,"age_confirmed":true}'::jsonb),
  ('00000000-0000-0000-0000-000000001422', 'finance-142@example.test', now(),
   '{"full_name":"Finance 142","country":"United States","currency":"USD","terms_accepted":true,"age_confirmed":true}'::jsonb)
on conflict (id) do nothing;

insert into public.user_roles (user_id, role)
values ('00000000-0000-0000-0000-000000001422', 'finance')
on conflict (user_id, role) do nothing;

update public.profiles
set kyc_status = 'verified',
    terms_accepted_at = coalesce(terms_accepted_at, now()),
    age_confirmed_at = coalesce(age_confirmed_at, now())
where id in (
  '00000000-0000-0000-0000-000000001421',
  '00000000-0000-0000-0000-000000001422'
);

update public.finance_settings
set participation_enabled = true,
    declaration_enabled = true,
    participation_requires_kyc = true
where id = 1;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000001422', false);
select public.admin_save_participation_plan(
  null, 'qa_142', 'QA 142', 'Plano de teste 142.',
  100, 10, 420, 15, 18, 10, 100, 365, '2026-12-15', true, 1
);

insert into storage.objects (bucket_id, name, owner)
values
  ('participation-proofs', '00000000-0000-0000-0000-000000001421/valid.pdf',
   '00000000-0000-0000-0000-000000001421'),
  ('declaration-proofs', '00000000-0000-0000-0000-000000001421/valid.pdf',
   '00000000-0000-0000-0000-000000001421');

-- Compra direta: caminho de outro utilizador é rejeitado. -------------------

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000001421', false);
do $$
begin
  begin
    perform public.purchase_participation_plan(
      (select id from public.participation_plans where code = 'qa_142'),
      'QA-142-BAD', current_date, 'outro-user/proof.pdf', true
    );
    raise exception 'compra direta aceitou comprovativo de outro utilizador';
  exception
    when sqlstate 'P0001' then
      if sqlerrm not like '%não pertence%' then raise; end if;
  end;
end $$;

select public.purchase_participation_plan(
  (select id from public.participation_plans where code = 'qa_142'),
  'QA-142-OK', current_date,
  '00000000-0000-0000-0000-000000001421/valid.pdf', true
);

-- O mesmo comprovativo não pode ser usado numa segunda compra. --------------

insert into public.participation_purchases
  (id, user_id, plan_id, plan_code, plan_name, amount_usd, amount_local,
   local_currency, exchange_rate, status, return_accrued,
   declaration_threshold_pct, declaration_fee_pct, declaration_bonus_pct,
   declaration_near_limit_pct, threshold_amount, ad_limit, daily_start_cap,
   duration_days, terms_version)
values
  ('00000000-0000-0000-0000-0000000014a1',
   '00000000-0000-0000-0000-000000001421',
   (select id from public.participation_plans where code = 'qa_142'),
   'qa_142', 'QA 142', 100, 100, 'USD', 1, 'pending_payment', 0,
   420, 15, 18, 80, 420, 10, 100, 365, '2026-12-15');

do $$
begin
  begin
    insert into public.participation_payments
      (purchase_id, user_id, amount, currency, reference, paid_on, proof_path)
    values
      ('00000000-0000-0000-0000-0000000014a1',
       '00000000-0000-0000-0000-000000001421',
       100, 'USD', 'QA-142-DUP', current_date,
       '00000000-0000-0000-0000-000000001421/valid.pdf');
    raise exception 'comprovativo repetido foi aceite';
  exception
    when sqlstate 'P0001' then
      if sqlerrm not like '%já foi utilizado%' then raise; end if;
  end;
end $$;

-- Declaração: prefixo, existência e repetição. -------------------------------

insert into public.participation_purchases
  (id, user_id, plan_id, plan_code, plan_name, amount_usd, amount_local,
   local_currency, exchange_rate, status, return_accrued,
   declaration_threshold_pct, declaration_fee_pct, declaration_bonus_pct,
   declaration_near_limit_pct, threshold_amount, ad_limit, daily_start_cap,
   duration_days, terms_version)
values
  ('00000000-0000-0000-0000-0000000014a2',
   '00000000-0000-0000-0000-000000001421',
   (select id from public.participation_plans where code = 'qa_142'),
   'qa_142', 'QA 142', 100, 100, 'USD', 1, 'active', 500,
   420, 15, 18, 80, 420, 10, 100, 365, '2026-12-15');

insert into public.declaration_records
  (id, purchase_id, user_id, period_start, period_end, revision,
   transactions_total, fee_pct, fee_amount, currency, status)
values
  ('00000000-0000-0000-0000-0000000014b1',
   '00000000-0000-0000-0000-0000000014a2',
   '00000000-0000-0000-0000-000000001421',
   current_date - 6, current_date, 1, 100, 15, 15, 'USD', 'payment_pending'),
  ('00000000-0000-0000-0000-0000000014b2',
   '00000000-0000-0000-0000-0000000014a2',
   '00000000-0000-0000-0000-000000001421',
   current_date - 20, current_date - 14, 1, 100, 15, 15, 'USD', 'payment_pending');

do $$
begin
  begin
    insert into public.declaration_payments
      (declaration_id, user_id, amount, currency, reference, paid_on, proof_path)
    values
      ('00000000-0000-0000-0000-0000000014b1',
       '00000000-0000-0000-0000-000000001421',
       15, 'USD', 'QA-142-BAD-DECL', current_date, 'outro-user/decl.pdf');
    raise exception 'declaração aceitou comprovativo de outro utilizador';
  exception
    when sqlstate 'P0001' then
      if sqlerrm not like '%não pertence%' then raise; end if;
  end;
end $$;

insert into public.declaration_payments
  (declaration_id, user_id, amount, currency, reference, paid_on, proof_path)
values
  ('00000000-0000-0000-0000-0000000014b1',
   '00000000-0000-0000-0000-000000001421',
   15, 'USD', 'QA-142-DECL', current_date,
   '00000000-0000-0000-0000-000000001421/valid.pdf');

do $$
begin
  begin
    insert into public.declaration_payments
      (declaration_id, user_id, amount, currency, reference, paid_on, proof_path)
    values
      ('00000000-0000-0000-0000-0000000014b2',
       '00000000-0000-0000-0000-000000001421',
       15, 'USD', 'QA-142-DECL-DUP', current_date,
       '00000000-0000-0000-0000-000000001421/valid.pdf');
    raise exception 'comprovativo de declaração repetido foi aceite';
  exception
    when sqlstate 'P0001' then
      if sqlerrm not like '%já foi utilizado%' then raise; end if;
  end;
end $$;

-- Resumos financeiros: participante é negado, financeiro é aceite. ----------

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000001421', false);
do $$
begin
  begin
    perform public.company_vault_summary();
    raise exception 'participante leu company_vault_summary';
  exception
    when sqlstate '42501' then null;
  end;
  begin
    perform public.admin_company_model_settings();
    raise exception 'participante leu admin_company_model_settings';
  exception
    when sqlstate '42501' then null;
  end;
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000001422', false);
do $$
declare
  v_vaults jsonb;
  v_settings jsonb;
begin
  v_vaults := public.company_vault_summary();
  if jsonb_typeof(v_vaults) <> 'array' then
    raise exception 'company_vault_summary não devolveu array';
  end if;
  v_settings := public.admin_company_model_settings();
  if v_settings ->> 'company_model_enabled' is null then
    raise exception 'admin_company_model_settings não devolveu configuração';
  end if;
end $$;

rollback;
