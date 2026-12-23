-- 139: fecha o feed pago com catálogo inicial, compra com comprovativo,
-- entrega server-side, fecho diário e administração. O feed pago é distinto
-- dos pontos e do pagamento legado por visualização.

alter table public.finance_settings
  add column if not exists paid_feed_reward_per_view_aoa numeric(14, 2) not null default 4
    check (paid_feed_reward_per_view_aoa >= 0);

alter table public.paid_feed_earnings
  add column if not exists earning_id uuid unique references public.user_earnings (id) on delete set null;

create unique index if not exists user_earnings_paid_feed_source_key
  on public.user_earnings (source_type, source_id)
  where source_type = 'paid_feed' and source_id is not null;

-- Catálogo inicial configurável. Os preços são uma proposta operacional;
-- o administrador pode alterá-los no ecrã Feed pago.
insert into public.viewer_packages
  (code, name, description, price_amount, currency, duration_days,
   daily_paid_views, reward_mode, is_active, sort_order)
values
  ('viewer_week', 'Pacote semanal',
   'Acesso ao feed pago durante 7 dias, até 10 anúncios pagos por dia.',
   500, 'AOA', 7, 10, 'cash', true, 10),
  ('viewer_month', 'Pacote mensal',
   'Acesso ao feed pago durante 30 dias, até 10 anúncios pagos por dia.',
   2000, 'AOA', 30, 10, 'cash', true, 20)
on conflict (code) do nothing;

-- A linha de conclusão herda a natureza e o valor da linha de início.
create or replace function public._inherit_paid_feed_distribution()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_start public.ad_distributions;
begin
  if new.event = 'start' then
    return new;
  end if;
  select * into v_start
  from public.ad_distributions
  where session_token = new.session_token
    and event = 'start'
  order by created_at desc
  limit 1;
  if v_start.id is not null then
    new.feed_type := v_start.feed_type;
    new.viewer_package_id := v_start.viewer_package_id;
    new.package_purchase_id := coalesce(new.package_purchase_id, v_start.package_purchase_id);
    new.paid_reward_amount := v_start.paid_reward_amount;
  end if;
  return new;
end;
$$;

-- O trigger de pontos já ignora feed pago. Este bloco impede também que o
-- pagamento legado por visualização seja criado para uma distribuição paga.
create or replace function public._block_legacy_distribution_earning()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_enabled boolean;
begin
  if new.source_type = 'distribution' then
    if exists (
      select 1 from public.ad_distributions
      where id = new.source_id and feed_type = 'paid'
    ) then
      return null;
    end if;
    select points_model_enabled into v_enabled from public.finance_settings where id = 1;
    if coalesce(v_enabled, true) then
      return null;
    end if;
  end if;
  return new;
end;
$$;

-- Estado do pacote e da compra pendente, para a página de pontos.
create or replace function public.my_viewer_package()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_purchase public.viewer_package_purchases;
  v_pending public.viewer_package_purchases;
  v_package public.viewer_packages;
  v_settings public.finance_settings;
  v_used integer := 0;
  v_day date := (now() at time zone 'Africa/Luanda')::date;
begin
  if v_uid is null then
    raise exception 'Sessão necessária.' using errcode = '42501';
  end if;
  select * into v_settings from public.finance_settings where id = 1;

  update public.viewer_package_purchases
  set status = 'expired'
  where user_id = v_uid and status = 'active' and expires_at <= now();

  select * into v_purchase
  from public.viewer_package_purchases
  where user_id = v_uid and status = 'active'
    and starts_at <= now() and expires_at > now()
  order by expires_at desc
  limit 1;

  select * into v_pending
  from public.viewer_package_purchases
  where user_id = v_uid and status in ('requested', 'proof_submitted', 'rejected')
  order by created_at desc
  limit 1;

  if v_purchase.id is null then
    return jsonb_build_object(
      'active', false,
      'purchase', null,
      'package', null,
      'pending_purchase', case when v_pending.id is null then null else to_jsonb(v_pending) end,
      'feed_enabled', coalesce(v_settings.paid_feed_enabled, false),
      'reward_per_view', coalesce(v_settings.paid_feed_reward_per_view_aoa, 0)
    );
  end if;

  select * into v_package from public.viewer_packages where id = v_purchase.package_id;
  select count(*) into v_used
  from public.ad_distributions
  where user_id = v_uid
    and viewer_package_id = v_purchase.id
    and feed_type = 'paid'
    and event = 'start'
    and (created_at at time zone 'Africa/Luanda')::date = v_day;
  return jsonb_build_object(
    'active', true,
    'purchase', to_jsonb(v_purchase),
    'package', to_jsonb(v_package),
    'used_today', v_used,
    'remaining_today', greatest(0, least(v_purchase.daily_paid_views, coalesce(v_settings.paid_feed_daily_limit, 10)) - v_used),
    'pending_purchase', case when v_pending.id is null then null else to_jsonb(v_pending) end,
    'feed_enabled', coalesce(v_settings.paid_feed_enabled, false),
    'reward_per_view', coalesce(v_settings.paid_feed_reward_per_view_aoa, 0)
  );
