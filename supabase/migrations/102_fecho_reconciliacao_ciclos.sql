-- 102: fecho e reconciliação dos ciclos de pagamento das lojas.
-- Um relatório aprovado só é fechado quando os totais batem com os itens,
-- todas as obrigações estão pagas e não existe valor em falta. O fecho guarda
-- um retrato do ciclo e da reserva para auditoria.

create table if not exists public.store_payment_cycle_closures (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null unique references public.store_payment_reports (id) on delete restrict,
  store_id uuid not null references public.stores (id) on delete restrict,
  period_start date not null,
  period_end date not null,
  currency text not null,
  total_due numeric(14, 2) not null check (total_due >= 0),
  total_paid numeric(14, 2) not null check (total_paid >= 0),
  items_count integer not null check (items_count >= 0),
  reserve_balance_usd numeric(14, 2) not null default 0,
  notes text not null default '',
  reconciled_by uuid references public.profiles (id) on delete set null,
  reconciled_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists store_payment_cycle_closures_store_idx
  on public.store_payment_cycle_closures (store_id, reconciled_at desc);

alter table public.store_payment_cycle_closures enable row level security;

drop policy if exists store_payment_cycle_closures_select on public.store_payment_cycle_closures;
create policy store_payment_cycle_closures_select on public.store_payment_cycle_closures
  for select to authenticated
  using (public.is_store_member(store_id, auth.uid()) or public.is_staff(auth.uid()));

revoke insert, update, delete on public.store_payment_cycle_closures from anon, authenticated;
grant select on public.store_payment_cycle_closures to authenticated;

create or replace function public.admin_reconcile_store_payment_report(
  p_id uuid,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_report public.store_payment_reports;
  v_items_count integer;
  v_items_due numeric;
  v_items_paid numeric;
  v_reserve numeric;
  v_closure public.store_payment_cycle_closures;
  v_actor_name text;
begin
  if not public.can_finance(auth.uid()) then
    raise exception 'Sem permissão financeira.' using errcode = '42501';
  end if;
  if length(trim(coalesce(p_reason, ''))) < 3 or length(trim(p_reason)) > 240 then
    raise exception 'Indique um motivo válido para o fecho.' using errcode = 'P0001';
  end if;

  select * into v_report from public.store_payment_reports where id = p_id for update;
  if v_report.id is null then
    raise exception 'Relatório não encontrado.' using errcode = 'P0001';
  end if;
  if v_report.status <> 'approved' then
    raise exception 'Só um relatório aprovado pode fechar o ciclo.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.store_payment_cycle_closures where report_id = p_id) then
    raise exception 'Este ciclo já foi fechado.' using errcode = 'P0001';
  end if;
  if v_report.total_paid < v_report.total_due - 0.005 then
    raise exception 'Ainda existe valor em falta neste ciclo.' using errcode = 'P0001';
  end if;

  select count(*), coalesce(sum(amount_due), 0), coalesce(sum(amount_paid), 0)
  into v_items_count, v_items_due, v_items_paid
  from public.store_payment_report_items
  where report_id = p_id;

  if v_items_count <> v_report.items_count
     or abs(v_items_due - v_report.total_due) > 0.01
     or abs(v_items_paid - v_report.total_paid) > 0.01 then
    raise exception 'Os totais do relatório não batem com os itens. Corrija antes de fechar.' using errcode = 'P0001';
  end if;

  if exists (
    select 1
    from public.store_payment_report_items i
    join public.store_financial_obligations o on o.id = i.obligation_id
    where i.report_id = p_id
      and (o.status <> 'paid' or abs(o.amount - i.amount_due) > 0.01)
  ) then
    raise exception 'Existem obrigações por pagar ou com valor divergente.' using errcode = 'P0001';
  end if;

  select coalesce(public._account_balance(a.id), 0)
  into v_reserve
  from public.financial_accounts a
  where a.code = 'payment_reserve' and a.currency = 'USD' and a.is_active
  limit 1;

  insert into public.store_payment_cycle_closures
    (report_id, store_id, period_start, period_end, currency, total_due,
     total_paid, items_count, reserve_balance_usd, notes, reconciled_by)
  values
    (v_report.id, v_report.store_id, v_report.period_start, v_report.period_end,
     v_report.currency, v_report.total_due, v_report.total_paid, v_items_count,
     coalesce(v_reserve, 0), trim(p_reason), auth.uid())
  returning * into v_closure;

  perform public.write_audit(
    'store.payment_cycle_closed',
    'store_payment_cycle_closures',
    v_closure.id,
    trim(p_reason),
    jsonb_build_object('report_status', v_report.status),
    jsonb_build_object(
      'report_id', v_report.id,
      'store_id', v_report.store_id,
      'period_start', v_report.period_start,
      'period_end', v_report.period_end,
      'currency', v_report.currency,
      'total_due', v_report.total_due,
      'total_paid', v_report.total_paid,
      'items_count', v_items_count,
      'reserve_balance_usd', coalesce(v_reserve, 0)
    )
  );

  select full_name into v_actor_name from public.profiles where id = auth.uid();

  return jsonb_build_object(
    'id', v_closure.id,
    'report_id', v_closure.report_id,
    'store_id', v_closure.store_id,
    'period_start', v_closure.period_start,
    'period_end', v_closure.period_end,
    'currency', v_closure.currency,
    'total_due', v_closure.total_due,
    'total_paid', v_closure.total_paid,
    'items_count', v_closure.items_count,
    'reserve_balance_usd', v_closure.reserve_balance_usd,
    'notes', v_closure.notes,
    'reconciled_by_name', v_actor_name,
    'reconciled_at', v_closure.reconciled_at
  );
end;
$$;

revoke all on function public.admin_reconcile_store_payment_report(uuid, text) from public, anon;
grant execute on function public.admin_reconcile_store_payment_report(uuid, text) to authenticated;

create or replace function public.store_payment_reports(p_store_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_store_member(p_store_id, auth.uid()) then
    raise exception 'Sem permissão para esta loja.' using errcode = '42501';
  end if;

  return coalesce((
    select jsonb_agg(
      public._store_payment_report_json(r.id) || jsonb_build_object(
        'reconciled_at', c.reconciled_at,
        'reconciled_by_name', p.full_name
      )
      order by r.submitted_at desc
    )
    from public.store_payment_reports r
    left join public.store_payment_cycle_closures c on c.report_id = r.id
    left join public.profiles p on p.id = c.reconciled_by
    where r.store_id = p_store_id
  ), '[]'::jsonb);
end;
$$;

revoke all on function public.store_payment_reports(uuid) from public, anon;
grant execute on function public.store_payment_reports(uuid) to authenticated;

create or replace function public.admin_store_payment_reports()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.can_finance(auth.uid()) then
    raise exception 'Sem permissão financeira.' using errcode = '42501';
  end if;

  return coalesce((
    select jsonb_agg(
      public._store_payment_report_json(r.id) || jsonb_build_object(
        'store_country', s.country,
        'submitted_by_name', p.full_name,
        'compliance_status', coalesce(cp.status, 'compliant'),
        'compliance_reason', coalesce(cp.reason, ''),
        'reconciled_at', cc.reconciled_at,
        'reconciled_by_name', rp.full_name
      )
      order by r.submitted_at desc
    )
    from (
      select * from public.store_payment_reports order by submitted_at desc limit 200
    ) r
    join public.stores s on s.id = r.store_id
    left join public.profiles p on p.id = r.submitted_by
    left join public.store_compliance cp on cp.store_id = r.store_id
    left join public.store_payment_cycle_closures cc on cc.report_id = r.id
    left join public.profiles rp on rp.id = cc.reconciled_by
  ), '[]'::jsonb);
end;
$$;

revoke all on function public.admin_store_payment_reports() from public, anon;
grant execute on function public.admin_store_payment_reports() to authenticated;

create or replace function public.admin_payment_cycle_overview()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_reserve numeric;
begin
  if not public.can_finance(auth.uid()) then
    raise exception 'Sem permissão financeira.' using errcode = '42501';
  end if;

  select coalesce(public._account_balance(a.id), 0)
  into v_reserve
  from public.financial_accounts a
  where a.code = 'payment_reserve' and a.currency = 'USD' and a.is_active
  limit 1;

  return jsonb_build_object(
    'reserve_usd', coalesce(v_reserve, 0),
    'approved_reports', (select count(*) from public.store_payment_reports where status = 'approved'),
    'closed_cycles', (select count(*) from public.store_payment_cycle_closures),
    'open_cycles', (
      select count(*) from public.store_payment_reports r
      where r.status = 'approved'
        and not exists (select 1 from public.store_payment_cycle_closures c where c.report_id = r.id)
    ),
    'pending_user_payouts', (
      select count(*) from public.store_financial_obligations
      where kind = 'user_payout' and status in ('pending', 'approved')
    ),
    'overdue_user_payouts', (
      select count(*) from public.store_financial_obligations
      where kind = 'user_payout' and status in ('pending', 'approved') and due_date < current_date
    ),
    'pending_platform_fees', (
      select count(*) from public.store_financial_obligations
      where kind = 'platform_fee' and status in ('pending', 'approved')
    )
  );
end;
$$;

revoke all on function public.admin_payment_cycle_overview() from public, anon;
grant execute on function public.admin_payment_cycle_overview() to authenticated;

notify pgrst, 'reload schema';
