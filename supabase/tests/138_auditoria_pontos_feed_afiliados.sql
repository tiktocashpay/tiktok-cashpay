-- 138: auditoria do modelo de pontos, feed pago e afiliados v2.
\set ON_ERROR_STOP on

begin;

select set_config('request.headers', '{"x-app-runtime":"installed"}', false);

update public.finance_settings set points_model_enabled = true, paid_feed_enabled = true, package_margin_enforced = false where id = 1;

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
values
  ('00000000-0000-0000-0000-000000001380', 'points-user@example.test', now(),
   '{"full_name":"Points User","country":"Angola","currency":"AOA","terms_accepted":true,"age_confirmed":true}'::jsonb),
  ('00000000-0000-0000-0000-000000001381', 'points-finance@example.test', now(),
   '{"full_name":"Points Finance","country":"Angola","currency":"AOA","terms_accepted":true,"age_confirmed":true}'::jsonb)
on conflict (id) do nothing;

update public.profiles
set kyc_status = 'verified', terms_accepted_at = now(), age_confirmed_at = now()
where id in ('00000000-0000-0000-0000-000000001380', '00000000-0000-0000-0000-000000001381');

insert into public.user_roles (user_id, role)
values ('00000000-0000-0000-0000-000000001381', 'finance')
on conflict (user_id, role) do nothing;

insert into public.stores (id, owner_id, name, slug, status, country)
values ('00000000-0000-0000-0000-000000001382', '00000000-0000-0000-0000-000000001380',
        'Loja Pontos', 'loja-pontos-138', 'active', 'Angola')
on conflict (id) do nothing;

insert into public.ads (id, store_id, title, description, video_url, category, status)
values ('00000000-0000-0000-0000-000000001383', '00000000-0000-0000-0000-000000001382',
        'Anúncio 138', 'Teste', 'https://example.test/video.mp4', 'teste', 'active')
on conflict (id) do nothing;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000001380', false);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000001380"}', false);

insert into public.ad_distributions
  (ad_id, store_id, event, watched_seconds, viewer_ref, audience_ref, user_id, feed_type)
values
  ('00000000-0000-0000-0000-000000001383', '00000000-0000-0000-0000-000000001382',
   'complete', 30, 'test-viewer', 'user:00000000-0000-0000-0000-000000001380',
   '00000000-0000-0000-0000-000000001380', 'free');

do $$
declare
  v_points jsonb;
begin
  v_points := public.my_points();
  assert (v_points ->> 'threshold')::int = 10000, 'limiar do bónus errado';
  assert (v_points -> 'balance' ->> 'pending')::int >= 10, 'pontos pendentes não creditados';
  assert (v_points -> 'balance' ->> 'available')::int = 0, 'pontos pendentes não deviam estar disponíveis';
end $$;

insert into public.point_ledger
  (user_id, points, kind, status, source_type, idempotency_key, available_at, description)
values
  ('00000000-0000-0000-0000-000000001380', 10000, 'adjustment', 'available',
   'test', 'test:138:points', now() - interval '1 minute', 'Pontos de teste')
on conflict (idempotency_key) do nothing;

do $$
declare
  v_points jsonb;
  v_error boolean := false;
begin
  v_points := public.my_points();
  assert (v_points -> 'balance' ->> 'available')::int >= 10000, 'saldo disponível insuficiente';
  assert (v_points ->> 'qualified_affiliates')::int = 0, 'afiliados deviam estar a zero';

  begin
    perform public.request_point_bonus('Transferência bancária', 'IBAN TESTE 138');
  exception when others then
    v_error := true;
  end;
  assert v_error, 'pedido de bónus devia falhar sem 10 afiliados';
end $$;

insert into public.viewer_packages
  (id, code, name, description, price_amount, currency, duration_days, daily_paid_views, is_active)
values
  ('00000000-0000-0000-0000-000000001384', 'TESTE138', 'Pacote 138', 'Teste', 1000, 'AOA', 7, 10, true)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public)
values ('package-proofs', 'package-proofs', false)
on conflict (id) do nothing;

insert into storage.objects (bucket_id, name, owner)
values ('package-proofs', 'proof/teste-138.pdf',
        '00000000-0000-0000-0000-000000001380')
on conflict do nothing;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000001380', false);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000001380"}', false);

do $$
declare
  v_purchase jsonb;
begin
  v_purchase := public.purchase_viewer_package(
    '00000000-0000-0000-0000-000000001384',
    'REF-TESTE-138',
    current_date,
    'proof/teste-138.pdf'
  );
  assert v_purchase ->> 'status' = 'proof_submitted', 'compra de pacote não ficou pendente';
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000001381', false);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000001381"}', false);

do $$
declare
  v_purchase jsonb;
  v_purchase_id uuid;
begin
  select id into v_purchase_id
  from public.viewer_package_purchases
  where user_id = '00000000-0000-0000-0000-000000001380'
  order by created_at desc
  limit 1;
  v_purchase := public.admin_review_viewer_package_purchase(v_purchase_id, 'active', 'Teste 138');
  assert v_purchase ->> 'status' = 'active', 'pacote não ativado';
  assert (v_purchase ->> 'expires_at') is not null, 'pacote sem expiração';
end $$;

