-- TikTok CashPay — 079 — Minimizar dados internos na conta de pagamento pública.
--
-- O checkout público precisa apenas dos dados para transferir. Não deve
-- receber IDs de revisão, notas internas nem timestamps de revisão.

create or replace function public.public_store_payment_account(p_store_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select to_jsonb(a) - 'reviewed_by' - 'review_reason' - 'reviewed_at'
  from public.store_payout_accounts a
  join public.stores s on s.id = a.store_id
  where a.store_id = p_store_id
    and a.status = 'verified'
    and s.status = 'active'
  limit 1;
$$;

revoke all on function public.public_store_payment_account(uuid) from public;
grant execute on function public.public_store_payment_account(uuid) to anon, authenticated;
