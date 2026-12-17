-- TikTok CashPay — 019 — Resumo sem dados financeiros para perfis não financeiros

create or replace function public.admin_overview()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_finance boolean := public.can_finance(auth.uid());
  v_result jsonb;
begin
  if not public.is_staff(auth.uid()) then
    raise exception 'Acesso restrito à administração.' using errcode = '42501';
  end if;

  select jsonb_build_object(
    'pending_stores', (select count(*) from public.stores where status in ('payment_pending', 'under_review')),
    'pending_payments', case when v_finance then
      (select count(*) from public.store_join_payments where status in ('proof_submitted', 'under_review'))
      else 0 end,
    'ads_in_review', (select count(*) from public.ads where status in ('submitted', 'under_review')),
    'active_stores', (select count(*) from public.stores where status = 'active'),
    'active_ads', (select count(*) from public.ads where status = 'active'),
    'open_complaints', (select coalesce(sum(complaints), 0) from public.ad_metrics),
    'join_confirmed_usd', case when v_finance then
      (select coalesce(sum(amount_usd), 0) from public.store_join_payments where status = 'confirmed')
      else 0 end,
    'distributions_24h', (select count(*) from public.ad_distributions where created_at > now() - interval '24 hours')
  ) into v_result;

  return v_result;
end;
$$;

grant execute on function public.admin_overview() to authenticated;