end;
$$;

create or replace function public.purchase_viewer_package(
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
declare
  v_uid uuid := auth.uid();
  v_package public.viewer_packages;
  v_purchase public.viewer_package_purchases;
begin
  if v_uid is null then
    raise exception 'Sessão necessária.' using errcode = '42501';
  end if;
  if not coalesce((select paid_feed_enabled from public.finance_settings where id = 1), false) then
    raise exception 'O feed pago está temporariamente indisponível.' using errcode = 'P0001';
  end if;
  select * into v_package from public.viewer_packages where id = p_package_id and is_active;
  if v_package.id is null then
    raise exception 'Pacote de espectador indisponível.' using errcode = 'P0001';
  end if;
  if length(trim(coalesce(p_reference, ''))) < 4 then
    raise exception 'Indique a referência da transferência.' using errcode = 'P0001';
  end if;
  if p_paid_on is null or p_paid_on > current_date then
    raise exception 'Indique uma data de transferência válida.' using errcode = 'P0001';
  end if;
  if coalesce(trim(p_proof_path), '') = '' then
    raise exception 'Anexe o comprovativo.' using errcode = 'P0001';
  end if;
  if not exists (
    select 1 from storage.objects
    where bucket_id = 'package-proofs' and name = trim(p_proof_path)
  ) then
    raise exception 'O comprovativo não foi encontrado no armazenamento.' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.viewer_package_purchases
    where user_id = v_uid and status in ('requested', 'proof_submitted', 'active')
  ) then
    raise exception 'Já tem um pacote de espectador pendente ou ativo.' using errcode = 'P0001';
  end if;

  insert into public.viewer_package_purchases
    (user_id, package_id, package_code, package_name, amount, currency,
     status, reference, paid_on, proof_path, duration_days, daily_paid_views, reward_mode)
  values
    (v_uid, v_package.id, v_package.code, v_package.name, v_package.price_amount,
     v_package.currency, 'proof_submitted', trim(p_reference), p_paid_on,
     trim(p_proof_path), v_package.duration_days, v_package.daily_paid_views, v_package.reward_mode)
  returning * into v_purchase;

  perform public.write_audit(
    'viewer_package.purchase_submitted', 'viewer_package_purchases', v_purchase.id,
    trim(p_reference), null, to_jsonb(v_purchase)
  );
  return to_jsonb(v_purchase);
end;
$$;

