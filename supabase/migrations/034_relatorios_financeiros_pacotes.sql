-- TikTok CashPay — 034 — Relatório financeiro de pacotes
-- Liga a receita reconhecida à compra que a originou e expõe um relatório
-- por período, loja, pacote e moeda para o financeiro.

alter table public.company_revenues
  add column if not exists source_type text,
  add column if not exists source_id uuid;

create index if not exists company_revenues_source_idx
  on public.company_revenues (source_type, source_id)
  where source_type is not null and source_id is not null;

create or replace function public.review_package_purchase(
  p_purchase_id uuid,
  p_decision text,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_purchase public.package_purchases;
  v_offer public.store_package_offers;
  v_owner public.profiles;
  v_earning numeric(14, 2);
  v_earning_usd numeric(14, 2);
  v_earning_id uuid;
  v_store_share numeric(14, 2);
  v_platform_share numeric(14, 2);
  v_revenue_id uuid;
  v_obligation_id uuid;
  v_before jsonb;
begin
  if p_decision not in ('confirmed', 'rejected') then
    raise exception 'Decisão inválida.' using errcode = 'P0001';
  end if;
  select * into v_purchase from public.package_purchases where id = p_purchase_id for update;
  if v_purchase.id is null then
    raise exception 'Compra não encontrada.' using errcode = 'P0001';
  end if;
  if not (public.is_store_member(v_purchase.store_id, auth.uid()) or public.can_finance(auth.uid())) then
    raise exception 'Sem permissão para validar esta compra.' using errcode = '42501';
  end if;
  if v_purchase.status not in ('requested', 'proof_submitted') then
    raise exception 'Esta compra já foi decidida.' using errcode = 'P0001';
  end if;
  if p_decision = 'rejected' and length(trim(coalesce(p_reason, ''))) < 3 then
    raise exception 'Indique o motivo da rejeição.' using errcode = 'P0001';
  end if;

  v_before := to_jsonb(v_purchase);

  update public.package_purchases
  set status = p_decision,
      review_reason = case when p_decision = 'rejected' then trim(p_reason) else null end,
      reviewed_by = auth.uid(),
      reviewed_at = now(),
      views_remaining = case when p_decision = 'confirmed' then views_total else views_remaining end,
      starts_at = case when p_decision = 'confirmed' then now() else starts_at end,
      expires_at = case
        when p_decision = 'confirmed' then now() + make_interval(days => duration_days)
        else expires_at
      end
  where id = p_purchase_id
  returning * into v_purchase;

  if p_decision = 'confirmed' then
    select * into v_offer
    from public.store_package_offers
    where store_id = v_purchase.store_id and package_id = v_purchase.package_id;

    select p.* into v_owner
    from public.profiles p
    join public.stores s on s.owner_id = p.id
    where s.id = v_purchase.store_id;

    v_earning := round(v_purchase.amount * coalesce(v_offer.commission_pct, 0) / 100, 2);
    v_store_share := v_earning;
    if v_earning > 0 and v_owner.id is not null then
      if v_purchase.currency <> v_owner.currency then
        v_earning_usd := public._amount_to_usd(v_earning, v_purchase.currency);
        v_earning := round(v_earning_usd * public._units_per_usd(v_owner.currency), 2);
      end if;

      insert into public.user_earnings
        (user_id, amount, currency, status, source_type, source_id, store_id,
         description, created_by, approved_by, approved_at)
      values
        (v_owner.id, v_earning, v_owner.currency, 'approved', 'package_sale',
         v_purchase.id, v_purchase.store_id,
         'Comissão da venda do pacote ' || v_purchase.package_name,
         auth.uid(), auth.uid(), now())
      returning id into v_earning_id;

      perform public._post_financial_transaction(
        'adjustment', 'user_earnings', v_earning_id,
        'Comissão de venda de pacote', v_owner.currency,
        'package_sale:' || v_earning_id::text || ':liability',
        'platform_expense', 'user_wallet_liability', v_earning
      );
    end if;

    v_platform_share := round(v_purchase.amount - coalesce(v_store_share, 0), 2);
    if v_platform_share > 0 then
      insert into public.company_revenues
        (company_name, amount, currency, amount_usd, reference, received_on, notes, created_by, source_type, source_id)
      values
        (v_purchase.store_name, v_platform_share, v_purchase.currency,
         round(public._amount_to_usd(v_platform_share, v_purchase.currency), 2),
         v_purchase.reference, current_date,
         'Receita da venda do pacote ' || v_purchase.package_name || '; obrigação criada para cobrança à loja.',
         auth.uid(), 'package_purchase', v_purchase.id)
      returning id into v_revenue_id;

      perform public._post_financial_transaction(
        'adjustment', 'company_revenues', v_revenue_id,
        'Receita de venda de pacote', v_purchase.currency,
        'package_revenue:' || v_revenue_id::text || ':profit',
        'platform_profit', 'platform_revenue', v_platform_share
      );

      insert into public.store_financial_obligations
        (store_id, kind, amount, currency, status, due_date, description, source_type, source_id, created_by)
      values
        (v_purchase.store_id, 'platform_fee', v_platform_share, v_purchase.currency, 'pending',
         current_date + coalesce((select store_obligation_due_days from public.finance_settings where id = 1), 7),
         'Comissão da plataforma na venda do pacote ' || v_purchase.package_name,
         'package_purchase', v_purchase.id, auth.uid())
      on conflict do nothing
      returning id into v_obligation_id;

      if v_obligation_id is not null then
        perform public.write_audit(
          'finance.package_revenue', 'company_revenues', v_revenue_id,
          'Receita de pacote', null,
          jsonb_build_object(
            'purchase_id', v_purchase.id,
            'store_id', v_purchase.store_id,
            'platform_share', v_platform_share,
            'currency', v_purchase.currency
          )
        );
      end if;
    end if;
  end if;

  perform public.write_audit(
    'package.purchase_' || p_decision, 'package_purchases', v_purchase.id,
    trim(coalesce(p_reason, '')), v_before, to_jsonb(v_purchase)
  );
  return to_jsonb(v_purchase);
end;
$$;

grant execute on function public.review_package_purchase(uuid, text, text) to authenticated;

create or replace function public.admin_package_finance_report(
  p_from date default null,
  p_to date default null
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
  if p_from is not null and p_to is not null and p_from > p_to then
    raise exception 'O início do período não pode ser posterior ao fim.' using errcode = 'P0001';
  end if;

  return (
    with base as (
      select
        pp.id,
        pp.store_id,
        pp.store_name,
        pp.package_id,
        pp.package_code,
        pp.package_name,
        pp.amount,
        pp.currency,
        coalesce(pp.reviewed_at, pp.created_at)::date as day,
        round(pp.amount * coalesce(o.commission_pct, 0) / 100, 2) as commission,
        round(pp.amount - pp.amount * coalesce(o.commission_pct, 0) / 100, 2) as platform,
        round(public._amount_to_usd(pp.amount, pp.currency), 2) as gross_usd,
        round(public._amount_to_usd(pp.amount * coalesce(o.commission_pct, 0) / 100, pp.currency), 2) as commission_usd,
        round(public._amount_to_usd(pp.amount - pp.amount * coalesce(o.commission_pct, 0) / 100, pp.currency), 2) as platform_usd,
        coalesce((
          select sum(cr.amount)
          from public.company_revenues cr
          where cr.source_type = 'package_purchase' and cr.source_id = pp.id
        ), round(pp.amount - pp.amount * coalesce(o.commission_pct, 0) / 100, 2)) as recognized,
        coalesce((
          select sum(ob.amount)
          from public.store_financial_obligations ob
          where ob.source_type = 'package_purchase' and ob.source_id = pp.id and ob.status = 'paid'
        ), 0) as received,
        coalesce((
          select sum(ob.amount)
          from public.store_financial_obligations ob
          where ob.source_type = 'package_purchase' and ob.source_id = pp.id
            and ob.status in ('pending', 'approved')
        ), 0) as pending
      from public.package_purchases pp
      left join public.store_package_offers o
        on o.store_id = pp.store_id and o.package_id = pp.package_id
      where pp.status = 'confirmed'
        and (p_from is null or coalesce(pp.reviewed_at, pp.created_at)::date >= p_from)
        and (p_to is null or coalesce(pp.reviewed_at, pp.created_at)::date <= p_to)
    )
    select jsonb_build_object(
      'period', jsonb_build_object('from', p_from, 'to', p_to),
      'totals', (
        select jsonb_build_object(
          'sales_count', count(*),
          'gross_usd', coalesce(round(sum(gross_usd), 2), 0),
          'commission_usd', coalesce(round(sum(commission_usd), 2), 0),
          'revenue_recognized_usd', coalesce(round(sum(public._amount_to_usd(recognized, currency)), 2), 0),
          'revenue_received_usd', coalesce(round(sum(public._amount_to_usd(received, currency)), 2), 0),
          'pending_usd', coalesce(round(sum(public._amount_to_usd(pending, currency)), 2), 0)
        )
        from base
      ),
      'by_currency', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'currency', currency,
          'sales_count', sales_count,
          'gross', gross,
          'commission', commission,
          'platform', platform,
          'recognized', recognized,
          'received', received,
          'pending', pending,
          'gross_usd', gross_usd,
          'revenue_usd', revenue_usd,
          'received_usd', received_usd
        ) order by currency), '[]'::jsonb)
        from (
          select
            currency,
            count(*)::int as sales_count,
            round(sum(amount), 2) as gross,
            round(sum(commission), 2) as commission,
            round(sum(platform), 2) as platform,
            round(sum(recognized), 2) as recognized,
            round(sum(received), 2) as received,
            round(sum(pending), 2) as pending,
            round(sum(gross_usd), 2) as gross_usd,
            round(sum(public._amount_to_usd(recognized, currency)), 2) as revenue_usd,
            round(sum(public._amount_to_usd(received, currency)), 2) as received_usd
          from base
          group by currency
        ) x
      ),
      'by_store', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'store_id', store_id,
          'store_name', store_name,
          'currency', currency,
          'sales_count', sales_count,
          'gross', gross,
          'commission', commission,
          'platform', platform,
          'recognized', recognized,
          'received', received,
          'pending', pending,
          'gross_usd', gross_usd,
          'revenue_usd', revenue_usd,
          'received_usd', received_usd
        ) order by store_name, currency), '[]'::jsonb)
        from (
          select
            store_id,
            store_name,
            currency,
            count(*)::int as sales_count,
            round(sum(amount), 2) as gross,
            round(sum(commission), 2) as commission,
            round(sum(platform), 2) as platform,
            round(sum(recognized), 2) as recognized,
            round(sum(received), 2) as received,
            round(sum(pending), 2) as pending,
            round(sum(gross_usd), 2) as gross_usd,
            round(sum(public._amount_to_usd(recognized, currency)), 2) as revenue_usd,
            round(sum(public._amount_to_usd(received, currency)), 2) as received_usd
          from base
          group by store_id, store_name, currency
        ) x
      ),
      'by_package', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'package_id', package_id,
          'package_code', package_code,
          'package_name', package_name,
          'currency', currency,
          'sales_count', sales_count,
          'gross', gross,
          'commission', commission,
          'platform', platform,
          'recognized', recognized,
          'received', received,
          'pending', pending,
          'gross_usd', gross_usd,
          'revenue_usd', revenue_usd,
          'received_usd', received_usd
        ) order by package_name, currency), '[]'::jsonb)
        from (
          select
            package_id,
            package_code,
            package_name,
            currency,
            count(*)::int as sales_count,
            round(sum(amount), 2) as gross,
            round(sum(commission), 2) as commission,
            round(sum(platform), 2) as platform,
            round(sum(recognized), 2) as recognized,
            round(sum(received), 2) as received,
            round(sum(pending), 2) as pending,
            round(sum(gross_usd), 2) as gross_usd,
            round(sum(public._amount_to_usd(recognized, currency)), 2) as revenue_usd,
            round(sum(public._amount_to_usd(received, currency)), 2) as received_usd
          from base
          group by package_id, package_code, package_name, currency
        ) x
      ),
      'by_day', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'day', day,
          'sales_count', sales_count,
          'gross_usd', gross_usd,
          'revenue_usd', revenue_usd,
          'commission_usd', commission_usd,
          'received_usd', received_usd
        ) order by day), '[]'::jsonb)
        from (
          select
            day,
            count(*)::int as sales_count,
            round(sum(gross_usd), 2) as gross_usd,
            round(sum(public._amount_to_usd(recognized, currency)), 2) as revenue_usd,
            round(sum(commission_usd), 2) as commission_usd,
            round(sum(public._amount_to_usd(received, currency)), 2) as received_usd
          from base
          group by day
        ) x
      )
    )
  );
end;
$$;

grant execute on function public.admin_package_finance_report(date, date) to authenticated;
