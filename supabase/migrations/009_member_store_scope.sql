-- v_my_stores passa a listar apenas lojas onde o utilizador é proprietário ou membro.
-- Sem o filtro, a política stores_select_staff fazia a área de loja mostrar lojas alheias a contas de administração.

create or replace view public.v_my_stores
with (security_invoker = true)
as
select
  s.id,
  s.owner_id,
  p.full_name as owner_name,
  s.name,
  s.slug,
  s.description,
  s.country,
  s.status,
  s.ad_limit,
  s.created_at,
  (
    select count(*)
    from public.ads a
    where a.store_id = s.id and a.status = 'active'
  ) as active_ads
from public.stores s
join public.profiles p on p.id = s.owner_id
where s.owner_id = auth.uid()
   or exists (
     select 1 from public.store_members m
     where m.store_id = s.id and m.user_id = auth.uid()
   );
