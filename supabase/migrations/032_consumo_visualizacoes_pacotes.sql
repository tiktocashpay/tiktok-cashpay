-- TikTok CashPay — 032 — Consumo das visualizações de pacotes
-- Cada início de anúncio financiado por um pacote desconta uma visualização.
-- O pacote pode ser associado a um anúncio do comprador no momento da compra.

alter table public.package_purchases
  add column if not exists ad_id uuid references public.ads (id) on delete set null;

alter table public.ad_distributions
  add column if not exists package_purchase_id uuid references public.package_purchases (id) on delete set null;

create index if not exists package_purchases_ad_idx
  on public.package_purchases (ad_id, status, expires_at);
create index if not exists distributions_package_idx
  on public.ad_distributions (package_purchase_id, created_at desc);
create unique index if not exists store_obligations_package_source_key
  on public.store_financial_obligations (source_type, source_id)
  where source_type = 'package_purchase' and source_id is not null;

create or replace function public.my_ads()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((
    select jsonb_agg(to_jsonb(v) order by v.created_at desc)
    from public.v_ads_full v
    where public.is_store_member(v.store_id, auth.uid())
  ), '[]'::jsonb);
$$;

grant execute on function public.my_ads() to authenticated;

create or replace function public.purchase_package_v2(
  p_store_id uuid,
  p_package_id uuid,
  p_reference text,
  p_paid_on date,
  p_proof_path text,
  p_ad_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_store public.stores;
  v_package public.ad_packages;
  v_offer public.store_package_offers;
  v_account public.store_payout_accounts;
  v_ad public.ads;
  v_purchase public.package_purchases;
  v_profile public.profiles;
begin
  if v_user is null then
    raise exception 'Sessão necessária.' using errcode = '42501';
  end if;
  select * into v_store from public.stores where id = p_store_id and status = 'active';
  if v_store.id is null then
    raise exception 'Loja indisponível.' using errcode = 'P0001';
  end if;
  if v_store.owner_id = v_user then
    raise exception 'Não pode comprar pacotes da sua própria loja.' using errcode = 'P0001';
  end if;
  select * into v_package from public.ad_packages where id = p_package_id and is_active;
  if v_package.id is null then
    raise exception 'Pacote indisponível.' using errcode = 'P0001';
  end if;
  select * into v_offer
  from public.store_package_offers
  where store_id = p_store_id and package_id = p_package_id and is_active;
  if v_offer.store_id is null then
    raise exception 'Esta loja não está a revender o pacote.' using errcode = 'P0001';
  end if;
  select * into v_account
  from public.store_payout_accounts
  where store_id = p_store_id and status = 'verified';
  if v_account.id is null then
    raise exception 'A loja ainda não tem conta de recebimento verificada.' using errcode = 'P0001';
  end if;
  if p_ad_id is not null then
    select * into v_ad from public.ads where id = p_ad_id;
    if v_ad.id is null or not public.is_store_member(v_ad.store_id, v_user) then
      raise exception 'O anúncio escolhido não pertence à sua loja.' using errcode = 'P0001';
    end if;
  end if;
  if length(trim(coalesce(p_reference, ''))) < 4 then
    raise exception 'Indique a referência da transferência.' using errcode = 'P0001';
  end if;
  if p_paid_on is null or p_paid_on > current_date then
    raise exception 'Indique uma data de transferência válida.' using errcode = 'P0001';
  end if;
  if coalesce(p_proof_path, '') = '' then
    raise exception 'Anexe o comprovativo.' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.package_purchases
    where buyer_id = v_user
      and store_id = p_store_id
      and package_id = p_package_id
      and status in ('requested', 'proof_submitted')
  ) then
    raise exception 'Já tem uma compra pendente para este pacote.' using errcode = 'P0001';
  end if;

  select * into v_profile from public.profiles where id = v_user;

  insert into public.package_purchases
    (buyer_id, store_id, package_id, ad_id, buyer_name, store_name, store_slug,
     package_name, package_code, amount, currency, status, reference, paid_on,
     proof_path, payment_bank_name, payment_account_holder, payment_account_number,
     views_total, views_daily, duration_days)
  values
    (v_user, p_store_id, p_package_id, p_ad_id, coalesce(v_profile.full_name, ''),
     v_store.name, v_store.slug, v_package.name, v_package.code,
     v_offer.resale_amount, v_offer.currency, 'proof_submitted',
     trim(p_reference), p_paid_on, p_proof_path, v_account.bank_name,
     v_account.account_holder, v_account.account_number, v_package.total_views,
     v_package.daily_views, v_package.duration_days)
  returning * into v_purchase;

  perform public.write_audit(
    'package.purchase_submitted', 'package_purchases', v_purchase.id,
    trim(p_reference), null, to_jsonb(v_purchase)
  );
  return to_jsonb(v_purchase);
end;
$$;

grant execute on function public.purchase_package_v2(uuid, uuid, text, date, text, uuid) to authenticated;

-- Compatibilidade com a assinatura anterior sem anúncio associado.
create or replace function public.purchase_package(
  p_store_id uuid,
  p_package_id uuid,
  p_reference text,
  p_paid_on date,
  p_proof_path text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  return public.purchase_package_v2(
    p_store_id, p_package_id, p_reference, p_paid_on, p_proof_path, null
  );
end;
$$;

grant execute on function public.purchase_package(uuid, uuid, text, date, text) to authenticated;

create or replace function public.my_package_purchases()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((
    select jsonb_agg(
      to_jsonb(p) || jsonb_build_object(
        'ad_title', (select a.title from public.ads a where a.id = p.ad_id)
      )
      order by p.created_at desc
    )
    from public.package_purchases p
    where p.buyer_id = auth.uid()
  ), '[]'::jsonb);
$$;

grant execute on function public.my_package_purchases() to authenticated;

create or replace function public.store_package_purchases(p_store_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not (public.is_store_member(p_store_id, auth.uid()) or public.is_staff(auth.uid())) then
    raise exception 'Sem permissão para esta loja.' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(
      to_jsonb(p) || jsonb_build_object(
        'ad_title', (select a.title from public.ads a where a.id = p.ad_id)
      )
      order by p.created_at desc
    )
    from public.package_purchases p
    where p.store_id = p_store_id
  ), '[]'::jsonb);
