-- TikTok CashPay — teste do módulo de publicidade externa (migrações 043–045).

\set ON_ERROR_STOP on

insert into auth.users (id, email, raw_user_meta_data) values
  ('a0430000-0000-0000-0000-000000000001', 'manager043@test.ao', '{"full_name":"Gestor 043","country":"Angola"}'),
  ('a0430000-0000-0000-0000-000000000002', 'admin043@test.ao', '{"full_name":"Admin 043","country":"Angola"}')
on conflict (id) do nothing;

update public.profiles
set created_at = now() - interval '20 minutes'
where id in (
  'a0430000-0000-0000-0000-000000000001',
  'a0430000-0000-0000-0000-000000000002'
);

update public.profiles set currency = 'AOA'
where id in ('a0430000-0000-0000-0000-000000000001', 'a0430000-0000-0000-0000-000000000002');

insert into public.user_roles (user_id, role)
values ('a0430000-0000-0000-0000-000000000002', 'admin')
on conflict do nothing;

insert into public.stores
  (id, owner_id, name, slug, description, country, status, ad_limit, plan_code, daily_start_cap, subscription_expires_at)
values
  ('a0430000-1000-0000-0000-000000000001', 'a0430000-0000-0000-0000-000000000001',
   'Loja 043', 'loja-043', 'Loja de teste da publicidade externa.', 'Angola', 'active', 5, 'plano_2', 50,
   now() + interval '30 days')
on conflict (id) do nothing;

do $$
declare
  v_manager uuid := 'a0430000-0000-0000-0000-000000000001';
  v_admin uuid := 'a0430000-0000-0000-0000-000000000002';
  v_store uuid := 'a0430000-1000-0000-0000-000000000001';
  v_settings jsonb;
  v_method jsonb;
  v_created jsonb;
  v_request uuid;
  v_token uuid;
  v_method_id uuid;
  v_path text;
  v_next jsonb;
  v_ad_id uuid;
  v_status text;
  v_payment text;
  v_i integer;
