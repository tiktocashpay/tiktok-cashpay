-- TikTok CashPay — 016 — Dados financeiros apenas para admin/finance
-- Moderadores e suporte continuam a ver lojas e anúncios, mas não contas
-- bancárias, comprovativos de adesão ou contas de recepção.

drop policy if exists platform_bank_staff on public.platform_bank_accounts;
create policy platform_bank_finance on public.platform_bank_accounts
  for select to authenticated
  using (public.can_finance(auth.uid()));

drop policy if exists join_select_staff on public.store_join_payments;
create policy join_select_finance on public.store_join_payments
  for select to authenticated
  using (public.can_finance(auth.uid()));

drop policy if exists payout_select_staff on public.store_payout_accounts;
create policy payout_select_finance on public.store_payout_accounts
  for select to authenticated
  using (public.can_finance(auth.uid()));

create or replace function public.admin_join_payments()
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if not public.can_finance(auth.uid()) then
    raise exception 'Sem permissão financeira.' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', j.id, 'store_id', j.store_id, 'store_name', j.store_name,
      'requested_by', j.requested_by, 'amount_usd', j.amount_usd, 'currency', j.currency,
      'reference', j.reference, 'paid_on', j.paid_on, 'proof_path', j.proof_path,
      'bank_account_id', j.bank_account_id,
      'bank_name', b.bank_name, 'bank_account_number', b.account_number,
      'bank_holder', b.account_holder, 'bank_currency', b.currency,
      'status', j.status, 'review_reason', j.review_reason,
      'reviewed_by', j.reviewed_by_name, 'reviewed_at', j.reviewed_at, 'created_at', j.created_at
    ) order by j.created_at desc)
    from public.v_join_payments j
    left join public.platform_bank_accounts b on b.id = j.bank_account_id
  ), '[]'::jsonb);
end;
$function$;

revoke all on function public.admin_join_payments() from public;
grant execute on function public.admin_join_payments() to authenticated;
