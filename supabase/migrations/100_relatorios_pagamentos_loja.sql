-- 100: relatório de pagamentos da loja em ciclos de 5 dias.
-- A loja agrega as obrigações user_payout do período, regista o que pagou e
-- submete para aprovação financeira. Os itens ficam imutáveis e não podem ser
-- reaproveitados noutro relatório.

create table if not exists public.store_payment_reports (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores (id) on delete cascade,
  country text not null,
  period_start date not null,
  period_end date not null,
  currency text not null,
  total_due numeric(14, 2) not null default 0 check (total_due >= 0),
  total_paid numeric(14, 2) not null default 0 check (total_paid >= 0),
  items_count integer not null default 0 check (items_count >= 0),
  status text not null default 'submitted' check (status in ('submitted', 'approved', 'rejected')),
  notes text not null default '',
  submitted_by uuid references public.profiles (id) on delete set null,
  submitted_at timestamptz not null default now(),
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  review_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (period_end >= period_start),
  check (period_end - period_start <= 4)
);

create unique index if not exists store_payment_reports_active_period_idx
  on public.store_payment_reports (store_id, period_start, period_end, currency)
  where status <> 'rejected';

create index if not exists store_payment_reports_store_idx
  on public.store_payment_reports (store_id, submitted_at desc);
create index if not exists store_payment_reports_status_idx
  on public.store_payment_reports (status, submitted_at desc);

drop trigger if exists set_updated_at on public.store_payment_reports;
create trigger set_updated_at
  before update on public.store_payment_reports
  for each row execute function public.set_updated_at();

create table if not exists public.store_payment_report_items (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.store_payment_reports (id) on delete cascade,
  obligation_id uuid not null references public.store_financial_obligations (id) on delete restrict,
  user_id uuid references public.profiles (id) on delete set null,
  amount_due numeric(14, 2) not null check (amount_due >= 0),
  amount_paid numeric(14, 2) not null default 0 check (amount_paid >= 0),
  currency text not null,
  obligation_status text not null,
  paid_at timestamptz,
  payment_reference text,
  payment_proof_path text,
  due_date date,
  description text not null default '',
  report_status text not null default 'submitted' check (report_status in ('submitted', 'approved', 'rejected')),
  created_at timestamptz not null default now()
);

create unique index if not exists store_payment_report_items_active_obligation_idx
  on public.store_payment_report_items (obligation_id)
  where report_status <> 'rejected';

create index if not exists store_payment_report_items_report_idx
  on public.store_payment_report_items (report_id);
create index if not exists store_payment_report_items_user_idx
  on public.store_payment_report_items (user_id, created_at desc);

alter table public.store_payment_reports enable row level security;
alter table public.store_payment_report_items enable row level security;

drop policy if exists store_payment_reports_select on public.store_payment_reports;
create policy store_payment_reports_select on public.store_payment_reports
  for select to authenticated
  using (public.is_store_member(store_id, auth.uid()) or public.is_staff(auth.uid()));

drop policy if exists store_payment_report_items_select on public.store_payment_report_items;
create policy store_payment_report_items_select on public.store_payment_report_items
  for select to authenticated
  using (exists (
    select 1 from public.store_payment_reports r
    where r.id = report_id
      and (public.is_store_member(r.store_id, auth.uid()) or public.is_staff(auth.uid()))
  ));

revoke insert, update, delete on public.store_payment_reports from anon, authenticated;
revoke insert, update, delete on public.store_payment_report_items from anon, authenticated;
grant select on public.store_payment_reports to authenticated;
grant select on public.store_payment_report_items to authenticated;

create or replace function public._store_payment_report_json(p_report_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'id', r.id,
    'store_id', r.store_id,
    'store_name', s.name,
    'country', r.country,
    'period_start', r.period_start,
    'period_end', r.period_end,
    'currency', r.currency,
    'total_due', r.total_due,
    'total_paid', r.total_paid,
    'shortfall', greatest(r.total_due - r.total_paid, 0),
    'items_count', r.items_count,
    'status', r.status,
    'notes', r.notes,
    'submitted_at', r.submitted_at,
    'reviewed_at', r.reviewed_at,
    'review_reason', r.review_reason,
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'obligation_id', i.obligation_id,
        'user_id', i.user_id,
        'user_name', p.full_name,
        'user_phone', p.phone,
        'amount_due', i.amount_due,
        'amount_paid', i.amount_paid,
        'currency', i.currency,
        'obligation_status', i.obligation_status,
        'paid_at', i.paid_at,
        'payment_reference', i.payment_reference,
        'payment_proof_path', i.payment_proof_path,
        'due_date', i.due_date,
        'description', i.description
      ) order by i.due_date nulls last, i.created_at)
      from public.store_payment_report_items i
      left join public.profiles p on p.id = i.user_id
      where i.report_id = r.id
    ), '[]'::jsonb)
  )
  from public.store_payment_reports r
  join public.stores s on s.id = r.store_id
  where r.id = p_report_id;
$$;

revoke all on function public._store_payment_report_json(uuid) from public, anon, authenticated;

