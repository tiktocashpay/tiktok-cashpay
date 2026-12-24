-- 146: um anúncio externo declarado como pago não pode ser aprovado antes de
-- o gestor confirmar o recebimento.
\set ON_ERROR_STOP on

begin;

select set_config('request.jwt.claims', '{"aal":"aal2"}', false);

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
values
  ('00000000-0000-0000-0000-000000146001', 'manager146@example.test', now(),
   '{"full_name":"Manager 146","country":"Angola","currency":"AOA","terms_accepted":true,"age_confirmed":true}'::jsonb),
  ('00000000-0000-0000-0000-000000146002', 'admin146@example.test', now(),
   '{"full_name":"Admin 146","country":"Angola","currency":"AOA","terms_accepted":true,"age_confirmed":true}'::jsonb)
on conflict (id) do nothing;

insert into public.user_roles (user_id, role)
values ('00000000-0000-0000-0000-000000146002', 'admin')
on conflict do nothing;

update public.profiles
set created_at = now() - interval '11 minutes',
    terms_accepted_at = now(),
    age_confirmed_at = now()
where id::text like '00000000-0000-0000-0000-000000146%';

insert into public.stores
  (id, owner_id, name, slug, description, country, status, ad_limit, daily_start_cap, subscription_amount_usd)
values
  ('00000000-0000-0000-0000-0000000146a1', '00000000-0000-0000-0000-000000146001',
   'Loja 146', 'loja-146', 'Loja do teste de publicidade externa.', 'Angola', 'active', 100, 1000, 25)
on conflict (id) do nothing;

insert into public.store_members (store_id, user_id, role)
values ('00000000-0000-0000-0000-0000000146a1', '00000000-0000-0000-0000-000000146001', 'owner')
on conflict do nothing;

insert into public.ads
  (id, store_id, title, description, video_url, category, price, currency, status, is_external)
values
  ('00000000-0000-0000-0000-0000000146b1', '00000000-0000-0000-0000-0000000146a1',
   'Anúncio externo 146', 'Anúncio externo para testar a aprovação.', 'https://youtu.be/aqz-KE-bpKQ',
   'Tecnologia', 1000, 'AOA', 'submitted', true);

insert into public.external_ad_requests
  (id, manager_store_id, manager_id, company_name, contact_name, contact_email,
   video_url, company_description, products_description, benefits, location,
   amount, currency, status, payment_status, ad_status, ad_id, proof_path)
values
  ('00000000-0000-0000-0000-0000000146c1', '00000000-0000-0000-0000-0000000146a1',
   '00000000-0000-0000-0000-000000146001', 'Empresa 146', 'Contacto 146',
   'contacto146@example.test', 'https://youtu.be/aqz-KE-bpKQ', 'Empresa de teste.',
   'Produto de teste.', 'Benefício de teste.', 'Luanda', 100, 'AOA', 'submitted',
   'declared', 'pending', '00000000-0000-0000-0000-0000000146b1',
   '00000000-0000-0000-0000-000000146001/comprovativo-146.pdf');

insert into storage.objects (bucket_id, name)
values ('external-ad-proofs', '00000000-0000-0000-0000-000000146001/comprovativo-146.pdf');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000146002', false);

do $$
declare
  v_blocked boolean := false;
begin
  begin
    perform public.admin_review_external_ad(
      '00000000-0000-0000-0000-0000000146c1', 'approved', 'Aprovado no teste 146');
  exception when others then
    v_blocked := true;
  end;
  if not v_blocked then
    raise exception 'anúncio com pagamento apenas declarado foi aprovado';
  end if;
end $$;

update public.external_ad_requests
set payment_status = 'confirmed',
    manager_confirmed_at = now()
where id = '00000000-0000-0000-0000-0000000146c1';

select public.admin_review_external_ad(
  '00000000-0000-0000-0000-0000000146c1', 'approved', 'Pagamento confirmado no teste 146');

do $$
begin
  assert (select status from public.ads where id = '00000000-0000-0000-0000-0000000146b1') = 'active',
    'o anúncio externo não ficou ativo';
  assert (select ad_status from public.external_ad_requests where id = '00000000-0000-0000-0000-0000000146c1') = 'approved',
    'o pedido externo não ficou aprovado';
end $$;

rollback;

select 'TikTok CashPay 146 PUBLICIDADE EXTERNA: OK' as resultado;
