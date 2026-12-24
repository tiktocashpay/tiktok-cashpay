-- 139: auditoria do catálogo, compra, entrega e fecho do feed pago.
\set ON_ERROR_STOP on

begin;

select set_config('request.headers', '{"x-app-runtime":"installed"}', false);
update public.finance_settings
set points_model_enabled = true,
    paid_feed_enabled = true,
    paid_feed_reward_per_view_aoa = 4,
    paid_feed_daily_limit = 10,
    min_watch_seconds = 1,
    company_model_enabled = true
where id = 1;

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
values
  ('00000000-0000-0000-0000-000000001390', 'feed-viewer@example.test', now(),
   '{"full_name":"Feed Viewer","country":"Angola","currency":"AOA","terms_accepted":true,"age_confirmed":true}'::jsonb),
  ('00000000-0000-0000-0000-000000001391', 'feed-finance@example.test', now(),
   '{"full_name":"Feed Finance","country":"Angola","currency":"AOA","terms_accepted":true,"age_confirmed":true}'::jsonb)
on conflict (id) do nothing;

update public.profiles
set kyc_status = 'verified', terms_accepted_at = now(), age_confirmed_at = now()
where id in ('00000000-0000-0000-0000-000000001390', '00000000-0000-0000-0000-000000001391');

insert into public.user_roles (user_id, role)
values ('00000000-0000-0000-0000-000000001391', 'finance')
on conflict (user_id, role) do nothing;

insert into storage.buckets (id, name, public)
values ('package-proofs', 'package-proofs', false)
on conflict (id) do nothing;

insert into storage.objects (bucket_id, name, owner)
values ('package-proofs', '00000000-0000-0000-0000-000000001390/prova-139.pdf',
        '00000000-0000-0000-0000-000000001390')
on conflict do nothing;

insert into public.stores (id, owner_id, name, slug, status, country)
values ('00000000-0000-0000-0000-000000001392', '00000000-0000-0000-0000-000000001390',
        'Loja Feed Pago', 'loja-feed-pago-139', 'active', 'Angola')
on conflict (id) do nothing;

select public._post_store_vault_entry(
  '00000000-0000-0000-0000-000000001392', 'clients', 'credit', 1000, 'AOA',
  'test_seed', null, 'Fundo de clientes do teste 139', null
);

insert into public.ads (id, store_id, title, description, video_url, category, status)
values ('00000000-0000-0000-0000-000000001393', '00000000-0000-0000-0000-000000001392',
        'Anúncio Feed Pago', 'Teste', 'https://example.test/feed-pago.mp4', 'teste', 'active')
on conflict (id) do nothing;

insert into public.ad_packages
  (id, code, name, price_amount, currency, total_views, daily_views, duration_days, reward_per_view_usd, is_active)
values ('00000000-0000-0000-0000-000000001394', 'QA-139', 'Pacote QA 139', 50000, 'AOA', 10, 10, 7, 0, true)
on conflict (id) do nothing;

insert into public.package_purchases
  (buyer_id, store_id, package_id, ad_id, buyer_name, store_name, store_slug, package_name, package_code,
   amount, currency, status, reference, paid_on, views_total, views_daily, views_remaining,
   duration_days, starts_at, expires_at)
values
  ('00000000-0000-0000-0000-000000001390', '00000000-0000-0000-0000-000000001392',
   '00000000-0000-0000-0000-000000001394', '00000000-0000-0000-0000-000000001393',
   'Feed Viewer', 'Loja Feed Pago', 'loja-feed-pago-139', 'Pacote QA 139', 'QA-139',
   50000, 'AOA', 'confirmed', 'REF-ADVERTISER-139', current_date,
   10, 10, 10, 7, now(), now() + interval '7 days')
on conflict do nothing;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000001390', false);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000001390"}', false);

do $$
declare
  v_package_id uuid;
  v_purchase jsonb;
begin
  select id into v_package_id from public.viewer_packages where code = 'viewer_week';
  assert v_package_id is not null, 'catálogo inicial do feed pago não foi criado';
  v_purchase := public.purchase_viewer_package(
    v_package_id, 'REF-FEED-139', current_date,
    '00000000-0000-0000-0000-000000001390/prova-139.pdf'
  );
  assert v_purchase ->> 'status' = 'proof_submitted', 'compra do pacote não ficou pendente';
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000001391', false);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000001391"}', false);

do $$
declare
  v_purchase_id uuid;
  v_result jsonb;