create or replace function public.preview_store_payment_report(
  p_store_id uuid,
  p_period_start date,
  p_period_end date
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_store public.stores;
  v_currency text;
  v_existing public.store_payment_reports;
  v_total_due numeric := 0;
  v_total_paid numeric := 0;
  v_items_count integer := 0;
  v_items jsonb;
begin
  if not public.is_store_member(p_store_id, auth.uid()) then
    raise exception 'Sem permissão para esta loja.' using errcode = '42501';
  end if;
  if p_period_start is null or p_period_end is null then
    raise exception 'Indique o período do relatório.' using errcode = 'P0001';
  end if;
  if p_period_end < p_period_start or p_period_end - p_period_start > 4 then
    raise exception 'O relatório deve cobrir no máximo 5 dias.' using errcode = 'P0001';
  end if;

  select * into v_store from public.stores where id = p_store_id;
  if v_store.id is null then
    raise exception 'Loja não encontrada.' using errcode = 'P0001';
  end if;

  select currency into v_currency
  from public.store_payout_accounts
  where store_id = p_store_id
  order by updated_at desc
  limit 1;

  if v_currency is null then
    select currency into v_currency
    from public.store_financial_obligations
    where store_id = p_store_id and kind = 'user_payout'
    order by created_at desc
    limit 1;
  end if;

  select * into v_existing
  from public.store_payment_reports
  where store_id = p_store_id
    and period_start = p_period_start
    and period_end = p_period_end
    and currency = v_currency
    and status <> 'rejected';

  if v_existing.id is not null then
    return jsonb_build_object(
      'store_id', p_store_id,
      'period_start', p_period_start,
      'period_end', p_period_end,
      'currency', v_currency,
      'total_due', v_existing.total_due,
      'total_paid', v_existing.total_paid,
      'shortfall', greatest(v_existing.total_due - v_existing.total_paid, 0),
      'items_count', v_existing.items_count,
      'can_submit', false,
      'existing_report', public._store_payment_report_json(v_existing.id),
      'items', '[]'::jsonb
    );
  end if;

  if v_currency is not null then
    select
      coalesce(sum(o.amount), 0),
      coalesce(sum(case when o.status = 'paid' then o.amount else 0 end), 0),
      count(*)
    into v_total_due, v_total_paid, v_items_count
    from public.store_financial_obligations o
    where o.store_id = p_store_id
      and o.kind = 'user_payout'
      and o.currency = v_currency
      and o.status in ('pending', 'approved', 'paid')
      and o.created_at::date between p_period_start and p_period_end
      and not exists (
        select 1 from public.store_payment_report_items i
        where i.obligation_id = o.id and i.report_status <> 'rejected'
      );

    select coalesce(jsonb_agg(jsonb_build_object(
      'obligation_id', o.id,
      'user_id', o.beneficiary_id,
      'user_name', p.full_name,
      'user_phone', p.phone,
      'amount_due', o.amount,
      'amount_paid', case when o.status = 'paid' then o.amount else 0 end,
      'currency', o.currency,
      'obligation_status', o.status,
      'paid_at', o.paid_at,
      'payment_reference', o.payment_reference,
      'payment_proof_path', o.payment_proof_path,
      'due_date', o.due_date,
      'description', o.description
    ) order by o.due_date nulls last, o.created_at), '[]'::jsonb)
    into v_items
    from public.store_financial_obligations o
    left join public.profiles p on p.id = o.beneficiary_id
    where o.store_id = p_store_id
      and o.kind = 'user_payout'
      and o.currency = v_currency
      and o.status in ('pending', 'approved', 'paid')
      and o.created_at::date between p_period_start and p_period_end
      and not exists (
        select 1 from public.store_payment_report_items i
        where i.obligation_id = o.id and i.report_status <> 'rejected'
      );
  else
    v_items := '[]'::jsonb;
  end if;

  return jsonb_build_object(
    'store_id', p_store_id,
    'period_start', p_period_start,
    'period_end', p_period_end,
    'currency', v_currency,
    'total_due', v_total_due,
    'total_paid', v_total_paid,
    'shortfall', greatest(v_total_due - v_total_paid, 0),
    'items_count', v_items_count,
    'can_submit', v_items_count > 0,
    'existing_report', null,
    'items', v_items
  );
end;
$$;

revoke all on function public.preview_store_payment_report(uuid, date, date) from public, anon;
grant execute on function public.preview_store_payment_report(uuid, date, date) to authenticated;

create or replace function public.submit_store_payment_report(
  p_store_id uuid,
  p_period_start date,
  p_period_end date,
  p_notes text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_store public.stores;
  v_preview jsonb;
  v_currency text;
  v_id uuid;
  v_item jsonb;
  v_count integer := 0;
  v_total_due numeric := 0;
  v_total_paid numeric := 0;
begin
  if not public.is_store_member(p_store_id, auth.uid()) then
    raise exception 'Sem permissão para esta loja.' using errcode = '42501';
  end if;
  if length(trim(coalesce(p_notes, ''))) > 1000 then
    raise exception 'A observação é demasiado longa.' using errcode = 'P0001';
  end if;

  v_preview := public.preview_store_payment_report(p_store_id, p_period_start, p_period_end);
  if (v_preview ->> 'existing_report') is not null then
    raise exception 'Já existe um relatório para este período.' using errcode = 'P0001';
  end if;
  if coalesce((v_preview ->> 'items_count')::integer, 0) = 0 then
    raise exception 'Não há pagamentos a utilizadores neste período.' using errcode = 'P0001';
  end if;

  v_currency := v_preview ->> 'currency';
  select * into v_store from public.stores where id = p_store_id;

  insert into public.store_payment_reports
    (store_id, country, period_start, period_end, currency, status, notes, submitted_by)
  values
    (p_store_id, v_store.country, p_period_start, p_period_end, v_currency, 'submitted',
     trim(coalesce(p_notes, '')), auth.uid())
  returning id into v_id;

  for v_item in select * from jsonb_array_elements(v_preview -> 'items')
  loop
    insert into public.store_payment_report_items
      (report_id, obligation_id, user_id, amount_due, amount_paid, currency,
       obligation_status, paid_at, payment_reference, payment_proof_path, due_date, description)
    values
      (v_id,
       (v_item ->> 'obligation_id')::uuid,
       nullif(v_item ->> 'user_id', '')::uuid,
       (v_item ->> 'amount_due')::numeric,
       (v_item ->> 'amount_paid')::numeric,
       v_item ->> 'currency',
       v_item ->> 'obligation_status',
       nullif(v_item ->> 'paid_at', '')::timestamptz,
       v_item ->> 'payment_reference',
       v_item ->> 'payment_proof_path',
       nullif(v_item ->> 'due_date', '')::date,
       coalesce(v_item ->> 'description', ''));
    v_count := v_count + 1;
    v_total_due := v_total_due + (v_item ->> 'amount_due')::numeric;
    v_total_paid := v_total_paid + (v_item ->> 'amount_paid')::numeric;
  end loop;

  update public.store_payment_reports
  set total_due = v_total_due,
      total_paid = v_total_paid,
      items_count = v_count
  where id = v_id;

  perform public.write_audit(
    'store.payment_report_submitted',
    'store_payment_reports',
    v_id,
    'Relatório de pagamentos submetido',
    null,
    jsonb_build_object(
      'store_id', p_store_id,
      'period_start', p_period_start,
      'period_end', p_period_end,
      'currency', v_currency,
      'items_count', v_count,
      'total_due', v_total_due,
      'total_paid', v_total_paid
    )
  );

  return public._store_payment_report_json(v_id);
end;
$$;

revoke all on function public.submit_store_payment_report(uuid, date, date, text) from public, anon;
grant execute on function public.submit_store_payment_report(uuid, date, date, text) to authenticated;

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
    select jsonb_agg(public._store_payment_report_json(r.id) order by r.submitted_at desc)
    from public.store_payment_reports r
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
        'submitted_by_name', p.full_name
      )
      order by r.submitted_at desc
    )
    from (
      select * from public.store_payment_reports order by submitted_at desc limit 200
    ) r
    join public.stores s on s.id = r.store_id
    left join public.profiles p on p.id = r.submitted_by
  ), '[]'::jsonb);