begin
  perform set_config('request.jwt.claim.sub', v_manager::text, false);

  v_settings := public.save_external_manager_settings(jsonb_build_object(
    'store_id', v_store,
    'headline', 'Divulgue a sua empresa',
    'description', 'Alcance clientes na TikTok CashPay com revisão de conteúdo.',
    'benefits', jsonb_build_array('Site e aplicação', 'Zonas estratégicas'),
    'price_amount', 15000,
    'currency', 'AOA',
    'payment_instructions', 'Envie o comprovativo após a transferência.',
    'is_active', true
  ));
  assert v_settings ->> 'headline' = 'Divulgue a sua empresa', 'configuração do gestor';

  v_method := public.save_external_payout_method(jsonb_build_object(
    'store_id', v_store,
    'method', 'bank_transfer',
    'label', 'Transferência BAI',
    'account_holder', 'Gestor 043',
    'account_number', 'AO06000000000000000000001',
    'bank_name', 'BAI',
    'country', 'Angola',
    'currency', 'AOA',
    'is_default', true
  ));
  v_method_id := (v_method ->> 'id')::uuid;
  assert v_method_id is not null, 'método de recebimento criado';

  perform set_config('request.jwt.claim.sub', '', false);
  assert (public.public_external_manager('loja-043') ->> 'available')::boolean, 'portal disponível';

  v_created := public.create_external_ad_request(
    'loja-043', 'Empresa Externa Lda', 'Ana Silva', 'ana@empresa.example', '+244 900 000 000',
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'Empresa de serviços digitais em Luanda.',
    'Gestão de redes sociais e produção de vídeo.', 'Mais visibilidade e contacto direto.',
    'Luanda, Angola', 'Publicar durante a campanha de dezembro.'
  );
  v_request := (v_created ->> 'request_id')::uuid;
  v_token := (v_created ->> 'public_token')::uuid;
  assert (v_created ->> 'amount')::numeric = 15000, 'preço do pedido';

  v_path := v_request::text || '/' || v_token::text || '/comprovativo.pdf';
  insert into storage.objects (bucket_id, name, owner)
  values ('external-ad-proofs', v_path, v_manager);

  perform public.submit_external_ad_payment(
    v_request, v_token, v_method_id, 'TRX-EXT-043', current_date, v_path
  );

  select status, payment_status into v_status, v_payment
  from public.external_ad_requests where id = v_request;
  assert v_status = 'submitted', 'pedido submetido';
  assert v_payment = 'declared', 'pagamento declarado';

  perform set_config('request.jwt.claim.sub', v_manager::text, false);
  perform public.manager_review_external_payment(v_request, 'confirmed', 'Recebido na conta BAI.');

  perform set_config('request.jwt.claim.sub', v_admin::text, false);
  perform public.admin_review_external_ad(v_request, 'approved', 'Conteúdo validado.');

  select ad_status, payment_status into v_status, v_payment
  from public.external_ad_requests where id = v_request;
  assert v_status = 'approved', 'pedido aprovado';
  assert v_payment = 'confirmed', 'pagamento confirmado';

  select id into v_ad_id from public.ads
  where external_request_id = v_request and is_external;
  assert v_ad_id is not null, 'anúncio externo criado';

  perform set_config('request.jwt.claim.sub', '', false);
  -- Isola o teste: pacotes de testes anteriores não devem competir com o externo.
  update public.package_purchases set views_remaining = 0 where views_remaining > 0;
  v_next := public.next_ad('viewer-ext-043');
  assert (v_next -> 'ad' ->> 'id')::uuid = v_ad_id, 'distribuição prioriza anúncio externo';
  assert (v_next -> 'ad' ->> 'is_external')::boolean, 'anúncio marcado como externo';

  -- Rejeição do comprovativo liberta o limite do plano.
  perform set_config('request.jwt.claim.sub', v_admin::text, false);
  perform public.admin_save_external_plan_limits('plano_2', 2, false);
  perform set_config('request.jwt.claim.sub', '', false);

  v_created := public.create_external_ad_request(
    'loja-043', 'Empresa Dois Lda', 'Bruno Silva', 'bruno@empresa.example', '+244 900 000 001',
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'Empresa de logística em Luanda.',
    'Transporte e armazenagem de mercadoria.', 'Cobertura nacional e entrega rápida.',
    'Luanda, Angola', ''
  );
  v_request := (v_created ->> 'request_id')::uuid;
  v_token := (v_created ->> 'public_token')::uuid;
  v_path := v_request::text || '/' || v_token::text || '/comprovativo.pdf';
  insert into storage.objects (bucket_id, name, owner)
  values ('external-ad-proofs', v_path, v_manager);
  perform public.submit_external_ad_payment(
    v_request, v_token, v_method_id, 'TRX-EXT-043-2', current_date, v_path
  );

  perform set_config('request.jwt.claim.sub', v_manager::text, false);
  perform public.manager_review_external_payment(v_request, 'rejected', 'Comprovativo ilegível.');

  select ad_status, payment_status into v_status, v_payment
  from public.external_ad_requests where id = v_request;
  assert v_status = 'rejected', 'pedido rejeitado pelo gestor';
  assert v_payment = 'rejected', 'pagamento rejeitado';

  perform set_config('request.jwt.claim.sub', '', false);
  v_created := public.create_external_ad_request(
    'loja-043', 'Empresa Três Lda', 'Carla Silva', 'carla@empresa.example', '+244 900 000 002',
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'Empresa de formação profissional.',
    'Cursos presenciais e online para empresas.', 'Formadores certificados.',
    'Luanda, Angola', ''
  );
  assert v_created ->> 'request_id' is not null, 'novo pedido após rejeição';

  -- Limite de rascunhos por email (3 em 24 horas).
  perform set_config('request.jwt.claim.sub', v_admin::text, false);
  perform public.admin_save_external_plan_limits('plano_2', 10, false);
  perform set_config('request.jwt.claim.sub', '', false);

  for v_i in 1..3 loop
    v_created := public.create_external_ad_request(
      'loja-043', 'Empresa Draft ' || v_i, 'Contacto Draft', 'draft043@empresa.example', '',
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'Empresa de testes de rascunho.',
      'Serviços de teste para o portal.', 'Validação do limite.',
      'Luanda, Angola', ''
    );
  end loop;

  begin
    perform public.create_external_ad_request(
      'loja-043', 'Empresa Draft 4', 'Contacto Draft', 'draft043@empresa.example', '',
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'Empresa de testes de rascunho.',
      'Serviços de teste para o portal.', 'Validação do limite.',
      'Luanda, Angola', ''
    );
    raise exception 'O quarto rascunho devia ser bloqueado.';
  exception when others then
    if sqlerrm not like '%demasiados pedidos em aberto para este email%' then
      raise;
    end if;
  end;
end
$$;

select 'TikTok CashPay 043 PUBLICIDADE EXTERNA: OK' as resultado;