begin
  select id into v_purchase_id from public.viewer_package_purchases
  where user_id = '00000000-0000-0000-0000-000000001390'
  order by created_at desc limit 1;
  v_result := public.admin_review_viewer_package_purchase(v_purchase_id, 'active', 'Aprovado 139');
  assert v_result ->> 'status' = 'active', 'compra não foi ativada';
  assert (v_result ->> 'expires_at') is not null, 'compra sem expiração';

  assert exists (
    select 1 from public.company_revenues
    where source_type = 'viewer_package_purchase' and source_id = v_purchase_id
  ), 'receita do pacote não foi reconhecida';
  assert jsonb_array_length(public.admin_viewer_packages()) >= 2, 'catálogo admin não listou os pacotes';
  assert jsonb_array_length(public.admin_viewer_package_purchases()) >= 1, 'compras admin não listaram a compra';
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000001390', false);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000001390"}', false);

do $$
declare
  v_session jsonb;
  v_token uuid;
  v_points integer;
begin
  v_session := public.next_paid_ad('test-viewer-139');
  assert v_session ->> 'feed_type' = 'paid', 'next_paid_ad não devolveu feed pago';
  assert (v_session ->> 'paid_reward_amount')::numeric = 4, 'recompensa paga errada: ' || (v_session ->> 'paid_reward_amount');
  assert (v_session -> 'ad' ->> 'id') = '00000000-0000-0000-0000-000000001393', 'anúncio pago errado';
  v_token := (v_session ->> 'distribution_token')::uuid;
  update public.ad_distributions set created_at = now() - interval '15 seconds'
  where session_token = v_token;

  perform public.record_ad_event(
    '00000000-0000-0000-0000-000000001393', 'complete', 10, 'test-viewer-139', v_token
  );

  select count(*) into v_points from public.point_ledger
  where user_id = '00000000-0000-0000-0000-000000001390';
  assert v_points = 0, 'feed pago não pode gerar pontos do feed grátis';

  assert exists (
    select 1 from public.ad_distributions
    where viewer_package_id = (
      select id from public.viewer_package_purchases
      where user_id = '00000000-0000-0000-0000-000000001390' and status = 'active'
    )
      and feed_type = 'paid' and event = 'complete' and paid_reward_amount = 4
  ), 'conclusão paga não foi registada';

  assert not exists (
    select 1 from public.user_earnings
    where user_id = '00000000-0000-0000-0000-000000001390' and source_type = 'distribution'
  ), 'pagamento legado não pode ser criado no feed pago';
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000001391', false);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000001391"}', false);

do $$
declare
  v_statement jsonb;
  v_earning public.paid_feed_earnings;
  v_user_earning public.user_earnings;
  v_settings jsonb;
begin
  v_statement := public._close_paid_feed_day(
    '00000000-0000-0000-0000-000000001390',
    (now() at time zone 'Africa/Luanda')::date
  );
  assert (v_statement ->> 'paid_views')::int = 1, 'extrato não contou a visualização paga';
  assert (v_statement ->> 'gross_amount')::numeric = 4, 'extrato com valor bruto errado';

  select * into v_earning from public.paid_feed_earnings
  where statement_id = (v_statement ->> 'id')::uuid;
  assert v_earning.id is not null and v_earning.amount = 4, 'ganho do feed pago não criado';
  assert v_earning.earning_id is not null, 'ganho do feed pago sem ligação à carteira';

  select * into v_user_earning from public.user_earnings
  where source_type = 'paid_feed' and source_id = (v_statement ->> 'id')::uuid;
  assert v_user_earning.id = v_earning.earning_id, 'user_earning do feed pago errado';
  assert v_user_earning.amount = 4 and v_user_earning.status = 'approved', 'user_earning do feed pago não aprovado';

  v_settings := public.admin_paid_feed_settings();
  assert (v_settings ->> 'paid_feed_enabled')::boolean, 'flag do feed pago não está ativa';
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000001390', false);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000001390"}', false);

do $$
begin
  if has_function_privilege('anon', 'public.next_paid_ad(text)', 'execute') then
    raise exception 'next_paid_ad não pode ser executável por anon';
  end if;
  if not has_function_privilege('authenticated', 'public.next_paid_ad(text)', 'execute') then
    raise exception 'next_paid_ad deve ser executável por authenticated';
  end if;
end $$;

rollback;

select 'TikTok CashPay 139 FEED PAGO: OK' as resultado;
