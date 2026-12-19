-- 100: auditoria do relatório de pagamentos da loja (ciclo de 5 dias).
\set ON_ERROR_STOP on

begin;

select set_config('request.jwt.claims', '{"aal":"aal2"}', false);

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
values
  ('00000000-0000-0000-0000-000000000601', 'rep-loja@example.test', now(),
   '{"full_name":"Rep Loja","country":"Cabo Verde","currency":"CVE","terms_accepted":true,"age_confirmed":true}'::jsonb),
  ('00000000-0000-0000-0000-000000000602', 'rep-user@example.test', now(),
   '{"full_name":"Rep User","country":"Cabo Verde","currency":"CVE","terms_accepted":true,"age_confirmed":true}'::jsonb),
  ('00000000-0000-0000-0000-000000000603', 'rep-admin@example.test', now(),
   '{"full_name":"Rep Admin","country":"Cabo Verde","currency":"CVE","terms_accepted":true,"age_confirmed":true}'::jsonb),
  ('00000000-0000-0000-0000-000000000604', 'rep-outro@example.test', now(),
   '{"full_name":"Rep Outro","country":"Cabo Verde","currency":"CVE","terms_accepted":true,"age_confirmed":true}'::jsonb)
on conflict (id) do nothing;

update public.profiles
set created_at = now() - interval '11 minutes'
where id in (
  '00000000-0000-0000-0000-000000000601',
  '00000000-0000-0000-0000-000000000602',
  '00000000-0000-0000-0000-000000000603',
  '00000000-0000-0000-0000-000000000604'
);

insert into public.user_roles (user_id, role)
values ('00000000-0000-0000-0000-000000000603', 'finance');

insert into public.stores
  (id, owner_id, name, slug, description, country, status, ad_limit, daily_start_cap, is_house)
values
  ('00000000-0000-0000-0000-0000000006a1', '00000000-0000-0000-0000-000000000601',
   'Loja Relatório', 'loja-relatorio-100',
   'Loja para auditar o relatório de pagamentos.', 'Cabo Verde', 'active', 10, 100000, false);

insert into public.store_financial_obligations
  (id, store_id, kind, amount, currency, status, due_date, description, beneficiary_id, paid_at, payment_reference, created_at)
values
  ('00000000-0000-0000-0000-0000000006b1', '00000000-0000-0000-0000-0000000006a1',
   'user_payout', 150, 'CVE', 'paid', current_date - 2,
   'Visualização paga', '00000000-0000-0000-0000-000000000602', now() - interval '1 day', 'MP-100-1', now() - interval '2 days'),
  ('00000000-0000-0000-0000-0000000006b2', '00000000-0000-0000-0000-0000000006a1',
   'user_payout', 100, 'CVE', 'pending', current_date - 1,
   'Visualização por pagar', '00000000-0000-0000-0000-000000000602', null, null, now() - interval '1 day'),
  ('00000000-0000-0000-0000-0000000006b3', '00000000-0000-0000-0000-0000000006a1',
   'user_payout', 50, 'CVE', 'paid', current_date - 10,
   'Fora do período', '00000000-0000-0000-0000-000000000602', now() - interval '9 days', 'MP-100-OLD', now() - interval '10 days');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000604', false);
do $$
declare
  v_blocked boolean := false;
begin
  begin
    perform public.preview_store_payment_report(
      '00000000-0000-0000-0000-0000000006a1', current_date - 4, current_date);
  exception when others then
    v_blocked := true;
  end;
  if not v_blocked then raise exception 'não membro viu a pré-visualização'; end if;
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000601', false);
do $$
declare
  v_preview jsonb;
begin
  v_preview := public.preview_store_payment_report(
    '00000000-0000-0000-0000-0000000006a1', current_date - 4, current_date);
  if (v_preview ->> 'currency') <> 'CVE' then raise exception 'moeda errada'; end if;
  if (v_preview ->> 'items_count')::integer <> 2 then raise exception 'itens do período errados'; end if;
  if (v_preview ->> 'total_due')::numeric <> 250 then raise exception 'total devido errado'; end if;
  if (v_preview ->> 'total_paid')::numeric <> 150 then raise exception 'total pago errado'; end if;
  if (v_preview ->> 'shortfall')::numeric <> 100 then raise exception 'falta errada'; end if;
  if not (v_preview ->> 'can_submit')::boolean then raise exception 'devia poder submeter'; end if;
end $$;

do $$
declare
  v_report jsonb;
  v_id uuid;
begin
  v_report := public.submit_store_payment_report(
    '00000000-0000-0000-0000-0000000006a1', current_date - 4, current_date,
    'Relatório de teste do ciclo de 5 dias.');
  v_id := (v_report ->> 'id')::uuid;
  perform set_config('test.payment_report_id', v_id::text, false);
  if (v_report ->> 'status') <> 'submitted' then raise exception 'estado inicial errado'; end if;
  if (v_report ->> 'items_count')::integer <> 2 then raise exception 'itens guardados errados'; end if;
  if jsonb_array_length(v_report -> 'items') <> 2 then raise exception 'itens não devolvidos'; end if;
end $$;

-- O mesmo período não pode ser submetido duas vezes.
do $$
declare
  v_blocked boolean := false;
begin
  begin
    perform public.submit_store_payment_report(
      '00000000-0000-0000-0000-0000000006a1', current_date - 4, current_date, 'Duplicado.');
  exception when others then
    v_blocked := true;
  end;
  if not v_blocked then raise exception 'relatório duplicado foi aceite'; end if;
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000603', false);
do $$
declare
  v_reports jsonb;
  v_report jsonb;
begin
  v_reports := public.admin_store_payment_reports();
  if jsonb_array_length(v_reports) <> 1 then raise exception 'admin não viu o relatório'; end if;

  v_report := public.admin_review_store_payment_report(
    current_setting('test.payment_report_id')::uuid, 'approved', 'Relatório conferido.');
  if (v_report ->> 'status') <> 'approved' then raise exception 'relatório não foi aprovado'; end if;

  begin
    perform public.admin_review_store_payment_report(
      current_setting('test.payment_report_id')::uuid, 'rejected', 'Segunda revisão.');
    raise exception 'relatório foi revisto duas vezes';
  exception
    when others then
      if sqlerrm = 'relatório foi revisto duas vezes' then raise; end if;
  end;
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000601', false);
do $$
declare
  v_reports jsonb;
begin
  v_reports := public.store_payment_reports('00000000-0000-0000-0000-0000000006a1');
  if jsonb_array_length(v_reports) <> 1 then raise exception 'loja não viu o histórico'; end if;
  if (v_reports -> 0 ->> 'status') <> 'approved' then raise exception 'histórico não atualizado'; end if;
end $$;

do $$
begin
  assert not has_function_privilege('anon', 'public.preview_store_payment_report(uuid, date, date)', 'EXECUTE'),
    'anon vê pré-visualização';
  assert not has_function_privilege('anon', 'public.submit_store_payment_report(uuid, date, date, text)', 'EXECUTE'),
    'anon submete relatório';
  assert not has_function_privilege('anon', 'public.admin_review_store_payment_report(uuid, text, text)', 'EXECUTE'),
    'anon revê relatório';
end $$;

rollback;
