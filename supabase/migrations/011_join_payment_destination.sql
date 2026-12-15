-- Remove contas bancárias de exemplo criadas pela migração 005.
-- Nenhuma transferência real deve ser dirigida a dados demonstrativos.
delete from public.platform_bank_accounts
where account_number in (
  '0040 0000 1234 5678 9012 3',
  '0006 0000 9876 5432 1011 2',
  'PT50 0033 0000 1234 5678 9012 3'
);

-- A fila de adesões passa a mostrar a conta de destino declarada,
-- necessária para comparar comprovativo e destino antes de confirmar.
create or replace function public.admin_join_payments()
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if not public.is_staff(auth.uid()) then
    raise exception 'Acesso restrito à administração.' using errcode = '42501';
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
