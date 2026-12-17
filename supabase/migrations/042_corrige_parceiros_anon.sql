-- TikTok CashPay — 042 — Leitura pública de parceiros sem executar is_staff como anon
-- A política anterior chamava is_staff(auth.uid()) também para anon. Como anon
-- não tem execute nessa função, a API devolvia 401 mesmo com a tabela vazia.
-- Separa a leitura pública da leitura administrativa.

drop policy if exists company_partners_public on public.company_partners;

drop policy if exists company_partners_public_read on public.company_partners;
create policy company_partners_public_read on public.company_partners
  for select to anon, authenticated using (is_active);

drop policy if exists company_partners_staff_read on public.company_partners;
create policy company_partners_staff_read on public.company_partners
  for select to authenticated using (public.is_staff(auth.uid()));
