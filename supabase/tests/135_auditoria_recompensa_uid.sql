-- 135: a recompensa segue o UID autenticado, não o viewer_ref do browser.
-- Cenário: A inicia com a referência de B; a recompensa tem de ficar em A.
\set ON_ERROR_STOP on

begin;

select set_config('request.jwt.claims', '{"aal":"aal2"}', false);
select set_config('request.headers',
  '{"x-app-runtime":"installed","x-forwarded-for":"203.0.113.135","user-agent":"QA-135"}', false);

insert into public.currency_rates (currency, units_per_usd)
values ('AOA', 920)
on conflict (currency) do update set units_per_usd = excluded.units_per_usd;

update public.finance_settings
set reward_per_complete_usd = 0.5,
    auto_reward_enabled = true,
    company_model_enabled = false
where id = 1;

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
values
  ('00000000-0000-0000-0000-000000013501', 'qa-uid-a@example.test', now(),
   '{"full_name":"QA UID A","country":"Angola","currency":"AOA","terms_accepted":true,"age_confirmed":true}'::jsonb),
  ('00000000-0000-0000-0000-000000013502', 'qa-uid-b@example.test', now(),
   '{"full_name":"QA UID B","country":"Angola","currency":"AOA","terms_accepted":true,"age_confirmed":true}'::jsonb)
on conflict (id) do nothing;

update public.profiles
set created_at = now() - interval '11 minutes',
    terms_accepted_at = now(),
    age_confirmed_at = now(),
    kyc_status = 'verified',
    viewer_ref = case
      when id = '00000000-0000-0000-0000-000000013501' then 'qa-uid-a-135'
      else 'qa-uid-b-135'
    end
where id in (
  '00000000-0000-0000-0000-000000013501',
  '00000000-0000-0000-0000-000000013502'
);

insert into public.stores
  (id, owner_id, name, slug, description, country, status, ad_limit, daily_start_cap, is_house)
values
  ('00000000-0000-0000-0000-0000000135a1', '00000000-0000-0000-0000-000000013501',
   'Loja UID 135', 'loja-uid-135', 'Loja do teste de atribuição.', 'Angola', 'active', 10, 100000, true);

select public._post_store_vault_entry(
  '00000000-0000-0000-0000-0000000135a1', 'clients', 'credit', 1000, 'AOA',
  'test_seed', null, 'Fundo de clientes do teste 135', null
);

insert into public.ads
  (id, store_id, title, description, video_url, category, price, currency, status)
values
  ('00000000-0000-0000-0000-0000000135b1', '00000000-0000-0000-0000-0000000135a1',
   'Anúncio UID 135', 'Anúncio do teste de atribuição.', 'https://youtu.be/aqz-KE-bpKQ',
   'Tecnologia', 1000, 'AOA', 'active');

update public.ads set status = 'archived' where id <> '00000000-0000-0000-0000-0000000135b1';

-- A autenticado inicia com a referência de B.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000013501', false);
do $$
declare
  v_next jsonb;
  v_token uuid;
  v_distribution public.ad_distributions;
begin
  v_next := public.next_ad('qa-uid-b-135');
  assert jsonb_typeof(v_next -> 'ad') = 'object', 'distribuição não entregou o anúncio';
  v_token := (v_next ->> 'distribution_token')::uuid;

  select * into v_distribution from public.ad_distributions where session_token = v_token;
  assert v_distribution.user_id = '00000000-0000-0000-0000-000000013501',
    'distribuição devia ficar ligada ao UID autenticado A';
  assert v_distribution.viewer_ref = 'qa-uid-b-135', 'viewer_ref de reconciliação não foi guardado';

  update public.ad_distributions set created_at = now() - interval '15 seconds'
  where session_token = v_token;

  perform public.record_ad_event(
    '00000000-0000-0000-0000-0000000135b1', 'complete', 14,
    'qa-uid-b-135', v_token);
end $$;

do $$
declare
  v_earning numeric;
begin
  select amount into v_earning from public.user_earnings
  where user_id = '00000000-0000-0000-0000-000000013501'
    and source_type = 'distribution'
  order by created_at desc limit 1;
  assert v_earning = 460, 'recompensa devia ficar em A com 460 AOA, foi ' || coalesce(v_earning::text, 'nula');

  assert not exists (
    select 1 from public.user_earnings
    where user_id = '00000000-0000-0000-0000-000000013502'
      and source_type = 'distribution'
  ), 'recompensa foi atribuída ao perfil B pelo viewer_ref';
end $$;

-- Anónimo não tem UID: a distribuição regista-se, mas não gera recompensa.
select set_config('request.jwt.claim.sub', '', false);
do $$
declare
  v_next jsonb;
  v_token uuid;
  v_distribution public.ad_distributions;
begin
  v_next := public.next_ad('qa-anon-135');
  assert jsonb_typeof(v_next -> 'ad') = 'object', 'distribuição anónima não entregou o anúncio';
  v_token := (v_next ->> 'distribution_token')::uuid;

  select * into v_distribution from public.ad_distributions where session_token = v_token;
  assert v_distribution.user_id is null, 'distribuição anónima não pode ter user_id';

  update public.ad_distributions set created_at = now() - interval '15 seconds'
  where session_token = v_token;

  perform public.record_ad_event(
    '00000000-0000-0000-0000-0000000135b1', 'complete', 14,
    'qa-anon-135', v_token);
end $$;

do $$
begin
  assert not exists (
    select 1 from public.user_earnings
    where source_type = 'distribution'
      and source_id in (
        select id from public.ad_distributions
        where viewer_ref = 'qa-anon-135' and event = 'complete'
      )
  ), 'distribuição anónima gerou recompensa';
end $$;

rollback;

select 'TikTok CashPay 135 RECOMPENSA UID: OK' as resultado;
