-- 128: next_ad não entrega acima do saldo nem do limite diário da loja.
\set ON_ERROR_STOP on

begin;

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
values
  ('00000000-0000-0000-0000-000000012801', 'qa-atomic-128@example.test', now(),
   '{"full_name":"QA Atomic 128","country":"Angola","currency":"AOA","terms_accepted":true,"age_confirmed":true}'::jsonb)
on conflict (id) do nothing;

insert into public.stores
  (id, owner_id, name, slug, description, country, status, ad_limit, daily_start_cap, plan_code, is_house)
values
  ('00000000-0000-0000-0000-0000000128a1', '00000000-0000-0000-0000-000000012801',
   'QA Atomic 128', 'qa-atomic-128', 'Loja de teste da reserva atómica.', 'Angola', 'active',
   10, 100, 'plano_3', false);

insert into public.ads
  (id, store_id, title, description, video_url, category, price, currency, status)
values
  ('00000000-0000-0000-0000-0000000128b1', '00000000-0000-0000-0000-0000000128a1',
   'QA Atomic 128', 'Anúncio de teste da reserva atómica.', 'https://youtu.be/aqz-KE-bpKQ',
   'Tecnologia', 1000, 'AOA', 'active');

-- Isola o teste de outros anúncios criados pelo smoke; o rollback restaura.
update public.ads set status = 'archived' where id <> '00000000-0000-0000-0000-0000000128b1';

insert into public.package_purchases
  (buyer_id, store_id, package_id, ad_id, buyer_name, store_name, store_slug,
   package_name, package_code, amount, currency, status, views_total, views_remaining,
   duration_days, starts_at, expires_at)
select
  '00000000-0000-0000-0000-000000012801',
  '00000000-0000-0000-0000-0000000128a1',
  p.id, '00000000-0000-0000-0000-0000000128b1',
  'QA Atomic 128', 'QA Atomic 128', 'qa-atomic-128',
  p.name, p.code, 1000, 'AOA', 'confirmed', 10, 1, 7,
  now() - interval '1 hour', now() + interval '7 days'
from public.ad_packages p
where p.code = 'basic';

do $$
declare
  v_first jsonb;
  v_second jsonb;
  v_remaining integer;
  v_count integer;
begin
  v_first := public.next_ad('qa-atomic-viewer-1');
  if v_first -> 'ad' ->> 'id' is distinct from '00000000-0000-0000-0000-0000000128b1' then
    raise exception 'o primeiro pedido não escolheu o anúncio de teste: %', v_first;
  end if;

  v_second := public.next_ad('qa-atomic-viewer-2');
  if jsonb_typeof(v_second -> 'ad') <> 'null' then
    raise exception 'o segundo pedido entregou inventário já esgotado: %', v_second;
  end if;

  select views_remaining into v_remaining
  from public.package_purchases
  where ad_id = '00000000-0000-0000-0000-0000000128b1';

  select count(*) into v_count
  from public.ad_distributions
  where package_purchase_id = (
    select id from public.package_purchases
    where ad_id = '00000000-0000-0000-0000-0000000128b1'
  );

  if v_remaining <> 0 or v_count <> 1 then
    raise exception 'saldo ou distribuições inconsistentes: remaining=%, count=%', v_remaining, v_count;
  end if;
end $$;

-- Repõe o saldo e testa o limite diário da loja com dois espectadores.
update public.package_purchases
set views_remaining = 10
where ad_id = '00000000-0000-0000-0000-0000000128b1';

delete from public.ad_distributions
where store_id = '00000000-0000-0000-0000-0000000128a1';

update public.stores
set daily_start_cap = 1
where id = '00000000-0000-0000-0000-0000000128a1';

do $$
declare
  v_first jsonb;
  v_second jsonb;
  v_count integer;
begin
  v_first := public.next_ad('qa-atomic-viewer-3');
  if v_first -> 'ad' ->> 'id' is distinct from '00000000-0000-0000-0000-0000000128b1' then
    raise exception 'o pedido dentro do limite diário falhou: %', v_first;
  end if;

  v_second := public.next_ad('qa-atomic-viewer-4');
  if jsonb_typeof(v_second -> 'ad') <> 'null' then
    raise exception 'o limite diário da loja foi ultrapassado: %', v_second;
  end if;

  select count(*) into v_count
  from public.ad_distributions
  where store_id = '00000000-0000-0000-0000-0000000128a1'
    and event = 'start';

  if v_count <> 1 then
    raise exception 'o limite diário devia produzir uma distribuição, obteve %', v_count;
  end if;
end $$;

rollback;
