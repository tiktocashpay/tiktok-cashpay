-- TikTok CashPay — 025 — Números públicos editáveis no painel
-- Estatísticas manuais apresentadas na página inicial. O administrador
-- atualiza os valores quando os dados mudarem.

create table if not exists public.site_stats (
  id uuid primary key default gen_random_uuid(),
  label_pt text not null check (char_length(trim(label_pt)) between 1 and 80),
  label_en text not null default '',
  label_fr text not null default '',
  value text not null check (char_length(trim(value)) between 1 and 40),
  suffix text not null default '',
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists site_stats_order_idx on public.site_stats (sort_order);

alter table public.site_stats enable row level security;

drop policy if exists site_stats_public_read on public.site_stats;
create policy site_stats_public_read on public.site_stats
  for select to anon, authenticated
  using (is_active);

drop policy if exists site_stats_admin_all on public.site_stats;
create policy site_stats_admin_all on public.site_stats
  for all to authenticated
  using (public.has_role(auth.uid(), 'admin'))
  with check (public.has_role(auth.uid(), 'admin'));

grant select on public.site_stats to anon, authenticated;
grant insert, update, delete on public.site_stats to authenticated;

drop trigger if exists set_updated_at on public.site_stats;
create trigger set_updated_at
  before update on public.site_stats
  for each row execute function public.set_updated_at();

insert into public.site_stats (id, label_pt, label_en, label_fr, value, suffix, sort_order, is_active)
select '8f5e2b0a-1c1a-4c1f-9b0a-000000000011', 'Lojas ativas', 'Active stores', 'Boutiques actives',
       count(*)::text, '', 1, true
from public.stores where status = 'active'
on conflict (id) do nothing;

insert into public.site_stats (id, label_pt, label_en, label_fr, value, suffix, sort_order, is_active)
select '8f5e2b0a-1c1a-4c1f-9b0a-000000000012', 'Anúncios ativos', 'Active ads', 'Annonces actives',
       count(*)::text, '', 2, true
from public.ads where status = 'active'
on conflict (id) do nothing;

insert into public.site_stats (id, label_pt, label_en, label_fr, value, suffix, sort_order, is_active)
values ('8f5e2b0a-1c1a-4c1f-9b0a-000000000013', 'Downloads', 'Downloads', 'Téléchargements', '0', '', 3, true)
on conflict (id) do nothing;

insert into public.site_stats (id, label_pt, label_en, label_fr, value, suffix, sort_order, is_active)
values ('8f5e2b0a-1c1a-4c1f-9b0a-000000000014', 'Assinatura de loja', 'Store subscription', 'Abonnement boutique', '25 USD', 'por semestre', 4, true)
on conflict (id) do nothing;

notify pgrst, 'reload schema';