-- Caminho de sucesso: 10 afiliados qualificados + bónus base + comissão.
insert into public.ad_packages
  (id, code, name, price_amount, currency, total_views, daily_views, duration_days, reward_per_view_usd, is_active)
values
  ('00000000-0000-0000-0000-000000001385', 'QA-138', 'Pacote QA 138', 50000, 'AOA', 70, 10, 7, 0, true)
on conflict (id) do nothing;

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
select
  ('00000000-0000-0000-0000-0000000139' || lpad(i::text, 2, '0'))::uuid,
  'afiliado-138-' || i || '@example.test',
  now(),
  jsonb_build_object('full_name', 'Afiliado 138 ' || i, 'country', 'Angola', 'currency', 'AOA',
                     'terms_accepted', true, 'age_confirmed', true)
from generate_series(1, 10) as i
on conflict (id) do nothing;

update public.profiles
set kyc_status = 'verified', terms_accepted_at = now(), age_confirmed_at = now()
where email like 'afiliado-138-%@example.test';

insert into public.affiliate_referrals (affiliate_id, referred_id, status)
select '00000000-0000-0000-0000-000000001380',
       ('00000000-0000-0000-0000-0000000139' || lpad(i::text, 2, '0'))::uuid,
       'active'
from generate_series(1, 10) as i
on conflict (referred_id) do nothing;

insert into public.store_members (store_id, user_id, role)
select '00000000-0000-0000-0000-000000001382',
       ('00000000-0000-0000-0000-0000000139' || lpad(i::text, 2, '0'))::uuid,
       'manager'
from generate_series(1, 10) as i
on conflict (store_id, user_id) do nothing;

insert into public.package_purchases
  (buyer_id, store_id, package_id, ad_id, buyer_name, store_name, store_slug, package_name, package_code,
   amount, currency, status, reference, paid_on, views_total, views_daily, views_remaining,
   duration_days, starts_at, expires_at)
select
  ('00000000-0000-0000-0000-0000000139' || lpad(i::text, 2, '0'))::uuid,
  '00000000-0000-0000-0000-000000001382',
  '00000000-0000-0000-0000-000000001385',
  '00000000-0000-0000-0000-000000001383',
  'Afiliado 138 ' || i,
  'Loja Pontos', 'loja-pontos-138', 'Pacote QA 138', 'QA-138',
  50000, 'AOA', 'confirmed', 'REF-AFILIADO-138-' || i, current_date,
  70, 10, 70, 7, now(), now() + interval '7 days'
from generate_series(1, 10) as i;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000001380', false);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000001380"}', false);

do $$
declare
  v_result jsonb;
  v_points jsonb;
  v_withdrawal_id uuid;
begin
  v_result := public.request_point_bonus('Transferência bancária', 'IBAN TESTE 138');
  assert (v_result ->> 'total_amount')::numeric between 26000 and 28000, 'bónus base + comissão fora do intervalo esperado: ' || (v_result ->> 'total_amount');
  assert (v_result ->> 'affiliate_bonus')::numeric between 24000 and 26000, 'comissão dos 10 afiliados com loja fora do intervalo: ' || (v_result ->> 'affiliate_bonus');
  v_withdrawal_id := (v_result ->> 'withdrawal_id')::uuid;

  v_points := public.my_points();
  assert (v_points -> 'balance' ->> 'available')::int = 0, 'pontos deviam ficar reservados';
  assert (v_points -> 'balance' ->> 'locked')::int = 10000, 'reserva de pontos devia ser 10000';

  select id into v_withdrawal_id from public.user_withdrawals
  where user_id = '00000000-0000-0000-0000-000000001380'
  order by created_at desc limit 1;
  assert v_withdrawal_id is not null, 'levantamento do bónus não foi criado';
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000001381', false);
select set_config('request.jwt.claims', '{"aal":"aal2","sub":"00000000-0000-0000-0000-000000001381"}', false);

do $$
declare
  v_withdrawal_id uuid;
  v_points jsonb;
begin
  select id into v_withdrawal_id from public.user_withdrawals
  where user_id = '00000000-0000-0000-0000-000000001380'
  order by created_at desc limit 1;
  perform public.admin_review_user_withdrawal(v_withdrawal_id, 'rejected', 'Teste de rejeição 138');

  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000001380', false);
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000001380"}', false);
  v_points := public.my_points();
  assert (v_points -> 'balance' ->> 'available')::int >= 10000, 'rejeição devia devolver os pontos';
  assert (v_points -> 'balance' ->> 'locked')::int = 0, 'rejeição devia libertar a reserva';
end $$;

do $$
begin
  if has_function_privilege('anon', 'public.my_points()', 'execute') then
    raise exception 'my_points não pode ser executável por anon';
  end if;
  if has_function_privilege('anon', 'public.request_point_bonus(text,text)', 'execute') then
    raise exception 'request_point_bonus não pode ser executável por anon';
  end if;
  if has_function_privilege('anon', 'public.purchase_viewer_package(uuid,text,date,text)', 'execute') then
    raise exception 'purchase_viewer_package não pode ser executável por anon';
  end if;
  if not has_function_privilege('authenticated', 'public.my_points()', 'execute') then
    raise exception 'my_points deve ser executável por authenticated';
  end if;
end $$;

rollback;

select 'TikTok CashPay 138 PONTOS/FEED/AFILIADOS: OK' as resultado;
