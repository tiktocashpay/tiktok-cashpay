-- TikTok CashPay — teste de separação de papéis (executar depois de 999_smoke.sql)

\set ON_ERROR_STOP on

insert into auth.users (id, email, raw_user_meta_data) values
  ('66666666-6666-6666-6666-666666666666', 'support@test.ao', '{"full_name":"Support Teste","country":"Angola"}')
on conflict (id) do nothing;

update public.profiles
set created_at = now() - interval '20 minutes'
where id = '66666666-6666-6666-6666-666666666666';

insert into public.user_roles (user_id, role)
values ('66666666-6666-6666-6666-666666666666', 'support')
on conflict do nothing;

-- Financeiro não consulta a fila de moderação.
select set_config('request.jwt.claim.sub', '44444444-4444-4444-4444-444444444444', false);
do $$
begin
  perform public.admin_moderation_queue();
  assert false, 'financeiro não devia consultar a fila de moderação';
exception when sqlstate '42501' then
  null;
end
$$;

-- Suporte consulta, mas não decide.
select set_config('request.jwt.claim.sub', '66666666-6666-6666-6666-666666666666', false);
do $$
begin
  perform public.admin_moderation_queue();
exception when others then
  assert false, 'suporte devia consultar a fila de moderação';
end
$$;

do $$
begin
  perform public.admin_review_ad('00000000-0000-0000-0000-000000000000', 'approved', 'Tentativa de suporte.');
  assert false, 'suporte não devia decidir moderação';
exception when sqlstate '42501' then
  null;
end
$$;

do $$
begin
  perform public.admin_join_payments();
  assert false, 'suporte não devia ver pagamentos financeiros';
exception when sqlstate '42501' then
  null;
end
$$;

do $$
begin
  perform public.admin_staff();
  assert false, 'suporte não devia listar acessos';
exception when sqlstate '42501' then
  null;
end
$$;

-- Moderador decide moderação, mas não gere finanças nem lojas.
select set_config('request.jwt.claim.sub', '55555555-5555-5555-5555-555555555555', false);
do $$
begin
  perform public.admin_review_ad('00000000-0000-0000-0000-000000000000', 'approved', 'Anúncio inexistente.');
  assert false, 'moderador devia chegar à validação do anúncio';
exception when sqlstate 'P0001' then
  null;
end
$$;

do $$
begin
  perform public.admin_join_payments();
  assert false, 'moderador não devia ver pagamentos';
exception when sqlstate '42501' then
  null;
end
$$;

do $$
begin
  perform public.admin_save_distribution_rules('{"house_share_pct": 60}'::jsonb);
  assert false, 'moderador não devia alterar distribuição';
exception when sqlstate '42501' then
  null;
end
$$;

-- Financeiro mantém os módulos financeiros e não altera lojas.
select set_config('request.jwt.claim.sub', '44444444-4444-4444-4444-444444444444', false);
do $$
declare
  v_reports jsonb;
begin
  perform public.admin_join_payments();
  v_reports := public.admin_reports();
  assert (v_reports #>> '{joins,confirmed_count}')::int >= 1, 'financeiro vê pagamentos confirmados';
end
$$;

do $$
declare
  v_store_id uuid;
begin
  select id into v_store_id from public.stores where name = 'Loja Teste' limit 1;
  assert v_store_id is not null, 'loja de teste existente';
  perform public.admin_set_store_status(v_store_id, 'suspended', 'Tentativa financeira.');
  assert false, 'financeiro não devia suspender lojas';
exception when sqlstate '42501' then
  null;
end
$$;

-- Suporte vê relatórios sem valores financeiros.
select set_config('request.jwt.claim.sub', '66666666-6666-6666-6666-666666666666', false);
do $$
declare
  v_reports jsonb;
begin
  v_reports := public.admin_reports();
  assert (v_reports #>> '{joins,confirmed_count}')::int = 0, 'suporte não vê pagamentos confirmados';
  assert (v_reports #>> '{payouts,verified}')::int = 0, 'suporte não vê contas de recepção';
end
$$;

select 'TikTok CashPay 035 PAPÉIS: OK' as resultado;