-- Aprovação: ativa o acesso e reconhece a receita da plataforma. O valor é
-- repartido como os restantes produtos da empresa; o feed pago é depois pago
-- pelo fecho diário.
create or replace function public.admin_review_viewer_package_purchase(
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
  v_purchase public.viewer_package_purchases;
  v_settings public.finance_settings;
  v_before jsonb;
  v_tax numeric := 0;
  v_participants numeric := 0;
  v_profit numeric := 0;
  v_revenue_id uuid;
begin
  if not public.can_finance(auth.uid()) then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  if p_decision not in ('active', 'rejected') then
    raise exception 'Decisão inválida.' using errcode = 'P0001';
  end if;
  select * into v_purchase from public.viewer_package_purchases where id = p_id for update;
  if v_purchase.id is null then
    raise exception 'Compra não encontrada.' using errcode = 'P0001';
  end if;
  if v_purchase.status not in ('requested', 'proof_submitted') then
    raise exception 'Esta compra já foi decidida.' using errcode = 'P0001';
  end if;
  if p_decision = 'rejected' and length(trim(coalesce(p_reason, ''))) < 3 then
    raise exception 'Indique o motivo da rejeição.' using errcode = 'P0001';
  end if;
  if p_decision = 'active' then
    if v_purchase.proof_path is null or not exists (
      select 1 from storage.objects
      where bucket_id = 'package-proofs' and name = v_purchase.proof_path
    ) then
      raise exception 'O comprovativo não foi encontrado no armazenamento.' using errcode = 'P0001';
    end if;
  end if;

  select * into v_settings from public.finance_settings where id = 1;
  v_before := to_jsonb(v_purchase);
  update public.viewer_package_purchases
  set status = p_decision,
      review_reason = case when p_decision = 'rejected' then trim(p_reason) else null end,
      starts_at = case when p_decision = 'active' then now() else starts_at end,
      expires_at = case when p_decision = 'active' then now() + make_interval(days => v_purchase.duration_days) else expires_at end,
      reviewed_by = auth.uid(),
      reviewed_at = now()
  where id = p_id
  returning * into v_purchase;

  if p_decision = 'active' then
    insert into public.company_revenues
      (company_name, amount, currency, amount_usd, reference, received_on, notes,
       created_by, source_type, source_id)
    values
      ('TikTok CashPay', v_purchase.amount, v_purchase.currency,
       round(public._amount_to_usd(v_purchase.amount, v_purchase.currency), 2),
       v_purchase.reference, current_date,
       'Receita de pacote de espectador ' || v_purchase.package_name,
       auth.uid(), 'viewer_package_purchase', v_purchase.id)
    returning id into v_revenue_id;

    if coalesce(v_settings.company_model_enabled, true) then
      v_tax := round(v_purchase.amount * v_settings.company_vault_tax_pct / 100, 2);
      v_participants := round(v_purchase.amount * v_settings.company_vault_participants_pct / 100, 2);
      v_profit := round(v_purchase.amount - v_tax - v_participants, 2);
      if v_tax > 0 then
        perform public._post_financial_transaction(
          'company_revenue', 'viewer_package_purchases', v_purchase.id,
          'Pacote de espectador · imposto', v_purchase.currency,
          'viewer_package:' || v_purchase.id::text || ':company_tax',
          'company_clearing', 'company_tax', v_tax
        );
      end if;
      if v_participants > 0 then
        perform public._post_financial_transaction(
          'company_revenue', 'viewer_package_purchases', v_purchase.id,
          'Pacote de espectador · participantes', v_purchase.currency,
          'viewer_package:' || v_purchase.id::text || ':company_participants',
          'company_clearing', 'company_participants', v_participants
        );
      end if;
      if v_profit > 0 then
        perform public._post_financial_transaction(
          'company_revenue', 'viewer_package_purchases', v_purchase.id,
          'Pacote de espectador · lucro', v_purchase.currency,
          'viewer_package:' || v_purchase.id::text || ':company_profit',
          'company_clearing', 'company_profit', v_profit
        );
      end if;
    else
      perform public._post_financial_transaction(
        'purchase_confirmed', 'viewer_package_purchases', v_purchase.id,
        'Receita de pacote de espectador', v_purchase.currency,
        'viewer_package:' || v_purchase.id::text || ':revenue',
        'platform_profit', 'platform_revenue', v_purchase.amount
      );
    end if;

    perform public.write_audit(
      'finance.viewer_package_revenue', 'company_revenues', v_revenue_id,
      'Receita de pacote de espectador', v_before,
      jsonb_build_object(
        'purchase_id', v_purchase.id,
        'tax', v_tax,
        'participants', v_participants,
        'profit', v_profit,
        'currency', v_purchase.currency
      )
    );
  end if;

  perform public.write_audit(
    'viewer_package.purchase_' || p_decision, 'viewer_package_purchases', p_id,
    trim(coalesce(p_reason, '')), v_before, to_jsonb(v_purchase)
  );
  return to_jsonb(v_purchase);
end;
$$;

-- Seleção de um anúncio pago. O cliente recebe apenas o token; o valor, o
-- limite diário e a propriedade do pacote são decididos no servidor.
create or replace function public.next_paid_ad(p_viewer_ref text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_settings public.finance_settings;
  v_rules public.distribution_rules;
  v_purchase public.viewer_package_purchases;
  v_advertiser_package public.package_purchases;
  v_ad_id uuid;
  v_store_id uuid;
  v_advertiser_package_id uuid;
  v_token uuid;
  v_used integer := 0;
  v_limit integer;
  v_reward numeric;
  v_audience_ref text;
  v_day date := (now() at time zone 'Africa/Luanda')::date;
  v_day_start timestamptz;
  v_day_end timestamptz;
  v_attempt integer;
  v_excluded_ads uuid[] := '{}';
begin
  if v_uid is null then
    raise exception 'Sessão necessária.' using errcode = '42501';
  end if;
  if coalesce(trim(p_viewer_ref), '') = '' then
    raise exception 'Identificador de audiência ausente.' using errcode = 'P0001';
  end if;
  select * into v_settings from public.finance_settings where id = 1;
  if not coalesce(v_settings.paid_feed_enabled, false) then
    raise exception 'O feed pago está desativado.' using errcode = 'P0001';
  end if;

  select * into v_purchase
  from public.viewer_package_purchases
  where user_id = v_uid and status = 'active'
    and starts_at <= now() and expires_at > now()
  order by expires_at desc
  limit 1
  for update;
  if v_purchase.id is null then
    raise exception 'É necessário um pacote de espectador ativo.' using errcode = 'P0001';
  end if;
  if coalesce(v_purchase.reward_mode, 'cash') <> 'cash' then
    raise exception 'O modo points_cash ainda não está disponível.' using errcode = 'P0001';
  end if;

  select * into v_rules from public.distribution_rules where id = 1;
  v_day_start := (v_day::timestamp at time zone 'Africa/Luanda');
  v_day_end := ((v_day + 1)::timestamp at time zone 'Africa/Luanda');
  select count(*) into v_used
  from public.ad_distributions
  where viewer_package_id = v_purchase.id
    and feed_type = 'paid'
    and event = 'start'
    and created_at >= v_day_start and created_at < v_day_end;
  v_limit := least(v_purchase.daily_paid_views, coalesce(v_settings.paid_feed_daily_limit, 10));
  if v_used >= v_limit then
    return jsonb_build_object('ad', null, 'reason', 'Limite diário do feed pago atingido.');
  end if;

  v_reward := round(
    coalesce(v_settings.paid_feed_reward_per_view_aoa, 4)
      * public._units_per_usd(v_purchase.currency)
      / nullif(public._units_per_usd('AOA'), 0),
    2
  );
  if v_reward <= 0 then
    raise exception 'A recompensa do feed pago não está configurada.' using errcode = 'P0001';
  end if;

  v_audience_ref := public._audience_ref(p_viewer_ref);
  perform pg_advisory_xact_lock(hashtextextended('next_paid_ad:' || v_audience_ref, 0));

  for v_attempt in 1..12 loop
    v_ad_id := null;
    v_store_id := null;
    v_advertiser_package_id := null;

    select a.id, a.store_id, pp.id
      into v_ad_id, v_store_id, v_advertiser_package_id
    from public.ads a
    join public.stores s on s.id = a.store_id
    join lateral (
      select p.id
      from public.package_purchases p
      where p.ad_id = a.id
        and p.status = 'confirmed'
        and p.views_remaining > 0
        and p.starts_at is not null
        and p.starts_at <= now()
        and p.expires_at > now()
        and (
          p.views_daily = 0 or (
            select count(*) from public.ad_distributions d3
            where d3.package_purchase_id = p.id
              and d3.event = 'start'
              and d3.created_at >= v_day_start and d3.created_at < v_day_end
          ) < p.views_daily
        )
      order by p.expires_at asc, p.created_at asc
      limit 1
    ) pp on true
    where a.status = 'active'
      and s.status = 'active'
      and (s.is_house or s.subscription_expires_at is null or s.subscription_expires_at > now())
      and not (a.id = any(v_excluded_ads))
      and not exists (
        select 1 from public.ad_distributions d
        where d.ad_id = a.id
          and coalesce(d.audience_ref, d.viewer_ref) = v_audience_ref
          and d.feed_type = 'paid'
          and d.event = 'start'
          and d.created_at >= v_day_start and d.created_at < v_day_end
      )
      and (
        select count(*) from public.ad_distributions d
        where d.ad_id = a.id
          and coalesce(d.audience_ref, d.viewer_ref) = v_audience_ref
          and d.event = 'start'
          and d.created_at > now() - interval '1 hour'
      ) < coalesce(v_rules.frequency_cap_per_hour, 100)
    order by
      (select max(d.created_at) from public.ad_distributions d
       where d.ad_id = a.id and coalesce(d.audience_ref, d.viewer_ref) = v_audience_ref) asc nulls first,
      random()
    limit 1;

    if v_ad_id is null then
      exit;
    end if;

    select * into v_advertiser_package
    from public.package_purchases
    where id = v_advertiser_package_id
    for update;
    if v_advertiser_package.id is null
       or v_advertiser_package.status <> 'confirmed'
       or v_advertiser_package.views_remaining <= 0
       or v_advertiser_package.starts_at is null
       or v_advertiser_package.starts_at > now()
       or v_advertiser_package.expires_at <= now() then
      v_excluded_ads := array_append(v_excluded_ads, v_ad_id);
      continue;
    end if;

    insert into public.ad_distributions
      (ad_id, store_id, event, watched_seconds, viewer_ref, audience_ref,
       package_purchase_id, feed_type, viewer_package_id, paid_reward_amount)
    values
      (v_ad_id, v_store_id, 'start', 0, p_viewer_ref, v_audience_ref,
       v_advertiser_package_id, 'paid', v_purchase.id, v_reward)
    returning session_token into v_token;

    update public.package_purchases
    set views_remaining = views_remaining - 1
    where id = v_advertiser_package_id;

    return jsonb_build_object(
      'ad', public._ad_json(v_ad_id),
      'distribution_token', v_token,
      'feed_type', 'paid',
      'paid_reward_amount', v_reward,
      'paid_reward_currency', v_purchase.currency,
      'remaining_today', greatest(0, v_limit - v_used - 1),
      'reason', 'Anúncio pago selecionado para o pacote de espectador.'
    );
  end loop;

  return jsonb_build_object(
    'ad', null,
    'reason', 'Sem anúncios pagos elegíveis neste momento. O feed grátis continua disponível.'
  );
end;
$$;

-- Fecho diário: cria o extrato imutável e credita o valor na carteira.
create or replace function public._close_paid_feed_day(p_user_id uuid, p_day date)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_purchase public.viewer_package_purchases;
  v_settings public.finance_settings;
  v_views integer := 0;
  v_gross numeric := 0;
  v_statement public.paid_feed_daily_statements;
  v_currency text;
  v_earning_id uuid;
  v_feed_earning public.paid_feed_earnings;
begin
  select * into v_purchase
  from public.viewer_package_purchases
  where user_id = p_user_id and status in ('active', 'expired')
    and starts_at <= (p_day + 1)::timestamp at time zone 'Africa/Luanda'
    and expires_at > p_day::timestamp at time zone 'Africa/Luanda'
  order by expires_at desc
  limit 1;
  if v_purchase.id is null then
    return jsonb_build_object('created', false, 'reason', 'Sem pacote ativo no dia.');
  end if;
  v_currency := v_purchase.currency;
  select * into v_settings from public.finance_settings where id = 1;

  select count(*), coalesce(sum(paid_reward_amount), 0)
  into v_views, v_gross
  from public.ad_distributions
  where user_id = p_user_id
    and feed_type = 'paid'
    and event = 'complete'
    and viewer_package_id = v_purchase.id
    and (created_at at time zone 'Africa/Luanda')::date = p_day;

  insert into public.paid_feed_daily_statements
    (user_id, day, viewer_package_id, paid_views, gross_amount, package_daily_cost,
     adjustments, net_amount, currency, status, closed_at)
  values
    (p_user_id, p_day, v_purchase.id, v_views, v_gross,
     round(v_purchase.amount / greatest(v_purchase.duration_days, 1), 2),
     0, v_gross, v_currency, 'closed', now())
  on conflict (user_id, day) do nothing
  returning * into v_statement;

  if v_statement.id is null then
    select * into v_statement from public.paid_feed_daily_statements
    where user_id = p_user_id and day = p_day;
  end if;

  if v_gross > 0 then
    insert into public.paid_feed_earnings
      (user_id, statement_id, amount, currency, status)
    values
      (p_user_id, v_statement.id, v_gross, v_currency, 'available')
    on conflict (statement_id) do nothing
    returning * into v_feed_earning;

    if v_feed_earning.id is null then
      select * into v_feed_earning from public.paid_feed_earnings
      where statement_id = v_statement.id;
    end if;

    if v_feed_earning.id is not null then
      select id into v_earning_id from public.user_earnings
      where source_type = 'paid_feed' and source_id = v_statement.id;

      if v_earning_id is null then
        insert into public.user_earnings
          (user_id, amount, currency, status, source_type, source_id, description, approved_at)
        values
          (p_user_id, v_gross, v_currency, 'approved', 'paid_feed',
           v_statement.id, 'Feed pago de ' || p_day::text, now())
        on conflict do nothing
        returning id into v_earning_id;

        if v_earning_id is null then
          select id into v_earning_id from public.user_earnings
          where source_type = 'paid_feed' and source_id = v_statement.id;
        end if;
      end if;

      if v_earning_id is not null then
        update public.paid_feed_earnings
        set earning_id = v_earning_id
        where statement_id = v_statement.id and earning_id is null;

        begin
          if coalesce(v_settings.company_model_enabled, true) then
            perform public._pay_company_participant(
              v_gross, v_currency, 'user_earnings', v_earning_id,
              'Feed pago de ' || p_day::text
            );
          else
            perform public._post_financial_transaction(
              'user_earning', 'user_earnings', v_earning_id,
              'Feed pago de ' || p_day::text, v_currency,
              'paid_feed:' || v_statement.id::text || ':earning',
              'platform_expense', 'user_wallet_liability', v_gross
            );
          end if;
        exception when others then
          perform public._post_financial_transaction(
            'user_earning', 'user_earnings', v_earning_id,
            'Feed pago de ' || p_day::text, v_currency,
            'paid_feed:' || v_statement.id::text || ':earning',
            'platform_expense', 'user_wallet_liability', v_gross
          );
        end;
      end if;
    end if;
  end if;

  return to_jsonb(v_statement);
end;
$$;

create or replace function public.close_paid_feed_days(p_day date default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_day date := coalesce(p_day, (now() at time zone 'Africa/Luanda')::date - 1);
  v_users integer := 0;
  v_row record;
begin
  if v_day >= (now() at time zone 'Africa/Luanda')::date then
    raise exception 'Só é possível fechar dias anteriores.' using errcode = 'P0001';
  end if;
  for v_row in
    select distinct user_id
    from public.ad_distributions
    where feed_type = 'paid' and event = 'complete'
      and (created_at at time zone 'Africa/Luanda')::date = v_day
  loop
    perform public._close_paid_feed_day(v_row.user_id, v_day);
    v_users := v_users + 1;
  end loop;
  return jsonb_build_object('day', v_day, 'users', v_users);
end;
$$;

create or replace function public.my_paid_feed_summary()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_settings public.finance_settings;
  v_row record;
begin
  if v_uid is null then
    raise exception 'Sessão necessária.' using errcode = '42501';
  end if;
  select * into v_settings from public.finance_settings where id = 1;

  for v_row in
    select distinct (created_at at time zone 'Africa/Luanda')::date as day
    from public.ad_distributions
    where user_id = v_uid and feed_type = 'paid' and event = 'complete'
      and (created_at at time zone 'Africa/Luanda')::date < (now() at time zone 'Africa/Luanda')::date
      and not exists (
        select 1 from public.paid_feed_daily_statements s
        where s.user_id = v_uid and s.day = (ad_distributions.created_at at time zone 'Africa/Luanda')::date
      )
  loop
    perform public._close_paid_feed_day(v_uid, v_row.day);
  end loop;

  return jsonb_build_object(
    'viewer_package', public.my_viewer_package(),
    'paid_feed_enabled', coalesce(v_settings.paid_feed_enabled, false),
    'reward_per_view', coalesce(v_settings.paid_feed_reward_per_view_aoa, 0),
    'statements', coalesce((
      select jsonb_agg(to_jsonb(s) order by s.day desc)
      from public.paid_feed_daily_statements s
      where s.user_id = v_uid
      order by s.day desc
      limit 30
    ), '[]'::jsonb),
    'earnings', coalesce((
      select jsonb_agg(to_jsonb(e) order by e.created_at desc)
      from public.paid_feed_earnings e
      where e.user_id = v_uid
      order by e.created_at desc
      limit 50
    ), '[]'::jsonb)
  );
end;
$$;

-- Administração: catálogo, compras e configuração.
create or replace function public.admin_viewer_packages()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.can_finance(auth.uid()) then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(to_jsonb(p) order by p.sort_order, p.created_at)
    from public.viewer_packages p
  ), '[]'::jsonb);
end;
$$;

create or replace function public.admin_save_viewer_package(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_row public.viewer_packages;
  v_code text := trim(coalesce(p_payload ->> 'code', ''));
  v_name text := trim(coalesce(p_payload ->> 'name', ''));
  v_description text := coalesce(p_payload ->> 'description', '');
  v_price numeric := coalesce((p_payload ->> 'price_amount')::numeric, 0);
  v_currency text := upper(trim(coalesce(p_payload ->> 'currency', 'AOA')));
  v_duration integer := coalesce((p_payload ->> 'duration_days')::integer, 7);
  v_daily integer := coalesce((p_payload ->> 'daily_paid_views')::integer, 10);
  v_reward_mode text := coalesce(p_payload ->> 'reward_mode', 'cash');
  v_active boolean := coalesce((p_payload ->> 'is_active')::boolean, false);
  v_sort integer := coalesce((p_payload ->> 'sort_order')::integer, 0);
begin
  if not public.can_finance(auth.uid()) then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  if length(v_code) < 3 or length(v_name) < 3 then
    raise exception 'Código e nome são obrigatórios.' using errcode = 'P0001';
  end if;
  if v_price <= 0 then
    raise exception 'O preço tem de ser positivo.' using errcode = 'P0001';
  end if;
  if v_duration < 7 or v_duration > 365 then
    raise exception 'A duração tem de estar entre 7 e 365 dias.' using errcode = 'P0001';
  end if;
  if v_daily < 1 or v_daily > 1000 then
    raise exception 'O limite diário tem de estar entre 1 e 1000.' using errcode = 'P0001';
  end if;
  if v_reward_mode <> 'cash' then
    raise exception 'O modo points_cash ainda não está disponível.' using errcode = 'P0001';
  end if;

  if p_payload ? 'id' and nullif(p_payload ->> 'id', '') is not null then
    v_id := (p_payload ->> 'id')::uuid;
    update public.viewer_packages
    set code = v_code, name = v_name, description = v_description,
        price_amount = v_price, currency = v_currency, duration_days = v_duration,
        daily_paid_views = v_daily, reward_mode = v_reward_mode,
        is_active = v_active, sort_order = v_sort
    where id = v_id
    returning * into v_row;
    if v_row.id is null then
      raise exception 'Pacote não encontrado.' using errcode = 'P0001';
    end if;
  else
    insert into public.viewer_packages
      (code, name, description, price_amount, currency, duration_days,
       daily_paid_views, reward_mode, is_active, sort_order)
    values
      (v_code, v_name, v_description, v_price, v_currency, v_duration,
       v_daily, v_reward_mode, v_active, v_sort)
    returning * into v_row;
  end if;

  perform public.write_audit(
    'viewer_package.saved', 'viewer_packages', v_row.id,
    v_row.code, null, to_jsonb(v_row)
  );
  return to_jsonb(v_row);
end;
$$;

create or replace function public.admin_viewer_package_purchases()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.can_finance(auth.uid()) then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', p.id,
      'user_id', p.user_id,
      'user_name', pr.full_name,
      'user_email', pr.email,
      'package_id', p.package_id,
      'package_code', p.package_code,
      'package_name', p.package_name,
      'amount', p.amount,
      'currency', p.currency,
      'status', p.status,
      'reference', p.reference,
      'paid_on', p.paid_on,
      'proof_path', p.proof_path,
      'starts_at', p.starts_at,
      'expires_at', p.expires_at,
      'duration_days', p.duration_days,
      'daily_paid_views', p.daily_paid_views,
      'reward_mode', p.reward_mode,
      'review_reason', p.review_reason,
      'created_at', p.created_at
    ) order by p.created_at desc)
    from (
      select * from public.viewer_package_purchases
      order by created_at desc
      limit 200
    ) p
    join public.profiles pr on pr.id = p.user_id
  ), '[]'::jsonb);
