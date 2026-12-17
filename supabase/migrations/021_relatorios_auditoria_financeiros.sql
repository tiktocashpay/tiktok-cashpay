-- TikTok CashPay — 021 — Relatórios e auditoria sem dados financeiros para moderadores

create or replace function public.admin_reports()
returns jsonb
language plpgsql
stable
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
    'stores', jsonb_build_object(
      'total', (select count(*) from public.stores),
      'active', (select count(*) from public.stores where status = 'active'),
      'pending', (select count(*) from public.stores where status in ('draft', 'payment_pending', 'under_review')),
      'suspended', (select count(*) from public.stores where status = 'suspended'),
      'rejected', (select count(*) from public.stores where status = 'rejected')
    ),
    'joins', jsonb_build_object(
      'confirmed_count', case when v_finance then
        (select count(*) from public.store_join_payments where status = 'confirmed') else 0 end,
      'confirmed_usd', case when v_finance then
        (select coalesce(sum(amount_usd), 0) from public.store_join_payments where status = 'confirmed') else 0 end,
      'pending_count', case when v_finance then
        (select count(*) from public.store_join_payments where status in ('initiated', 'proof_submitted', 'under_review')) else 0 end,
      'rejected_count', case when v_finance then
        (select count(*) from public.store_join_payments where status = 'rejected') else 0 end
    ),
    'ads', jsonb_build_object(
      'in_review', (select count(*) from public.ads where status in ('submitted', 'under_review')),
      'approved', (select count(*) from public.ads where status = 'approved'),
      'active', (select count(*) from public.ads where status = 'active'),
      'paused', (select count(*) from public.ads where status = 'paused'),
      'rejected', (select count(*) from public.ads where status = 'rejected')
    ),
    'distribution', jsonb_build_object(
      'starts_24h', (select count(*) from public.ad_distributions where event = 'start' and created_at > now() - interval '24 hours'),
      'completes_24h', (select count(*) from public.ad_distributions where event = 'complete' and created_at > now() - interval '24 hours'),
      'abandons_24h', (select count(*) from public.ad_distributions where event = 'abandon' and created_at > now() - interval '24 hours'),
      'complaints_24h', (select count(*) from public.ad_distributions where event = 'complaint' and created_at > now() - interval '24 hours'),
      'starts_7d', (select count(*) from public.ad_distributions where event = 'start' and created_at > now() - interval '7 days'),
      'avg_watched_seconds_24h', (select coalesce(round(avg(watched_seconds)), 0) from public.ad_distributions where created_at > now() - interval '24 hours')
    ),
    'payouts', jsonb_build_object(
      'verified', case when v_finance then
        (select count(*) from public.store_payout_accounts where status = 'verified') else 0 end,
      'pending', case when v_finance then
        (select count(*) from public.store_payout_accounts where status in ('submitted', 'under_review')) else 0 end
    )
  ) into v_result;

  return v_result;
end;
$$;

grant execute on function public.admin_reports() to authenticated;

create or replace function public.admin_audit_logs(p_limit integer default 200)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_finance boolean := public.can_finance(auth.uid());
begin
  if not public.is_staff(auth.uid()) then
    raise exception 'Acesso restrito à administração.' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', l.id, 'actor_name', l.actor_name, 'action', l.action, 'entity', l.entity,
      'entity_id', l.entity_id, 'reason', l.reason, 'before', l.before, 'after', l.after,
      'created_at', l.created_at
    ) order by l.created_at desc)
    from (
      select * from public.audit_logs
      where v_finance or (
        entity not in ('store_join_payments', 'platform_bank_accounts', 'store_payout_accounts')
        and action not like 'join_payment.%'
        and action not like 'bank_account.%'
        and action not like 'payout_account.%'
        and action not like 'subscription.renewed%'
      )
      order by created_at desc
      limit greatest(1, least(coalesce(p_limit, 200), 500))
    ) l
  ), '[]'::jsonb);
end;
$$;

grant execute on function public.admin_audit_logs(integer) to authenticated;
