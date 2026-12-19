-- 101: conformidade operacional das lojas.
-- Estados: compliant, warning, overdue, suspended, reinstated.
-- A suspensão bloqueia novas compras de pacotes e novos pedidos de publicidade
-- externa, mas mantém o histórico e permite regularização.

create table if not exists public.store_compliance (
  store_id uuid primary key references public.stores (id) on delete cascade,
  status text not null default 'compliant'
    check (status in ('compliant', 'warning', 'overdue', 'suspended', 'reinstated')),
  reason text not null default '',
  source_report_id uuid references public.store_payment_reports (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

insert into public.store_compliance (store_id, status)
select id, 'compliant' from public.stores
on conflict (store_id) do nothing;

alter table public.store_compliance enable row level security;

drop policy if exists store_compliance_select on public.store_compliance;
create policy store_compliance_select on public.store_compliance
  for select to authenticated
  using (public.is_store_member(store_id, auth.uid()) or public.is_staff(auth.uid()));

revoke insert, update, delete on public.store_compliance from anon, authenticated;
grant select on public.store_compliance to authenticated;

create or replace function public._set_store_compliance(
  p_store_id uuid,
  p_status text,
  p_reason text,
  p_source_report_id uuid,
  p_actor uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_before text;
begin
  if p_status not in ('compliant', 'warning', 'overdue', 'suspended', 'reinstated') then
    raise exception 'Estado de conformidade inválido.' using errcode = 'P0001';
  end if;
  if length(trim(coalesce(p_reason, ''))) < 3 or length(trim(p_reason)) > 240 then
    raise exception 'Indique um motivo válido para a conformidade.' using errcode = 'P0001';
  end if;

  select status into v_before from public.store_compliance where store_id = p_store_id;

  insert into public.store_compliance
    (store_id, status, reason, source_report_id, updated_by, updated_at)
  values
    (p_store_id, p_status, trim(p_reason), p_source_report_id, p_actor, now())
  on conflict (store_id) do update
    set status = excluded.status,
        reason = excluded.reason,
        source_report_id = excluded.source_report_id,
        updated_by = excluded.updated_by,
        updated_at = now();

  perform public.write_audit(
    'store.compliance_' || p_status,
    'store_compliance',
    p_store_id,
    trim(p_reason),
    jsonb_build_object('status', coalesce(v_before, 'compliant')),
    jsonb_build_object(
      'status', p_status,
      'reason', trim(p_reason),
      'source_report_id', p_source_report_id
    )
  );
end;
$$;

revoke all on function public._set_store_compliance(uuid, text, text, uuid, uuid) from public, anon, authenticated;

create or replace function public.store_compliance(p_store_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_store_member(p_store_id, auth.uid()) and not public.is_staff(auth.uid()) then
    raise exception 'Sem permissão para esta loja.' using errcode = '42501';
  end if;

  return (
    select jsonb_build_object(
      'store_id', p_store_id,
      'status', coalesce(c.status, 'compliant'),
      'reason', coalesce(c.reason, ''),
      'source_report_id', c.source_report_id,
      'updated_at', c.updated_at
    )
    from (select 1) x
    left join public.store_compliance c on c.store_id = p_store_id
  );
end;
$$;

revoke all on function public.store_compliance(uuid) from public, anon;
grant execute on function public.store_compliance(uuid) to authenticated;

create or replace function public.admin_set_store_compliance(
  p_store_id uuid,
  p_status text,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.can_finance(auth.uid()) then
    raise exception 'Sem permissão financeira.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.stores where id = p_store_id) then
    raise exception 'Loja não encontrada.' using errcode = 'P0001';
  end if;

  perform public._set_store_compliance(p_store_id, p_status, p_reason, null, auth.uid());
  return public.store_compliance(p_store_id);
end;
$$;

revoke all on function public.admin_set_store_compliance(uuid, text, text) from public, anon;
grant execute on function public.admin_set_store_compliance(uuid, text, text) to authenticated;

create or replace function public.admin_store_compliances()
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
      jsonb_build_object(
        'store_id', s.id,
        'store_name', s.name,
        'store_country', s.country,
        'status', coalesce(c.status, 'compliant'),
        'reason', coalesce(c.reason, ''),
        'updated_at', c.updated_at
      )
      order by s.name
    )
    from public.stores s
    left join public.store_compliance c on c.store_id = s.id
    where s.status = 'active'
  ), '[]'::jsonb);
end;
$$;

revoke all on function public.admin_store_compliances() from public, anon;
grant execute on function public.admin_store_compliances() to authenticated;

create or replace function public.admin_refresh_store_compliance()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_store record;
  v_overdue_count integer := 0;
  v_cleared_count integer := 0;
  v_checked integer := 0;
begin
  if not public.can_finance(auth.uid()) then
    raise exception 'Sem permissão financeira.' using errcode = '42501';
  end if;

  for v_store in
    select s.id, coalesce(c.status, 'compliant') as status
    from public.stores s
    left join public.store_compliance c on c.store_id = s.id
    where s.status = 'active' and not coalesce(s.is_house, false)
  loop
    v_checked := v_checked + 1;
    if v_store.status = 'suspended' then
      continue;
    end if;

    if exists (
      select 1 from public.store_financial_obligations o
      where o.store_id = v_store.id
        and o.kind = 'user_payout'
        and o.status in ('pending', 'approved')
        and o.due_date < current_date
    ) then
      if v_store.status <> 'overdue' then
        perform public._set_store_compliance(
          v_store.id, 'overdue', 'Existem pagamentos a utilizadores vencidos.', null, auth.uid());
        v_overdue_count := v_overdue_count + 1;
      end if;
    elsif v_store.status = 'overdue' then
      perform public._set_store_compliance(
        v_store.id, 'compliant', 'Sem pagamentos vencidos após regularização.', null, auth.uid());
      v_cleared_count := v_cleared_count + 1;
    end if;
  end loop;

  return jsonb_build_object(
    'checked', v_checked,
    'marked_overdue', v_overdue_count,
    'cleared', v_cleared_count
  );
end;
$$;

revoke all on function public.admin_refresh_store_compliance() from public, anon;
grant execute on function public.admin_refresh_store_compliance() to authenticated;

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
        'compliance_status', coalesce(c.status, 'compliant'),
        'compliance_reason', coalesce(c.reason, '')
      )
      order by r.submitted_at desc
    )
    from (
      select * from public.store_payment_reports order by submitted_at desc limit 200
    ) r
    join public.stores s on s.id = r.store_id
    left join public.profiles p on p.id = r.submitted_by
    left join public.store_compliance c on c.store_id = r.store_id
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
  v_compliance text;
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

  select coalesce(status, 'compliant') into v_compliance
  from public.store_compliance
  where store_id = v_report.store_id;

  if p_decision = 'approved' then
    if v_report.total_paid >= v_report.total_due then
      if v_compliance = 'suspended' then
        perform public._set_store_compliance(
          v_report.store_id, 'reinstated', 'Relatório aprovado após suspensão.', p_id, auth.uid());
      else
        perform public._set_store_compliance(
          v_report.store_id, 'compliant', 'Relatório de pagamentos aprovado.', p_id, auth.uid());
      end if;
    else
      perform public._set_store_compliance(
        v_report.store_id, 'warning', 'Relatório aprovado com pagamento em falta.', p_id, auth.uid());
    end if;
  elsif coalesce(v_compliance, 'compliant') <> 'suspended' then
    perform public._set_store_compliance(
      v_report.store_id, 'warning', 'Relatório de pagamentos rejeitado.', p_id, auth.uid());
  end if;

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

create or replace function public.enforce_store_compliance_package()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (
    select 1 from public.store_compliance
    where store_id = new.store_id and status = 'suspended'
  ) then
    raise exception 'A loja está suspensa por incumprimento. Regularize antes de comprar pacotes.'
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists enforce_store_compliance_package on public.package_purchases;
create trigger enforce_store_compliance_package
  before insert on public.package_purchases
  for each row execute function public.enforce_store_compliance_package();

create or replace function public.enforce_store_compliance_external_request()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'submitted'
     and (tg_op = 'INSERT' or old.status is distinct from 'submitted')
     and exists (
       select 1 from public.store_compliance
       where store_id = new.manager_store_id and status = 'suspended'
     ) then
    raise exception 'A loja está suspensa por incumprimento. Regularize antes de publicar campanhas.'
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists enforce_store_compliance_external_request on public.external_ad_requests;
create trigger enforce_store_compliance_external_request
  before insert or update on public.external_ad_requests
  for each row execute function public.enforce_store_compliance_external_request();

notify pgrst, 'reload schema';
