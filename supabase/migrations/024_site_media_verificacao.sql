-- TikTok CashPay — 024 — Conteúdo do site, uploads e verificação temporizada
-- A verificação é automática: 10 minutos para a conta e 5 minutos para o
-- perfil de anunciante. Não exige autorização manual de um administrador.

alter table public.profiles
  add column if not exists advertiser_verification_until timestamptz;

comment on column public.profiles.advertiser_verification_until is
  'Fim da verificação de anunciante. Definido quando a primeira loja é criada; 5 minutos.';

create table if not exists public.site_media (
  id uuid primary key default gen_random_uuid(),
  slot text not null check (slot in ('hero', 'carousel')),
  title text not null default '',
  subtitle text not null default '',
  image_url text not null,
  link_url text,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists site_media_slot_order_idx on public.site_media (slot, sort_order);

alter table public.site_media enable row level security;

drop policy if exists site_media_public_read on public.site_media;
create policy site_media_public_read on public.site_media
  for select to anon, authenticated
  using (is_active);

drop policy if exists site_media_admin_all on public.site_media;
create policy site_media_admin_all on public.site_media
  for all to authenticated
  using (public.has_role(auth.uid(), 'admin'))
  with check (public.has_role(auth.uid(), 'admin'));

grant select on public.site_media to anon, authenticated;
grant insert, update, delete on public.site_media to authenticated;

drop trigger if exists set_updated_at on public.site_media;
create trigger set_updated_at
  before update on public.site_media
  for each row execute function public.set_updated_at();

insert into public.site_media (id, slot, title, subtitle, image_url, link_url, sort_order, is_active)
values
  ('8f5e2b0a-1c1a-4c1f-9b0a-000000000001', 'hero',
   'Publicidade que faz a loja crescer.',
   'Lojas independentes, campanhas reais e distribuição com critério.',
   '/media/hero-market.jpg', '/mercado', 0, true),
  ('8f5e2b0a-1c1a-4c1f-9b0a-000000000002', 'carousel',
   'Uma montra, muitas histórias.',
   'Lojas que constroem clientes todos os dias.',
   '/media/carousel-storefront.jpg', '/lojas', 1, true),
  ('8f5e2b0a-1c1a-4c1f-9b0a-000000000003', 'carousel',
   'O pagamento também é parte da experiência.',
   'Confirmação clara, conta verificada e registo para auditoria.',
   '/media/carousel-payment.jpg', '/como-funciona', 2, true),
  ('8f5e2b0a-1c1a-4c1f-9b0a-000000000004', 'carousel',
   'Produto, pessoas e proximidade.',
   'A distribuição certa para quem já está pronto para comprar.',
   '/media/carousel-retail.jpg', '/mercado', 3, true)
on conflict (id) do nothing;

-- Upload público de imagens do site. A escrita fica reservada a administradores.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'site-media', 'site-media', true, 5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists site_media_storage_read on storage.objects;
create policy site_media_storage_read on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'site-media');

drop policy if exists site_media_storage_insert on storage.objects;
create policy site_media_storage_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'site-media' and public.has_role(auth.uid(), 'admin'));

drop policy if exists site_media_storage_update on storage.objects;
create policy site_media_storage_update on storage.objects
  for update to authenticated
  using (bucket_id = 'site-media' and public.has_role(auth.uid(), 'admin'))
  with check (bucket_id = 'site-media' and public.has_role(auth.uid(), 'admin'));

drop policy if exists site_media_storage_delete on storage.objects;
create policy site_media_storage_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'site-media' and public.has_role(auth.uid(), 'admin'));

-- Estado de verificação para a UI. A fonte de verdade são created_at e
-- advertiser_verification_until; o cliente apenas apresenta a contagem.
create or replace function public.account_verification_state()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'account_until', p.created_at + interval '10 minutes',
    'advertiser_until', p.advertiser_verification_until,
    'account_seconds', greatest(0, floor(extract(epoch from (p.created_at + interval '10 minutes' - now())))::int),
    'advertiser_seconds', greatest(0, floor(extract(epoch from (coalesce(p.advertiser_verification_until, now()) - now())))::int)
  )
  from public.profiles p
  where p.id = auth.uid();
$$;

grant execute on function public.account_verification_state() to authenticated;

-- Impede criar loja antes dos 10 minutos e inicia a verificação de anunciante.
create or replace function public.enforce_store_verification()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile public.profiles%rowtype;
  v_remaining int;
begin
  if auth.uid() is null then
    return new;
  end if;
  if public.has_role(auth.uid(), 'admin') or public.has_role(auth.uid(), 'finance') then
    return new;
  end if;

  select * into v_profile from public.profiles where id = new.owner_id;
  if not found then
    return new;
  end if;

  if now() < v_profile.created_at + interval '10 minutes' then
    v_remaining := ceil(extract(epoch from (v_profile.created_at + interval '10 minutes' - now())) / 60)::int;
    raise exception 'Conta em verificação interna. Faltam % minuto(s).', v_remaining
      using errcode = 'P0001';
  end if;

  update public.profiles
    set advertiser_verification_until = coalesce(advertiser_verification_until, now() + interval '5 minutes')
    where id = new.owner_id;

  return new;
end;
$$;

drop trigger if exists enforce_store_verification on public.stores;
create trigger enforce_store_verification
  before insert on public.stores
  for each row execute function public.enforce_store_verification();

-- Impede publicar anúncios antes dos 5 minutos de verificação de anunciante.
create or replace function public.enforce_ad_verification()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile public.profiles%rowtype;
  v_remaining int;
begin
  if auth.uid() is null then
    return new;
  end if;
  if public.has_role(auth.uid(), 'admin') or public.has_role(auth.uid(), 'moderator') then
    return new;
  end if;

  select * into v_profile from public.profiles where id = auth.uid();
  if not found then
    return new;
  end if;

  if v_profile.advertiser_verification_until is not null
     and now() < v_profile.advertiser_verification_until then
    v_remaining := ceil(extract(epoch from (v_profile.advertiser_verification_until - now())) / 60)::int;
    raise exception 'Perfil de anunciante em verificação. Faltam % minuto(s).', v_remaining
      using errcode = 'P0001';
  end if;

  if v_profile.advertiser_verification_until is null
     and now() < v_profile.created_at + interval '10 minutes' then
    v_remaining := ceil(extract(epoch from (v_profile.created_at + interval '10 minutes' - now())) / 60)::int;
    raise exception 'Conta em verificação interna. Faltam % minuto(s).', v_remaining
      using errcode = 'P0001';
  end if;

  return new;
end;
$$;

drop trigger if exists enforce_ad_verification on public.ads;
create trigger enforce_ad_verification
  before insert on public.ads
  for each row execute function public.enforce_ad_verification();

notify pgrst, 'reload schema';
