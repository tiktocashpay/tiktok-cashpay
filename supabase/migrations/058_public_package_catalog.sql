-- Public package catalog: anon must be able to read active packages without
-- evaluating staff-only helpers such as can_finance().
drop policy if exists packages_select_public on public.ad_packages;
create policy packages_select_public on public.ad_packages
  for select to anon, authenticated
  using (is_active);
