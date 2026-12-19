-- 098: auditoria do comprovativo no pagamento direto a utilizadores.
\set ON_ERROR_STOP on

begin;

select set_config('request.jwt.claims', '{"aal":"aal2"}', false);

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
values
  ('00000000-0000-0000-0000-000000000401', 'pagamento-owner@example.test', now(),
   '{"full_name":"Pagamento Owner","country":"Angola","currency":"AOA","terms_accepted":true,"age_confirmed":true}'::jsonb),
  ('00000000-0000-0000-0000-000000000402', 'pagamento-outro@example.test', now(),
   '{"full_name":"Pagamento Outro","country":"Angola","currency":"AOA","terms_accepted":true,"age_confirmed":true}'::jsonb)
on conflict (id) do nothing;

update public.profiles
set created_at = now() - interval '11 minutes'
where id in (
  '00000000-0000-0000-0000-000000000401',
  '00000000-0000-0000-0000-000000000402'
);

insert into public.stores
  (id, owner_id, name, slug, description, country, status, ad_limit, daily_start_cap, is_house)
values
  ('00000000-0000-0000-0000-0000000004a1', '00000000-0000-0000-0000-000000000401',
   'Loja Pagamentos', 'loja-pagamentos-098',
   'Loja de teste para auditar o comprovativo de pagamento.', 'Angola', 'active', 10, 100000, false);

insert into public.store_financial_obligations
  (id, store_id, kind, amount, currency, status, due_date, description)
values
  ('00000000-0000-0000-0000-0000000004c1', '00000000-0000-0000-0000-0000000004a1',
   'user_payout', 1500, 'AOA', 'pending', current_date + 5, 'Visualização remunerada de teste');

insert into storage.objects (bucket_id, name)
values ('user-payment-proofs', '00000000-0000-0000-0000-0000000004a1/00000000-0000-0000-0000-0000000004c1/proof.pdf');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000401', false);

do $$
declare
  v_blocked boolean := false;
begin
  begin
    perform public.store_mark_user_payment_paid(
      '00000000-0000-0000-0000-0000000004c1', 'REF-SEM-PROVA', null
    );
  exception when others then
    v_blocked := true;
  end;
  if not v_blocked then raise exception 'pagamento sem comprovativo foi aceite'; end if;
end $$;

do $$
declare
  v_blocked boolean := false;
begin
  begin
    perform public.store_mark_user_payment_paid(
      '00000000-0000-0000-0000-0000000004c1', 'REF-PASTA-ERRADA',
      '00000000-0000-0000-0000-000000000402/00000000-0000-0000-0000-0000000004c1/proof.pdf'
    );
  exception when others then
    v_blocked := true;
  end;
  if not v_blocked then raise exception 'comprovativo de outra pasta foi aceite'; end if;
end $$;

do $$
declare
  v_blocked boolean := false;
begin
  begin
    perform public.store_mark_user_payment_paid(
      '00000000-0000-0000-0000-0000000004c1', 'REF-SEM-FICHEIRO',
      '00000000-0000-0000-0000-0000000004a1/00000000-0000-0000-0000-0000000004c1/missing.pdf'
    );
  exception when others then
    v_blocked := true;
  end;
  if not v_blocked then raise exception 'comprovativo inexistente foi aceite'; end if;
end $$;

select public.store_mark_user_payment_paid(
  '00000000-0000-0000-0000-0000000004c1',
  'REF-PAGO-098',
  '00000000-0000-0000-0000-0000000004a1/00000000-0000-0000-0000-0000000004c1/proof.pdf'
);

do $$
declare
  v_obligation public.store_financial_obligations;
begin
  select * into v_obligation
  from public.store_financial_obligations
  where id = '00000000-0000-0000-0000-0000000004c1';

  if v_obligation.status <> 'paid' then raise exception 'obrigação não ficou paga'; end if;
  if v_obligation.payment_reference <> 'REF-PAGO-098' then raise exception 'referência não foi guardada'; end if;
  if v_obligation.payment_proof_path is null then raise exception 'comprovativo não foi guardado'; end if;
end $$;

-- A chamada antiga, sem comprovativo, continua bloqueada.
do $$
declare
  v_blocked boolean := false;
begin
  begin
    perform public.store_mark_user_payment_paid(
      '00000000-0000-0000-0000-0000000004c1', 'REF-ANTIGA'
    );
  exception when others then
    v_blocked := true;
  end;
  if not v_blocked then raise exception 'assinatura antiga foi aceite'; end if;
end $$;

-- Um segundo registo da mesma obrigação é idempotente.
select public.store_mark_user_payment_paid(
  '00000000-0000-0000-0000-0000000004c1',
  'REF-REPETIDA',
  '00000000-0000-0000-0000-0000000004a1/00000000-0000-0000-0000-0000000004c1/proof.pdf'
);

do $$
declare
  v_obligation public.store_financial_obligations;
begin
  select * into v_obligation
  from public.store_financial_obligations
  where id = '00000000-0000-0000-0000-0000000004c1';
  if v_obligation.payment_reference <> 'REF-PAGO-098' then
    raise exception 'segundo registo alterou a referência original';
  end if;
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000402', false);
do $$
declare
  v_blocked boolean := false;
begin
  begin
    perform public.store_mark_user_payment_paid(
      '00000000-0000-0000-0000-0000000004c1', 'REF-INVASOR',
      '00000000-0000-0000-0000-0000000004a1/00000000-0000-0000-0000-0000000004c1/proof.pdf'
    );
  exception when others then
    v_blocked := true;
  end;
  if not v_blocked then raise exception 'não membro marcou pagamento como pago'; end if;
end $$;

rollback;
