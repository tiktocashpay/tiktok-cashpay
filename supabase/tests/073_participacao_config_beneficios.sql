-- 073: configuração de comunidade, aplicação e expiração do bónus, resumo por plano.
\set ON_ERROR_STOP on

begin;

select set_config('request.jwt.claims', '{"aal":"aal2"}', false);

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
values
  ('00000000-0000-0000-0000-000000000013', 'admin073@example.test', now(),
   '{"full_name":"Admin 073","country":"United States","currency":"USD","terms_accepted":true,"age_confirmed":true}'::jsonb),
  ('00000000-0000-0000-0000-000000000014', 'participant073@example.test', now(),
   '{"full_name":"Participant 073","country":"United States","currency":"USD","terms_accepted":true,"age_confirmed":true}'::jsonb)
on conflict (id) do nothing;

insert into public.user_roles (user_id, role)
values ('00000000-0000-0000-0000-000000000013', 'admin')
on conflict (user_id, role) do nothing;

update public.profiles
set kyc_status = 'verified',
    terms_accepted_at = coalesce(terms_accepted_at, now()),
    age_confirmed_at = coalesce(age_confirmed_at, now())
where id in ('00000000-0000-0000-0000-000000000013', '00000000-0000-0000-0000-000000000014');

update public.finance_settings
set participation_enabled = true,
    declaration_enabled = true,
    participation_requires_kyc = true,
    declaration_threshold_pct = 420,
    declaration_fee_pct = 15,
    declaration_bonus_pct = 18,
    declaration_near_limit_pct = 80,
    declaration_period_days = 7
where id = 1;

insert into public.stores (id, owner_id, name, slug, description, country, status, ad_limit, daily_start_cap)
values ('00000000-0000-0000-0000-000000000073', '00000000-0000-0000-0000-000000000014',
        'Loja 073', 'loja-073', 'Loja ativa para testar o bónus.', 'United States', 'active', 3, 50)
on conflict (id) do nothing;

-- Configuração da comunidade -------------------------------------------------

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000013', false);
select public.admin_save_community_settings(true, 150);

do $$
declare
  v_settings jsonb;
  v_failed boolean := false;
begin
  v_settings := public.admin_community_settings();
  if (v_settings ->> 'community_required')::boolean is not true then
    raise exception 'comunidade devia ficar obrigatória';
  end if;
  if (v_settings ->> 'community_min_members')::integer <> 150 then
    raise exception 'mínimo de membros errado';
  end if;

  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000014', false);
  begin
    perform public.admin_community_settings();
  exception when others then
    v_failed := true;
  end;
  if not v_failed then raise exception 'participante conseguiu ler configuração de admin'; end if;
end $$;

-- Compra, retorno, declaração e bónus ---------------------------------------

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000013', false);
select public.admin_save_participation_plan(
  null, 'plano_073', 'Plano 073', 'Plano para testar o bónus na loja.',
  100, 10, 420, 15, 18, 10, 100, 365, '2026-12-15', true, 1
);

insert into storage.objects (bucket_id, name, owner)
values
  ('participation-proofs', '00000000-0000-0000-0000-000000000014/proof.pdf',
   '00000000-0000-0000-0000-000000000014'),
  ('declaration-proofs', '00000000-0000-0000-0000-000000000014/proof.pdf',
   '00000000-0000-0000-0000-000000000014');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000014', false);
select public.purchase_participation_plan(
  (select id from public.participation_plans where code = 'plano_073'),
  'PART-073', current_date, '00000000-0000-0000-0000-000000000014/proof.pdf', true
);

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000013', false);
select public.admin_review_participation_payment(
  (select id from public.participation_payments where user_id = '00000000-0000-0000-0000-000000000014'),
  'confirmed', 'Pagamento confirmado'
);
select public.admin_credit_participation_return(
  (select id from public.participation_purchases where user_id = '00000000-0000-0000-0000-000000000014'),
  420, 'Retorno total', 'return-073'
);

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000014', false);
select public.submit_participation_declaration(
  (select id from public.participation_purchases where user_id = '00000000-0000-0000-0000-000000000014'),
  (now() at time zone 'Africa/Luanda')::date - 6,
  (now() at time zone 'Africa/Luanda')::date,
  'DECL-073',
  (now() at time zone 'Africa/Luanda')::date,
  '00000000-0000-0000-0000-000000000014/proof.pdf'
);

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000013', false);
select public.admin_review_declaration_payment(
  (select id from public.declaration_records where user_id = '00000000-0000-0000-0000-000000000014'),
  'confirmed', 'Declaração confirmada'
);

do $$
declare
  v_store public.stores;
  v_benefit public.declaration_benefits;
  v_summary jsonb;
  v_overview jsonb;
begin
  select * into v_store from public.stores where id = '00000000-0000-0000-0000-000000000073';
  select * into v_benefit from public.declaration_benefits
  where user_id = '00000000-0000-0000-0000-000000000014';
  if v_benefit.status <> 'applied' then raise exception 'bónus não aplicado: %', v_benefit.status; end if;
  if v_benefit.applied_ad_limit <> 1 or v_benefit.applied_daily_start_cap <> 18 then
    raise exception 'valores aplicados errados: % / %', v_benefit.applied_ad_limit, v_benefit.applied_daily_start_cap;
  end if;
  if v_store.ad_limit <> 4 or v_store.daily_start_cap <> 68 then
    raise exception 'loja não recebeu o bónus: % / %', v_store.ad_limit, v_store.daily_start_cap;
  end if;

  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000014', false);
  v_summary := public.my_participation_summary();
  if (v_summary #>> '{purchases,0,percent_achieved}')::numeric <> 420 then
    raise exception 'percentagem do plano errada: %', v_summary #>> '{purchases,0,percent_achieved}';
  end if;
  if (v_summary #>> '{purchases,0,declaration_status}') <> 'completed' then
    raise exception 'estado da declaração errado';
  end if;

  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000013', false);
  v_overview := public.admin_participation_overview();
  if jsonb_array_length(v_overview) <> 1 then raise exception 'visão administrativa errada'; end if;
  if (v_overview #>> '{0,latest_benefit,status}') <> 'applied' then
    raise exception 'bónus não aparece na visão administrativa';
  end if;
end $$;

-- Expiração do bónus ---------------------------------------------------------

update public.declaration_benefits
set expires_at = now() - interval '1 day'
where user_id = '00000000-0000-0000-0000-000000000014';

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000013', false);
select public.admin_expire_declaration_benefits();

do $$
declare
  v_store public.stores;
  v_benefit public.declaration_benefits;
begin
  select * into v_store from public.stores where id = '00000000-0000-0000-0000-000000000073';
  select * into v_benefit from public.declaration_benefits
  where user_id = '00000000-0000-0000-0000-000000000014';
  if v_benefit.status <> 'expired' then raise exception 'bónus devia expirar'; end if;
  if v_store.ad_limit <> 3 or v_store.daily_start_cap <> 50 then
    raise exception 'loja não reverteu o bónus: % / %', v_store.ad_limit, v_store.daily_start_cap;
  end if;
end $$;

rollback;
