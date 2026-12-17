-- TikTok CashPay — 041 — Loja marca pagamentos diretos a utilizadores
-- O lojista confirma que pagou uma obrigação de user_payout pelo IBAN do perfil.
-- A operação fica auditada e não cria lançamentos no razão da plataforma.

create or replace function public.store_mark_user_payment_paid(
  p_obligation_id uuid,
  p_reference text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_obligation public.store_financial_obligations;
begin
  select * into v_obligation
  from public.store_financial_obligations
  where id = p_obligation_id
  for update;

  if v_obligation.id is null then
    raise exception 'Pagamento não encontrado.' using errcode = 'P0001';
  end if;
  if v_obligation.kind <> 'user_payout' then
    raise exception 'Esta obrigação não é um pagamento a utilizador.' using errcode = 'P0001';
  end if;
  if not public.is_store_member(v_obligation.store_id, auth.uid()) then
    raise exception 'Sem permissão para esta loja.' using errcode = '42501';
  end if;
  if v_obligation.status = 'paid' then
    return;
  end if;
  if v_obligation.status not in ('pending', 'approved') then
    raise exception 'Este pagamento já não pode ser marcado como pago.' using errcode = 'P0001';
  end if;
  if length(trim(coalesce(p_reference, ''))) < 3 then
    raise exception 'Indique a referência do pagamento.' using errcode = 'P0001';
  end if;

  update public.store_financial_obligations
  set status = 'paid',
      paid_at = now(),
      payment_reference = trim(p_reference)
  where id = p_obligation_id;

  perform public.write_audit(
    'finance.user_payment_paid',
    'store_financial_obligations',
    p_obligation_id,
    trim(p_reference),
    jsonb_build_object('status', v_obligation.status),
    jsonb_build_object('status', 'paid', 'payment_reference', trim(p_reference))
  );
end;
$$;

grant execute on function public.store_mark_user_payment_paid(uuid, text) to authenticated;
