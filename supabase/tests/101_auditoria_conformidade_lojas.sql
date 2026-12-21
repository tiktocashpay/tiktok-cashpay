-- 101: auditoria da conformidade e suspensão das lojas.
\set ON_ERROR_STOP on

begin;

-- Fixtures usam recompensa de 0,0001 USD; alinhar com o trigger 117.
update public.finance_settings set reward_per_complete_usd = 0.0001 where id = 1;

select set_config('request.jwt.claims', '{"aal":"aal2"}', false);

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
values
  ('00000000-0000-0000-0000-000000000701', 'conf-owner@example.test', now(),
   '{"full_name":"Conf Owner","country":"Cabo Verde","currency":"CVE","terms_accepted":true,"age_confirmed":true}'::jsonb),
  ('00000000-0000-0000-0000-000000000702', 'conf-finance@example.test', now(),
   '{"full_name":"Conf Finance","country":"Cabo Verde","currency":"CVE","terms_accepted":true,"age_confirmed":true}'::jsonb),
  ('00000000-0000-0000-0000-000000000703', 'conf-buyer@example.test', now(),
   '{"full_name":"Conf Buyer","country":"Cabo Verde","currency":"CVE","terms_accepted":true,"age_confirmed":true}'::jsonb)
on conflict (id) do nothing;

insert into public.user_roles (user_id, role)
values ('00000000-0000-0000-0000-000000000702', 'finance')
on conflict (user_id, role) do nothing;

update public.profiles
set created_at = now() - interval '11 minutes'
where id in (
  '00000000-0000-0000-0000-000000000701',
  '00000000-0000-0000-0000-000000000702',
  '00000000-0000-0000-0000-000000000703'
);

insert into public.stores
  (id, owner_id, name, slug, description, country, status, ad_limit, daily_start_cap, is_house)
values
  ('00000000-0000-0000-0000-0000000007a1', '00000000-0000-0000-0000-000000000701',
   'Loja Conformidade', 'loja-conformidade-101',
   'Loja para auditar conformidade e suspensão.', 'Cabo Verde', 'active', 10, 100000, false),
  ('00000000-0000-0000-0000-0000000007a2', '00000000-0000-0000-0000-000000000703',
   'Loja Comprador Conformidade', 'loja-comprador-conformidade-101',
   'Loja do comprador para o pacote de conformidade.', 'Cabo Verde', 'active', 10, 100000, false);

insert into public.ad_packages
  (id, code, name, description, price_amount, currency, total_views, daily_views, duration_days, reward_per_view_usd, is_active)
values
  ('00000000-0000-0000-0000-0000000007b1', 'pacote-conformidade-101', 'Pacote Conformidade',
   'Pacote para o teste de conformidade.', 1000, 'CVE', 100, 15, 7, 0.0001, true);

insert into public.ads
  (id, store_id, title, description, video_url, category, price, currency, status)
values
  ('00000000-0000-0000-0000-0000000007b2', '00000000-0000-0000-0000-0000000007a2',
   'Anúncio do comprador conformidade', 'Descrição suficientemente longa para o teste.',
   'https://youtu.be/aqz-KE-bpKQ', 'Tecnologia', 100, 'CVE', 'active');

insert into public.store_financial_obligations
  (id, store_id, kind, amount, currency, status, due_date, description, beneficiary_id)
values
  ('00000000-0000-0000-0000-0000000007c1', '00000000-0000-0000-0000-0000000007a1',
   'user_payout', 100, 'CVE', 'pending', current_date - 2,
   'Pagamento vencido para teste.', '00000000-0000-0000-0000-000000000703');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000702', false);
do $$
declare
  v_result jsonb;
  v_status text;
begin
  v_result := public.admin_refresh_store_compliance();
  if coalesce((v_result ->> 'marked_overdue')::integer, 0) < 1 then
    raise exception 'atraso não foi marcado: %', v_result;
  end if;

  select status into v_status
  from public.store_compliance
  where store_id = '00000000-0000-0000-0000-0000000007a1';
  if v_status <> 'overdue' then raise exception 'estado devia ser overdue: %', v_status; end if;
end $$;

update public.store_financial_obligations
set status = 'paid', paid_at = now(), payment_reference = 'CONF-101-PAGO'
where id = '00000000-0000-0000-0000-0000000007c1';

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000702', false);
do $$
declare
  v_result jsonb;
  v_status text;