end;
$$;

grant execute on function public.store_package_purchases(uuid) to authenticated;

create or replace function public.next_ad(p_viewer_ref text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_rules public.distribution_rules;
  v_ad_id uuid;
  v_package_id uuid;
  v_today date := (now() at time zone 'Africa/Luanda')::date;
  v_total_today bigint;
  v_house_today bigint;
  v_prefer_house boolean;
begin
  if coalesce(trim(p_viewer_ref), '') = '' then
    raise exception 'Identificador de audiência ausente.' using errcode = 'P0001';
  end if;
  select * into v_rules from public.distribution_rules where id = 1;

  select count(*), count(*) filter (where s.is_house)
    into v_total_today, v_house_today
  from public.ad_distributions d
  join public.stores s on s.id = d.store_id
  where d.event = 'start'
    and (d.created_at at time zone 'Africa/Luanda')::date = v_today;

  v_prefer_house := v_total_today = 0
    or (v_house_today::numeric * 100 / greatest(v_total_today, 1)) < v_rules.house_share_pct;

  with candidates as (
    select
      a.id,
      pkg.id as package_purchase_id,
      greatest(0, least(1,
        coalesce(m.completions::numeric / nullif(m.impressions, 0), 0.5)
        - coalesce(m.complaints::numeric / nullif(m.impressions, 0), 0) * 2
      )) as quality,
      coalesce((
        select sum(am.impressions)
        from public.ad_metrics am
        join public.ads aa on aa.id = am.ad_id
        where aa.store_id = a.store_id
      ), 0) as store_impressions,
      coalesce((
        select max(d.created_at)
        from public.ad_distributions d
        where d.ad_id = a.id and d.viewer_ref = p_viewer_ref
      ), 'epoch'::timestamptz) as last_served,
      s.is_house,
      s.daily_start_cap
    from public.ads a
    join public.stores s on s.id = a.store_id
    left join public.ad_metrics m on m.ad_id = a.id
    left join lateral (
      select pp.id
      from public.package_purchases pp
      where pp.ad_id = a.id
        and pp.status = 'confirmed'
        and pp.views_remaining > 0
        and pp.starts_at is not null
        and pp.starts_at <= now()
        and pp.expires_at > now()
        and (
          pp.views_daily = 0
          or (
            select count(*)
            from public.ad_distributions d3
            where d3.package_purchase_id = pp.id
              and d3.event = 'start'
              and (d3.created_at at time zone 'Africa/Luanda')::date = v_today
          ) < pp.views_daily
        )
      order by pp.expires_at asc, pp.created_at asc
      limit 1
    ) pkg on true
    where a.status = 'active'
      and s.status = 'active'
      and (s.is_house or s.subscription_expires_at is null or s.subscription_expires_at > now())
      and (
        select count(*)
        from public.ad_distributions d
        where d.ad_id = a.id and d.viewer_ref = p_viewer_ref and d.event = 'start'
          and d.created_at > now() - interval '1 hour'
      ) < v_rules.frequency_cap_per_hour
      and (
        select count(*)
        from public.ad_distributions d2
        where d2.store_id = a.store_id and d2.event = 'start'
          and (d2.created_at at time zone 'Africa/Luanda')::date = v_today
      ) < s.daily_start_cap
  )
  select id, package_purchase_id into v_ad_id, v_package_id
  from candidates
  order by (package_purchase_id is not null) desc,
           (is_house = v_prefer_house) desc,
           (quality >= v_rules.min_quality_score) desc,
           quality desc,
           store_impressions asc,
           last_served asc,
           random()
  limit 1;

  if v_ad_id is null then
    return jsonb_build_object('ad', null, 'reason', 'Sem anúncios elegíveis ou limite diário atingido.');
  end if;

  insert into public.ad_distributions (ad_id, store_id, event, watched_seconds, viewer_ref, package_purchase_id)
  select a.id, a.store_id, 'start', 0, p_viewer_ref, v_package_id
  from public.ads a
  where a.id = v_ad_id;

  if v_package_id is not null then
    update public.package_purchases
    set views_remaining = greatest(0, views_remaining - 1)
    where id = v_package_id;
  end if;

  return jsonb_build_object(
    'ad', public._ad_json(v_ad_id),
    'reason', case when v_package_id is not null
      then 'Selecionado com visualizações de pacote.'
      else 'Selecionado por qualidade, frequência e quota diária.'
    end
  );
end;
$$;

grant execute on function public.next_ad(text) to anon, authenticated;

-- Receita da plataforma e obrigação da loja na confirmação da compra.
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
        (company_name, amount, currency, amount_usd, reference, received_on, notes, created_by)
      values
        (v_purchase.store_name, v_platform_share, v_purchase.currency,
         round(public._amount_to_usd(v_platform_share, v_purchase.currency), 2),
         v_purchase.reference, current_date,
         'Receita da venda do pacote ' || v_purchase.package_name || '; obrigação criada para cobrança à loja.',
         auth.uid())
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