end;
$$;

create or replace function public.admin_paid_feed_settings()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_settings public.finance_settings;
begin
  if not public.can_finance(auth.uid()) then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  select * into v_settings from public.finance_settings where id = 1;
  return jsonb_build_object(
    'paid_feed_enabled', coalesce(v_settings.paid_feed_enabled, false),
    'paid_feed_reward_per_view_aoa', coalesce(v_settings.paid_feed_reward_per_view_aoa, 0),
    'paid_feed_daily_limit', coalesce(v_settings.paid_feed_daily_limit, 10)
  );
end;
$$;

create or replace function public.admin_save_paid_feed_settings(
  p_enabled boolean,
  p_reward_aoa numeric,
  p_daily_limit integer
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_settings public.finance_settings;
begin
  if not public.can_finance(auth.uid()) then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  if p_reward_aoa is null or p_reward_aoa < 0 then
    raise exception 'A recompensa não pode ser negativa.' using errcode = 'P0001';
  end if;
  if p_daily_limit is null or p_daily_limit < 1 or p_daily_limit > 1000 then
    raise exception 'O limite diário tem de estar entre 1 e 1000.' using errcode = 'P0001';
  end if;
  update public.finance_settings
  set paid_feed_enabled = coalesce(p_enabled, false),
      paid_feed_reward_per_view_aoa = p_reward_aoa,
      paid_feed_daily_limit = p_daily_limit
  where id = 1
  returning * into v_settings;
  perform public.write_audit(
    'finance.paid_feed_settings', 'finance_settings', 1,
    'Configuração do feed pago', null,
    jsonb_build_object(
      'paid_feed_enabled', v_settings.paid_feed_enabled,
      'paid_feed_reward_per_view_aoa', v_settings.paid_feed_reward_per_view_aoa,
      'paid_feed_daily_limit', v_settings.paid_feed_daily_limit
    )
  );
  return jsonb_build_object(
    'paid_feed_enabled', v_settings.paid_feed_enabled,
    'paid_feed_reward_per_view_aoa', v_settings.paid_feed_reward_per_view_aoa,
    'paid_feed_daily_limit', v_settings.paid_feed_daily_limit
  );
end;
$$;

-- Permissões.
revoke all on function public.my_viewer_package() from public, anon;
revoke all on function public.purchase_viewer_package(uuid, text, date, text) from public, anon;
revoke all on function public.admin_review_viewer_package_purchase(uuid, text, text) from public, anon;
revoke all on function public.next_paid_ad(text) from public, anon;
revoke all on function public._close_paid_feed_day(uuid, date) from public, anon, authenticated;
revoke all on function public.close_paid_feed_days(date) from public, anon, authenticated;
revoke all on function public.admin_viewer_packages() from public, anon;
revoke all on function public.admin_save_viewer_package(jsonb) from public, anon;
revoke all on function public.admin_viewer_package_purchases() from public, anon;
revoke all on function public.admin_paid_feed_settings() from public, anon;
revoke all on function public.admin_save_paid_feed_settings(boolean, numeric, integer) from public, anon;

grant execute on function public.my_viewer_package() to authenticated;
grant execute on function public.purchase_viewer_package(uuid, text, date, text) to authenticated;
grant execute on function public.next_paid_ad(text) to authenticated;
grant execute on function public.my_paid_feed_summary() to authenticated;
grant execute on function public.admin_review_viewer_package_purchase(uuid, text, text) to authenticated;
grant execute on function public.admin_viewer_packages() to authenticated;
grant execute on function public.admin_save_viewer_package(jsonb) to authenticated;
grant execute on function public.admin_viewer_package_purchases() to authenticated;
grant execute on function public.admin_paid_feed_settings() to authenticated;
grant execute on function public.admin_save_paid_feed_settings(boolean, numeric, integer) to authenticated;

-- Fecho automático às 23:59:59 de Africa/Luanda (22:59 UTC).
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    execute 'create extension if not exists pg_cron';
    if exists (select 1 from cron.job where jobname = 'close-paid-feed-daily') then
      perform cron.unschedule('close-paid-feed-daily');
    end if;
    perform cron.schedule(
      'close-paid-feed-daily',
      '59 22 * * *',
      $cron$select public.close_paid_feed_days();$cron$
    );
  end if;
end $$;

notify pgrst, 'reload schema';
