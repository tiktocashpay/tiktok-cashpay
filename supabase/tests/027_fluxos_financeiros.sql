-- TikTok CashPay — teste dos fluxos financeiros automáticos da migração 027.
-- Executado depois das migrações, num Postgres local com os stubs Supabase.

\set ON_ERROR_STOP on

-- Este teste cobre o fluxo antigo (plataforma -> carteira). O modelo novo
-- empresa -> cofres é coberto pelo teste 113.
update public.finance_settings set company_model_enabled = false where id = 1;

insert into auth.users (id, email, raw_user_meta_data) values
  ('a0270270-0000-0000-0000-000000000001', 'viewer027@test.ao', '{"full_name":"Viewer 027","country":"Angola"}'),
  ('a0270270-0000-0000-0000-000000000002', 'owner027@test.ao', '{"full_name":"Owner 027","country":"Angola"}'),
  ('a0270270-0000-0000-0000-000000000003', 'admin027@test.ao', '{"full_name":"Admin 027","country":"Angola"}'),
  ('a0270270-0000-0000-0000-000000000004', 'suspect027@test.ao', '{"full_name":"Suspect 027","country":"Angola"}')
on conflict (id) do nothing;

update public.profiles
set created_at = now() - interval '20 minutes'
where id in (
  'a0270270-0000-0000-0000-000000000001',
  'a0270270-0000-0000-0000-000000000002',
  'a0270270-0000-0000-0000-000000000003',
  'a0270270-0000-0000-0000-000000000004'
);

update public.profiles set viewer_ref = 'viewer-test-027', currency = 'AOA'
where id = 'a0270270-0000-0000-0000-000000000001';
update public.profiles set currency = 'AOA'
where id in ('a0270270-0000-0000-0000-000000000002', 'a0270270-0000-0000-0000-000000000003', 'a0270270-0000-0000-0000-000000000004');

insert into public.user_roles (user_id, role)
values ('a0270270-0000-0000-0000-000000000003', 'admin')
on conflict do nothing;

insert into public.stores (id, owner_id, name, slug, description, country, status, ad_limit, plan_code, daily_start_cap)
values ('a0270270-1000-0000-0000-000000000001', 'a0270270-0000-0000-0000-000000000002',
        'Loja 027', 'loja-027', 'Loja de teste 027', 'Angola', 'active', 3, 'loja_semestral', 50)
on conflict (id) do nothing;

insert into public.store_payout_accounts (store_id, bank_name, account_holder, country, currency, account_number, status)
values ('a0270270-1000-0000-0000-000000000001', 'Banco Teste', 'Owner 027', 'Angola', 'AOA', 'AO00 027', 'verified')
on conflict (store_id) do nothing;

insert into public.ads (id, store_id, title, description, video_url, category, price, currency, status, approved_at)
values ('a0270270-2000-0000-0000-000000000001', 'a0270270-1000-0000-0000-000000000001',
        'Anúncio 027', 'Descrição do anúncio de teste 027', 'https://example.com/video.mp4', 'Teste', 100, 'AOA', 'approved', now())
on conflict (id) do nothing;
update public.ads set status = 'active' where id = 'a0270270-2000-0000-0000-000000000001';

-- 090: o feed só serve inventário pago; este teste cria a compra confirmada.
insert into public.package_purchases
  (buyer_id, store_id, package_id, ad_id, buyer_name, store_name, store_slug,
   package_name, package_code, amount, currency, status,
   views_total, views_remaining, duration_days, starts_at, expires_at)
select
  'a0270270-0000-0000-0000-000000000002',
  'a0270270-1000-0000-0000-000000000001',
  p.id,
  'a0270270-2000-0000-0000-000000000001',
  'Owner 027', 'Loja 027', 'loja-027',
  p.name, p.code, 1000, 'AOA', 'confirmed',
  100, 100, 7, now() - interval '1 hour', now() + interval '7 days'
from public.ad_packages p
where p.code = 'basic';

-- A loja financia o cofre de clientes que paga a visualização.
select public._post_store_vault_entry(
  'a0270270-1000-0000-0000-000000000001', 'clients', 'credit', 1000, 'AOA',
  'test_seed', null, 'Fundo de clientes do teste 027', null
);

-- A recompensa é atribuída ao UID autenticado; o teste representa o viewer.
select set_config('request.jwt.claim.sub', 'a0270270-0000-0000-0000-000000000001', false);

do $$
declare
  v_next jsonb;
  v_token uuid;
  v_earning public.user_earnings;
  v_store_balance numeric;
  v_ledger numeric;
