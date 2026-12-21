-- 127: a data de pagamento da declaração é validada no fuso de Angola.
-- Sem esta correção, entre 23:00 e 00:00 UTC o utilizador não conseguia
-- declarar o pagamento com a data local de hoje.

create or replace function public.submit_participation_declaration(
  p_purchase_id uuid,
  p_period_start date,
  p_period_end date,
  p_reference text,
  p_paid_on date,
  p_proof_path text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_purchase public.participation_purchases;
  v_finance public.finance_settings;
  v_days integer;
  v_total numeric;
  v_fee numeric;
  v_revision integer;
  v_declaration public.declaration_records;
  v_payment public.declaration_payments;
begin
  if v_uid is null then
    raise exception 'Sessão necessária.' using errcode = '42501';
  end if;
  select * into v_finance from public.finance_settings where id = 1;
  if not v_finance.declaration_enabled then
    raise exception 'A declaração está temporariamente indisponível.' using errcode = 'P0001';
  end if;

  select * into v_purchase
  from public.participation_purchases
  where id = p_purchase_id and user_id = v_uid
  for update;
  if v_purchase.id is null then
    raise exception 'Compra de participação não encontrada.' using errcode = 'P0001';
  end if;
  if v_purchase.status <> 'active' then
    raise exception 'A compra não está ativa.' using errcode = 'P0001';
  end if;
  if v_purchase.return_accrued < v_purchase.threshold_amount then
    raise exception 'A declaração ainda não é obrigatória para esta compra.' using errcode = 'P0001';
  end if;

  v_days := coalesce(v_finance.declaration_period_days, 7);
  if p_period_start is null or p_period_end is null
     or p_period_end <> p_period_start + (v_days - 1) then
    raise exception 'O período tem de ter exatamente % dias.', v_days using errcode = 'P0001';
  end if;
  if p_period_end > (now() at time zone 'Africa/Luanda')::date then
    raise exception 'O período não pode terminar no futuro.' using errcode = 'P0001';
  end if;
  if length(trim(coalesce(p_reference, ''))) < 4 then
    raise exception 'Indique a referência do pagamento.' using errcode = 'P0001';
  end if;
  if p_paid_on is null or p_paid_on > (now() at time zone 'Africa/Luanda')::date then
    raise exception 'Indique uma data de pagamento válida.' using errcode = 'P0001';
  end if;
  if coalesce(trim(p_proof_path), '') = '' then
    raise exception 'Anexe o comprovativo.' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.declaration_records
    where purchase_id = p_purchase_id and period_start = p_period_start
      and status in ('payment_pending', 'completed')
  ) then
    raise exception 'Já existe uma declaração para este período.' using errcode = 'P0001';
  end if;

  v_total := public._participation_weekly_total(v_uid, v_purchase.local_currency, p_period_start, p_period_end);
  if v_total <= 0 then
    raise exception 'Não há transações aprovadas neste período.' using errcode = 'P0001';
  end if;
  v_fee := round(v_total * v_purchase.declaration_fee_pct / 100, 2);
  v_revision := coalesce((
    select max(revision) from public.declaration_records
    where purchase_id = p_purchase_id and period_start = p_period_start
  ), 0) + 1;

  insert into public.declaration_records
    (purchase_id, user_id, period_start, period_end, revision, transactions_total,
     fee_pct, fee_amount, currency, status, snapshot)
  values
    (p_purchase_id, v_uid, p_period_start, p_period_end, v_revision, v_total,
     v_purchase.declaration_fee_pct, v_fee, v_purchase.local_currency, 'payment_pending',
     jsonb_build_object(
       'period_start', p_period_start,
       'period_end', p_period_end,
       'weekly_total', v_total,
       'fee_pct', v_purchase.declaration_fee_pct,
       'fee_amount', v_fee,
       'earnings', coalesce((
         select jsonb_agg(jsonb_build_object(
           'id', e.id, 'amount', e.amount, 'currency', e.currency,
           'source_type', e.source_type, 'description', e.description,
           'created_at', e.created_at
         ) order by e.created_at)
         from public.user_earnings e
         where e.user_id = v_uid
           and e.currency = v_purchase.local_currency
           and e.status = 'approved'
           and (e.created_at at time zone 'Africa/Luanda')::date between p_period_start and p_period_end
       ), '[]'::jsonb)
     ))
  returning * into v_declaration;

  insert into public.declaration_payments
    (declaration_id, user_id, amount, currency, method, reference, paid_on, proof_path, status)
  values
    (v_declaration.id, v_uid, v_fee, v_purchase.local_currency, 'transfer',
     trim(p_reference), p_paid_on, trim(p_proof_path), 'submitted')
  returning * into v_payment;

  update public.declaration_records set payment_id = v_payment.id where id = v_declaration.id;
  v_declaration.payment_id := v_payment.id;

  perform public.write_audit(
    'declaration.submitted', 'declaration_records', v_declaration.id,
    trim(p_reference), null,
    jsonb_build_object('purchase_id', p_purchase_id, 'period_start', p_period_start,
      'period_end', p_period_end, 'transactions_total', v_total, 'fee_amount', v_fee)
  );

  return to_jsonb(v_declaration) || jsonb_build_object('payment', to_jsonb(v_payment));
end;
$$;

revoke all on function public.submit_participation_declaration(uuid, date, date, text, date, text) from public;
grant execute on function public.submit_participation_declaration(uuid, date, date, text, date, text) to authenticated;

notify pgrst, 'reload schema';