end;
$$;

revoke all on function public.admin_store_payment_reports() from public, anon;
grant execute on function public.admin_store_payment_reports() to authenticated;

create or replace function public.admin_review_store_payment_report(
  p_id uuid,
  p_decision text,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_report public.store_payment_reports;
begin
  if not public.can_finance(auth.uid()) then
    raise exception 'Sem permissão financeira.' using errcode = '42501';
  end if;
  if p_decision not in ('approved', 'rejected') then
    raise exception 'Decisão inválida.' using errcode = 'P0001';
  end if;
  if length(trim(coalesce(p_reason, ''))) < 3 or length(trim(p_reason)) > 240 then
    raise exception 'Indique um motivo válido.' using errcode = 'P0001';
  end if;

  select * into v_report from public.store_payment_reports where id = p_id for update;
  if v_report.id is null then
    raise exception 'Relatório não encontrado.' using errcode = 'P0001';
  end if;
  if v_report.status <> 'submitted' then
    raise exception 'Este relatório já foi revisto.' using errcode = 'P0001';
  end if;

  update public.store_payment_report_items
  set report_status = p_decision
  where report_id = p_id;

  update public.store_payment_reports
  set status = p_decision,
      reviewed_by = auth.uid(),
      reviewed_at = now(),
      review_reason = trim(p_reason)
  where id = p_id;

  perform public.write_audit(
    'store.payment_report_' || p_decision,
    'store_payment_reports',
    p_id,
    trim(p_reason),
    jsonb_build_object('status', v_report.status),
    jsonb_build_object(
      'status', p_decision,
      'total_due', v_report.total_due,
      'total_paid', v_report.total_paid,
      'shortfall', greatest(v_report.total_due - v_report.total_paid, 0)
    )
  );

  return public._store_payment_report_json(p_id);
end;
$$;

revoke all on function public.admin_review_store_payment_report(uuid, text, text) from public, anon;
grant execute on function public.admin_review_store_payment_report(uuid, text, text) to authenticated;

notify pgrst, 'reload schema';
