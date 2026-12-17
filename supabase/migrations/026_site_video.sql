-- TikTok CashPay — 026 — Vídeo do YouTube na página inicial
-- O administrador adiciona o link; o primeiro vídeo ativo é apresentado.

create table if not exists public.site_videos (
  id uuid primary key default gen_random_uuid(),
  youtube_url text not null check (youtube_url ~ '^https?://'),
  title text not null default '',
  subtitle text not null default '',
  sort_order integer not null default 0,
  is_active boolean not null default true,
  autoplay boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists site_videos_order_idx on public.site_videos (sort_order);

alter table public.site_videos enable row level security;

drop policy if exists site_videos_public_read on public.site_videos;
create policy site_videos_public_read on public.site_videos
  for select to anon, authenticated
  using (is_active);

drop policy if exists site_videos_admin_all on public.site_videos;
create policy site_videos_admin_all on public.site_videos
  for all to authenticated
  using (public.has_role(auth.uid(), 'admin'))
  with check (public.has_role(auth.uid(), 'admin'));

grant select on public.site_videos to anon, authenticated;
grant insert, update, delete on public.site_videos to authenticated;

drop trigger if exists set_updated_at on public.site_videos;
create trigger set_updated_at
  before update on public.site_videos
  for each row execute function public.set_updated_at();

notify pgrst, 'reload schema';
