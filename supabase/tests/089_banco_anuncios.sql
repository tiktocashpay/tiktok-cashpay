-- TikTok CashPay — teste do banco de anúncios (migração 089).

\set ON_ERROR_STOP on

insert into auth.users (id, email, raw_user_meta_data) values
  ('a0890000-0000-0000-0000-000000000001', 'admin089@test.ao', '{"full_name":"Admin 089","country":"Angola"}'),
  ('a0890000-0000-0000-0000-000000000002', 'loja089@test.ao', '{"full_name":"Loja 089","country":"Angola"}')
on conflict (id) do nothing;

update public.profiles
set created_at = now() - interval '20 minutes', currency = 'AOA'
where id in (
  'a0890000-0000-0000-0000-000000000001',
  'a0890000-0000-0000-0000-000000000002'
);

insert into public.user_roles (user_id, role)
values ('a0890000-0000-0000-0000-000000000001', 'admin')
on conflict do nothing;

insert into public.stores
  (id, owner_id, name, slug, description, country, status, ad_limit, plan_code, daily_start_cap, subscription_expires_at, is_house)
values
  ('a0890000-1000-0000-0000-000000000001', 'a0890000-0000-0000-0000-000000000001',
   'Plataforma 089', 'plataforma-089', 'Loja da plataforma para o teste do banco.', 'Angola', 'active', 10, null, 100, null, true),
  ('a0890000-1000-0000-0000-000000000002', 'a0890000-0000-0000-0000-000000000002',
   'Loja 089', 'loja-089', 'Loja comum para o teste do banco.', 'Angola', 'active', 5, 'loja_semestral', 50,
   now() + interval '30 days', false)
on conflict (id) do nothing;

insert into public.store_members (store_id, user_id, role) values
  ('a0890000-1000-0000-0000-000000000001', 'a0890000-0000-0000-0000-000000000001', 'owner'),
  ('a0890000-1000-0000-0000-000000000002', 'a0890000-0000-0000-0000-000000000002', 'owner')
on conflict do nothing;

do $$
declare
  v_admin uuid := 'a0890000-0000-0000-0000-000000000001';
  v_owner uuid := 'a0890000-0000-0000-0000-000000000002';
  v_house uuid := 'a0890000-1000-0000-0000-000000000001';
  v_store uuid := 'a0890000-1000-0000-0000-000000000002';
  v_ad uuid;
  v_legacy uuid;
begin
  perform set_config('request.jwt.claim.sub', v_owner::text, false);

  begin
    insert into public.ads (store_id, title, description, video_url, category, price, currency, status)
    values (v_store, 'Anúncio próprio', 'A loja não deve criar este anúncio diretamente.',
            'https://www.tiktok.com/@teste/video/1234567890123456789', 'Comércio', 0, 'AOA', 'draft')
    returning id into v_ad;
    raise exception 'A loja comum não devia criar um anúncio próprio.';
  exception when others then
    if sqlerrm not like '%só adiciona anúncios de empresas%' then
      raise;
    end if;
  end;

  insert into public.ads
    (store_id, title, description, video_url, category, price, currency, status,
     submitted_at, is_external, external_company_name)
  values
    (v_store, 'Empresa 089', 'Anúncio de empresa externo.',
     'https://www.tiktok.com/@empresa089/video/1234567890123456789', 'Publicidade externa', 0, 'AOA', 'submitted',
     now(), true, 'Empresa 089')
  returning id into v_ad;
  assert v_ad is not null, 'loja deve poder receber anúncio externo';

  perform set_config('request.jwt.claim.sub', v_admin::text, false);

  insert into public.ads (store_id, title, description, video_url, category, price, currency, status)
  values (v_house, 'Anúncio da plataforma', 'Conteúdo inicial do banco de anúncios.',
          'https://www.tiktok.com/@tiktokcashpay/video/1234567890123456789', 'Comércio', 0, 'AOA', 'draft')
  returning id into v_ad;
  assert v_ad is not null, 'admin deve poder criar anúncio na loja da plataforma';

  insert into public.ads (store_id, title, description, video_url, category, price, currency, status)
  values (v_store, 'Anúncio legado 089', 'Conteúdo antigo que deve ficar apenas para consulta.',
          'https://www.tiktok.com/@legado089/video/1234567890123456791', 'Comércio', 0, 'AOA', 'draft')
  returning id into v_legacy;

  perform set_config('request.jwt.claim.sub', v_owner::text, false);
  begin
    perform public.store_update_ad(
      v_legacy, 'Anúncio legado alterado', 'A loja não deve alterar o conteúdo legado.',
      'https://www.tiktok.com/@legado089/video/1234567890123456791', 'Comércio', 0, 'AOA');
    raise exception 'A loja comum não devia alterar o anúncio legado.';
  exception when others then
    if sqlerrm not like '%legado%' then
      raise;
    end if;
  end;
  perform public.store_set_ad_status(v_legacy, 'archived');
  assert (select status from public.ads where id = v_legacy) = 'archived', 'loja deve poder arquivar o anúncio legado';

  perform set_config('request.jwt.claim.sub', '', false);
  insert into public.ads (store_id, title, description, video_url, category, price, currency, status)
  values (v_house, 'Migração da plataforma', 'Conteúdo inserido pelo papel de serviço durante a migração.',
          'https://www.tiktok.com/@tiktokcashpay/video/1234567890123456790', 'Comércio', 0, 'AOA', 'draft')
  returning id into v_ad;
  assert v_ad is not null, 'papel de serviço deve poder inserir durante migrações';
end;
$$;

select 'TikTok CashPay 089 BANCO DE ANÚNCIOS: OK' as resultado;