begin
  v_next := public.next_ad('viewer-test-027');
  assert v_next ? 'distribution_token', 'token devolvido';
  v_token := (v_next ->> 'distribution_token')::uuid;
  assert (v_next -> 'ad' ->> 'id') = 'a0270270-2000-0000-0000-000000000001', 'anúncio correto';

  update public.profiles
  set kyc_status = 'verified', terms_accepted_at = now(), age_confirmed_at = now()
  where id = 'a0270270-0000-0000-0000-000000000001';
  update public.ad_distributions
  set created_at = now() - interval '16 seconds'
  where session_token = v_token;

  perform public.record_ad_event(
    (v_next -> 'ad' ->> 'id')::uuid, 'complete', 15, 'viewer-test-027', v_token);

  select * into v_earning from public.user_earnings
  where source_type = 'distribution' and source_id = (
    select id from public.ad_distributions
    where session_token = v_token and event = 'complete'
  );
  assert v_earning.id is not null, 'recompensa criada';
  assert v_earning.amount = 87.40, 'recompensa convertida para AOA';
  assert v_earning.user_id = 'a0270270-0000-0000-0000-000000000001', 'recompensa do utilizador';

  v_store_balance := public._store_vault_balance(
    'a0270270-1000-0000-0000-000000000001', 'clients', 'AOA');
  assert v_store_balance = 912.60, 'cofre de clientes devia pagar 87.40, ficou ' || v_store_balance;

  select coalesce(sum(case when direction = 'debit' then amount else -amount end), 0)
  into v_ledger from public.financial_ledger_entries;
  assert v_ledger = 0, 'razão equilibrado';

  begin
    perform public.record_ad_event(
      (v_next -> 'ad' ->> 'id')::uuid, 'complete', 15, 'viewer-test-027', v_token);
    raise exception 'duplicação devia falhar';
  exception when others then
    if sqlerrm not like '%já concluída%' then raise; end if;
  end;
end
$$;

insert into public.user_earnings (user_id, amount, currency, status, source_type, description)
values ('a0270270-0000-0000-0000-000000000004', 50, 'AOA', 'approved', 'manual', 'Ganho sem visualização');

insert into public.user_withdrawals
  (user_id, amount, currency, amount_usd, status, payout_method, payout_details, due_at)
values ('a0270270-0000-0000-0000-000000000004', 50, 'AOA', 0.05, 'requested',
        'Transferência', 'AO00 027', now() + interval '2 days');

insert into public.store_financial_obligations
  (store_id, kind, amount, currency, status, due_date, description)
values
  ('a0270270-1000-0000-0000-000000000001', 'adjustment', 1, 'AOA', 'pending',
   current_date + 7, 'Obrigação manual do teste 027');

select set_config('request.jwt.claim.sub', 'a0270270-0000-0000-0000-000000000003', false);

do $$
declare
  v_report jsonb;
  v_notice jsonb;
  v_deleted boolean := false;
  v_confirmed timestamptz;
begin
  v_report := public.admin_suspicion_report();
  assert jsonb_array_length(v_report) >= 1, 'relatório de suspeitas';
  assert exists (
    select 1 from jsonb_array_elements(v_report) x
    where x ->> 'user_id' = 'a0270270-0000-0000-0000-000000000004'
      and (x -> 'suspicion' -> 'suspicious')::boolean
  ), 'utilizador sem visualizações sinalizado';

  v_notice := public.admin_store_debt_notice('a0270270-1000-0000-0000-000000000001');
  assert (v_notice ->> 'store_id') = 'a0270270-1000-0000-0000-000000000001', 'aviso da loja';
  assert v_notice ? 'whatsapp_url', 'link de WhatsApp preparado';
  assert (v_notice ->> 'message') like '%obrigações pendentes%', 'mensagem de dívida';

  begin
    delete from public.profiles where id = 'a0270270-0000-0000-0000-000000000001';
    v_deleted := true;
  exception when foreign_key_violation then
    v_deleted := false;
  end;
  assert not v_deleted, 'histórico financeiro impede apagar perfil';

  perform public.admin_set_email_confirmation(true);
  insert into auth.users (id, email, raw_user_meta_data)
  values ('a0270270-0000-0000-0000-000000000005', 'confirm027@test.ao', '{"full_name":"Confirm 027","country":"Angola"}');
  select email_confirmed_at into v_confirmed from auth.users
  where id = 'a0270270-0000-0000-0000-000000000005';
  assert v_confirmed is null, 'confirmação de email exigida quando ativada';
  perform public.admin_set_email_confirmation(false);
end
$$;

select 'TikTok CashPay 027 FINANCEIRO: OK' as resultado;
