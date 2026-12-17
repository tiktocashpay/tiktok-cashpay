-- TikTok CashPay — 033 — Reconciliação das obrigações das lojas
-- Quando uma obrigação de taxa da plataforma é paga, o valor entra na reserva
-- e limpa o valor reconhecido como receivable em platform_profit.

create or replace function public.admin_set_store_obligation_status(
  p_id uuid,
  p_status text,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_obligation public.store_financial_obligations;
begin
  if not public.can_finance(auth.uid()) then
    raise exception 'Sem permissão financeira.' using errcode = '42501';
  end if;
  if p_status not in ('pending', 'approved', 'paid', 'cancelled') then
    raise exception 'Estado inválido.' using errcode = 'P0001';
  end if;
  if length(trim(coalesce(p_reason, ''))) < 3 then
    raise exception 'Indique o motivo da alteração.' using errcode = 'P0001';
  end if;

  select * into v_obligation
  from public.store_financial_obligations
  where id = p_id
  for update;
  if v_obligation.id is null then
    raise exception 'Obrigação não encontrada.' using errcode = 'P0001';
  end if;
  if p_status = 'approved' and v_obligation.status <> 'pending' then
    raise exception 'Só uma obrigação pendente pode ser aprovada.' using errcode = 'P0001';
  end if;
  if p_status = 'paid' and v_obligation.status not in ('approved', 'paid') then
    raise exception 'A obrigação tem de ser aprovada antes de ser paga.' using errcode = 'P0001';
  end if;
  if p_status = 'cancelled' and v_obligation.status not in ('pending', 'approved') then
    raise exception 'Só uma obrigação pendente ou aprovada pode ser cancelada.' using errcode = 'P0001';
  end if;

  if p_status = 'paid' and v_obligation.status <> 'paid' and v_obligation.kind = 'platform_fee' then
    perform public._post_financial_transaction(
      'obligation_paid',
      'store_financial_obligations',
      v_obligation.id,
      'Pagamento de taxa da plataforma',
      v_obligation.currency,
      'obligation_paid:' || v_obligation.id::text,
      'payment_reserve',
      'platform_profit',
      v_obligation.amount
    );
  end if;

  update public.store_financial_obligations
  set status = p_status,
      approved_by = case when p_status = 'approved' then auth.uid() else approved_by end,
      paid_at = case when p_status = 'paid' then now() else paid_at end,
      payment_reference = case when p_status = 'paid' then trim(p_reason) else payment_reference end
  where id = p_id;

  perform public.write_audit(
    'finance.obligation_' || p_status,
    'store_financial_obligations',
    p_id,
    trim(p_reason),
    jsonb_build_object('status', v_obligation.status),
    jsonb_build_object('status', p_status, 'payment_reference', case when p_status = 'paid' then trim(p_reason) end)
  );
end;
$$;

grant execute on function public.admin_set_store_obligation_status(uuid, text, text) to authenticated;
