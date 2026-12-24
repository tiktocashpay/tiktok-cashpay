-- 127: a data de pagamento da declaração é validada no dia local de Luanda.
\set ON_ERROR_STOP on

begin;

select set_config('request.jwt.claims', '{"aal":"aal2"}', false);

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
values
  ('00000000-0000-0000-0000-000000012701', 'qa-fuso-127@example.test', now(),
   '{"full_name":"QA Fuso 127","country":"Angola","currency":"AOA","terms_accepted":true,"age_confirmed":true}'::jsonb),
  ('00000000-0000-0000-0000-000000012702', 'qa-fuso-finance-127@example.test', now(),
   '{"full_name":"QA Fuso Finance 127","country":"Angola","currency":"AOA","terms_accepted":true,"age_confirmed":true}'::jsonb)
on conflict (id) do nothing;

insert into public.user_roles (user_id, role)
values ('00000000-0000-0000-0000-000000012702', 'finance')
on conflict do nothing;

update public.profiles
set kyc_status = 'verified',
    terms_accepted_at = coalesce(terms_accepted_at, now()),
    age_confirmed_at = coalesce(age_confirmed_at, now())
where id in ('00000000-0000-0000-0000-000000012701', '00000000-0000-0000-0000-000000012702');

update public.finance_settings
set participation_enabled = true,
    declaration_enabled = true,
    participation_requires_kyc = true,
    declaration_threshold_pct = 420,
    declaration_fee_pct = 15,
    declaration_period_days = 7
where id = 1;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000012702', false);
select public.admin_save_participation_plan(
  null, 'qa_127_plan', 'QA 127', 'Plano de teste do fuso.',
  100, 10, 420, 15, 18, 10, 100, 365, '2026-12-15', true, 1
);

insert into storage.objects (bucket_id, name, owner)
values
  ('participation-proofs', '00000000-0000-0000-0000-000000012701/proof.pdf',
   '00000000-0000-0000-0000-000000012701'),
  ('declaration-proofs', '00000000-0000-0000-0000-000000012701/proof.pdf',
   '00000000-0000-0000-0000-000000012701'),
  ('declaration-proofs', '00000000-0000-0000-0000-000000012701/future.pdf',
   '00000000-0000-0000-0000-000000012701');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000012701', false);
select public.purchase_participation_plan(
  (select id from public.participation_plans where code = 'qa_127_plan'),
  'QA-127-REF', current_date,
  '00000000-0000-0000-0000-000000012701/proof.pdf', true
);

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000012702', false);
select public.admin_review_participation_payment(
  (select id from public.participation_payments where user_id = '00000000-0000-0000-0000-000000012701'),
  'confirmed', 'Pagamento de teste'
);

select public.admin_credit_participation_return(
  (select id from public.participation_purchases where user_id = '00000000-0000-0000-0000-000000012701'),
  386400, 'Retorno de teste', 'qa-127-return'
);

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000012701', false);

do $$
declare
  v_purchase uuid;
  v_start date := (now() at time zone 'Africa/Luanda')::date - 6;
  v_end date := (now() at time zone 'Africa/Luanda')::date;
begin
  select id into v_purchase
  from public.participation_purchases
  where user_id = '00000000-0000-0000-0000-000000012701';

  begin
    perform public.submit_participation_declaration(
      v_purchase, v_start, v_end, 'QA-127-FUTURO', v_end + 1,
      '00000000-0000-0000-0000-000000012701/future.pdf'
    );
    raise exception 'a data de pagamento futura foi aceite';
  exception
    when sqlstate 'P0001' then
      if sqlerrm not like '%data de pagamento válida%' then raise; end if;
  end;

  perform public.submit_participation_declaration(
    v_purchase, v_start, v_end, 'QA-127-HOJE', v_end,
    '00000000-0000-0000-0000-000000012701/proof.pdf'
  );

  if not exists (
    select 1 from public.declaration_payments
    where user_id = '00000000-0000-0000-0000-000000012701'
      and reference = 'QA-127-HOJE'
      and paid_on = v_end
  ) then
    raise exception 'a data local de hoje não foi guardada';
  end if;
end $$;

rollback;