begin
  v_result := public.admin_refresh_store_compliance();
  if coalesce((v_result ->> 'cleared')::integer, 0) < 1 then
    raise exception 'regularização não foi detetada: %', v_result;
  end if;
  select status into v_status
  from public.store_compliance
  where store_id = '00000000-0000-0000-0000-0000000007a1';
  if v_status <> 'compliant' then raise exception 'estado devia ser compliant: %', v_status; end if;
end $$;

do $$
declare
  v_blocked boolean := false;
  v_compliance jsonb;
begin
  v_compliance := public.admin_set_store_compliance(
    '00000000-0000-0000-0000-0000000007a1', 'suspended', 'Incumprimento do relatório de pagamentos.');
  if (v_compliance ->> 'status') <> 'suspended' then raise exception 'suspensão não guardada'; end if;

  begin
    insert into public.package_purchases
      (buyer_id, store_id, package_id, ad_id, amount, currency, status, reference)
    values
      ('00000000-0000-0000-0000-000000000703',
       '00000000-0000-0000-0000-0000000007a1',
       '00000000-0000-0000-0000-0000000007b1',
       '00000000-0000-0000-0000-0000000007b2',
       100, 'CVE', 'proof_submitted', 'CONF-101-PACOTE');
  exception when others then
    v_blocked := true;
  end;
  if not v_blocked then raise exception 'compra de pacote foi aceite com loja suspensa'; end if;

  v_blocked := false;
  begin
    insert into public.external_ad_requests
      (manager_store_id, manager_id, company_name, contact_name, contact_email, video_url,
       amount, currency, status)
    values
      ('00000000-0000-0000-0000-0000000007a1',
       '00000000-0000-0000-0000-000000000701',
       'Empresa Suspensa', 'Contacto', 'suspensa@example.test',
       'https://youtu.be/aqz-KE-bpKQ', 100, 'CVE', 'submitted');
  exception when others then
    v_blocked := true;
  end;
  if not v_blocked then raise exception 'pedido externo foi aceite com loja suspensa'; end if;

  insert into public.external_ad_requests
    (manager_store_id, manager_id, company_name, contact_name, contact_email, video_url,
     amount, currency, status)
  values
    ('00000000-0000-0000-0000-0000000007a1',
     '00000000-0000-0000-0000-000000000701',
     'Empresa Rascunho', 'Contacto', 'rascunho@example.test',
     'https://youtu.be/aqz-KE-bpKQ', 100, 'CVE', 'draft');
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000702', false);
do $$
declare
  v_compliance jsonb;
begin
  v_compliance := public.admin_set_store_compliance(
    '00000000-0000-0000-0000-0000000007a1', 'reinstated', 'Regularização aprovada.');
  if (v_compliance ->> 'status') <> 'reinstated' then raise exception 'regularização não guardada'; end if;

  insert into public.package_purchases
    (buyer_id, store_id, package_id, ad_id, amount, currency, status, reference)
  values
    ('00000000-0000-0000-0000-000000000703',
     '00000000-0000-0000-0000-0000000007a1',
     '00000000-0000-0000-0000-0000000007b1',
     '00000000-0000-0000-0000-0000000007b2',
     100, 'CVE', 'proof_submitted', 'CONF-101-PACOTE-OK');
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000701', false);
do $$
declare
  v_compliance jsonb;
begin
  v_compliance := public.store_compliance('00000000-0000-0000-0000-0000000007a1');
  if (v_compliance ->> 'status') <> 'reinstated' then raise exception 'loja não vê o estado'; end if;
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000703', false);
do $$
declare
  v_blocked boolean := false;
begin
  begin
    perform public.store_compliance('00000000-0000-0000-0000-0000000007a1');
  exception when others then
    v_blocked := true;
  end;
  if not v_blocked then raise exception 'não membro viu a conformidade'; end if;
end $$;

do $$
begin
  assert not has_function_privilege('anon', 'public.store_compliance(uuid)', 'EXECUTE'),
    'anon vê conformidade';
  assert not has_function_privilege('anon', 'public.admin_set_store_compliance(uuid, text, text)', 'EXECUTE'),
    'anon altera conformidade';
end $$;

rollback;
