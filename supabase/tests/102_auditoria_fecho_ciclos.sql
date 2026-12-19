-- 102: auditoria do fecho e reconciliação dos ciclos de pagamento.
\set ON_ERROR_STOP on

begin;

select set_config('request.jwt.claims', '{"aal":"aal2"}', false);

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
values
  ('00000000-0000-0000-0000-000000000801', 'cycle-owner@example.test', now(),
   '{"full_name":"Cycle Owner","country":"Angola","currency":"AOA","terms_accepted":true,"age_confirmed":true}'::jsonb),
  ('00000000-0000-0000-0000-000000000802', 'cycle-finance@example.test', now(),
   '{"full_name":"Cycle Finance","country":"Angola","currency":"AOA","terms_accepted":true,"age_confirmed":true}'::jsonb)
on conflict (id) do nothing;

insert into public.user_roles (user_id, role)
values ('00000000-0000-0000-0000-000000000802', 'finance')
on conflict (user_id, role) do nothing;

update public.profiles
set created_at = now() - interval '11 minutes'
where id in (
  '00000000-0000-0000-0000-000000000801',
  '00000000-0000-0000-0000-000000000802'
);

insert into public.stores
  (id, owner_id, name, slug, description, country, status, ad_limit, daily_start_cap, is_house)
values
  ('00000000-0000-0000-0000-0000000008a1', '00000000-0000-0000-0000-000000000801',
   'Loja Ciclos', 'loja-ciclos-102',
   'Loja para auditar o fecho dos ciclos.', 'Angola', 'active', 10, 100000, false);

insert into public.store_financial_obligations
  (id, store_id, kind, amount, currency, status, due_date, description, beneficiary_id, paid_at, payment_reference)
values
  ('00000000-0000-0000-0000-0000000008b1', '00000000-0000-0000-0000-0000000008a1',
   'user_payout', 100, 'AOA', 'paid', current_date - 1, 'Pagamento pago.', null, now(), 'CYC-102-1'),
  ('00000000-0000-0000-0000-0000000008b2', '00000000-0000-0000-0000-0000000008a1',
   'user_payout', 100, 'AOA', 'paid', current_date - 2, 'Pagamento com falta.', null, now(), 'CYC-102-2'),
  ('00000000-0000-0000-0000-0000000008b3', '00000000-0000-0000-0000-0000000008a1',
   'user_payout', 100, 'AOA', 'paid', current_date - 12, 'Pagamento submetido.', null, now(), 'CYC-102-3');

insert into public.store_payment_reports
  (id, store_id, country, period_start, period_end, currency, total_due, total_paid,
   items_count, status, submitted_by, submitted_at)
values
  ('00000000-0000-0000-0000-0000000008c1',
   '00000000-0000-0000-0000-0000000008a1', 'Angola',
   current_date - 4, current_date, 'AOA', 100, 100, 1, 'approved',
   '00000000-0000-0000-0000-000000000801', now()),
  ('00000000-0000-0000-0000-0000000008c2',
   '00000000-0000-0000-0000-0000000008a1', 'Angola',
   current_date - 9, current_date - 5, 'AOA', 100, 90, 1, 'approved',
   '00000000-0000-0000-0000-000000000801', now() - interval '1 day'),
  ('00000000-0000-0000-0000-0000000008c3',
   '00000000-0000-0000-0000-0000000008a1', 'Angola',
   current_date - 14, current_date - 10, 'AOA', 100, 100, 1, 'submitted',
   '00000000-0000-0000-0000-000000000801', now() - interval '2 days');

insert into public.store_payment_report_items
  (report_id, obligation_id, amount_due, amount_paid, currency, obligation_status,
   paid_at, payment_reference, report_status)
values
  ('00000000-0000-0000-0000-0000000008c1', '00000000-0000-0000-0000-0000000008b1',
   100, 100, 'AOA', 'paid', now(), 'CYC-102-1', 'approved'),
  ('00000000-0000-0000-0000-0000000008c2', '00000000-0000-0000-0000-0000000008b2',
   100, 90, 'AOA', 'paid', now(), 'CYC-102-2', 'approved'),
  ('00000000-0000-0000-0000-0000000008c3', '00000000-0000-0000-0000-0000000008b3',
   100, 100, 'AOA', 'paid', now(), 'CYC-102-1', 'submitted');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000802', false);
do $$
declare
  v_closure jsonb;
  v_overview jsonb;
  v_reports jsonb;
begin
  v_closure := public.admin_reconcile_store_payment_report(
    '00000000-0000-0000-0000-0000000008c1', 'Ciclo conferido e fechado.');
  if (v_closure ->> 'report_id') <> '00000000-0000-0000-0000-0000000008c1' then
    raise exception 'fecho não devolveu o relatório: %', v_closure;
  end if;
  if (v_closure ->> 'total_paid')::numeric <> 100 then
    raise exception 'total pago divergente: %', v_closure;
  end if;

  v_overview := public.admin_payment_cycle_overview();
  if coalesce((v_overview ->> 'closed_cycles')::integer, 0) < 1 then
    raise exception 'ciclo fechado não aparece no resumo: %', v_overview;
  end if;
  if coalesce((v_overview ->> 'pending_user_payouts')::integer, 0) < 0 then
    raise exception 'resumo inválido: %', v_overview;
  end if;

  v_reports := public.admin_store_payment_reports();
  if not exists (
    select 1 from jsonb_array_elements(v_reports) row
    where row ->> 'id' = '00000000-0000-0000-0000-0000000008c1'
      and row ->> 'reconciled_at' is not null
  ) then
    raise exception 'relatório fechado não mostra reconciled_at: %', v_reports;
  end if;
end $$;

do $$
declare
  v_blocked boolean := false;
begin
  begin
    perform public.admin_reconcile_store_payment_report(
      '00000000-0000-0000-0000-0000000008c1', 'Tentar fechar outra vez.');
  exception when others then
    v_blocked := true;
  end;
  if not v_blocked then raise exception 'fecho duplicado foi aceite'; end if;
end $$;

do $$
declare
  v_blocked boolean := false;
begin
  begin
    perform public.admin_reconcile_store_payment_report(
      '00000000-0000-0000-0000-0000000008c2', 'Tentar fechar com falta.');
  exception when others then
    v_blocked := true;
  end;
  if not v_blocked then raise exception 'fecho com valor em falta foi aceite'; end if;
end $$;

do $$
declare
  v_blocked boolean := false;
begin
  begin
    perform public.admin_reconcile_store_payment_report(
      '00000000-0000-0000-0000-0000000008c3', 'Tentar fechar relatório não aprovado.');
  exception when others then
    v_blocked := true;
  end;
  if not v_blocked then raise exception 'fecho de relatório submetido foi aceite'; end if;
end $$;

do $$
begin
  assert not has_function_privilege('anon', 'public.admin_reconcile_store_payment_report(uuid, text)', 'EXECUTE'),
    'anon fecha ciclos';
  assert not has_function_privilege('anon', 'public.admin_payment_cycle_overview()', 'EXECUTE'),
    'anon vê o resumo de ciclos';
end $$;

rollback;
