-- 118: correções de backend para pendentes de configuração e distribuição.
-- Não altera frontend. Aplicar depois da 117.

-- 0. As funções de trigger das migrações 115 e 117 ficaram executáveis
-- por anon/authenticated. Triggers não precisam de EXECUTE para correr.
revoke all on function public._validate_ad_package_capacity() from public, anon, authenticated;
revoke all on function public._validate_package_purchase_ad() from public, anon, authenticated;
revoke all on function public._sync_package_reward_from_finance() from public, anon, authenticated;
revoke all on function public._sync_packages_reward_from_finance() from public, anon, authenticated;

-- 1. O índice antigo era (country, currency), mas o RPC limpa o preferencial
-- por (country, method). Isso impedia ter IBAN e Multicaixa preferenciais na
-- mesma moeda/país.
drop index if exists public.platform_bank_preferred_idx;
create unique index platform_bank_preferred_idx
  on public.platform_bank_accounts (country, method)
  where is_preferred and status = 'active';

-- 2. O admin financeiro pode submeter a conta de recebimento por uma loja.
-- A revisão continua separada em admin_review_payout_account.
create or replace function public.store_submit_payout_account(
  p_store_id uuid,
  p_bank_name text,
  p_account_holder text,
  p_country text,
  p_currency text,
  p_account_number text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_account public.store_payout_accounts;
  v_before jsonb;
  v_bank_name text := trim(coalesce(p_bank_name, ''));
  v_account_holder text := trim(coalesce(p_account_holder, ''));
  v_country text := trim(coalesce(p_country, ''));
  v_currency text := upper(trim(coalesce(p_currency, '')));
  v_account_number text := upper(regexp_replace(coalesce(p_account_number, ''), '[^A-Za-z0-9]', '', 'g'));
begin
  if not (public.is_store_member(p_store_id, auth.uid()) or public.can_finance(auth.uid())) then
    raise exception 'Sem permissão para esta loja.' using errcode = '42501';
  end if;
  if length(v_bank_name) < 3 or length(v_bank_name) > 120 then
    raise exception 'Indique um banco válido.' using errcode = 'P0001';
  end if;
  if length(v_account_holder) < 3 or length(v_account_holder) > 120 then
    raise exception 'Indique o titular da conta.' using errcode = 'P0001';
  end if;
  if length(v_country) < 2 then
    raise exception 'Indique o país da conta.' using errcode = 'P0001';
  end if;
  if v_currency !~ '^[A-Z]{3}$' or not exists (
    select 1 from public.currency_rates where currency = v_currency
  ) then
    raise exception 'Indique uma moeda suportada.' using errcode = 'P0001';
  end if;
  if length(v_account_number) < 8 or length(v_account_number) > 64 then
    raise exception 'Indique um IBAN ou número de conta válido.' using errcode = 'P0001';
  end if;

  select jsonb_build_object('status', status, 'account_number', account_number)
  into v_before from public.store_payout_accounts where store_id = p_store_id;

  insert into public.store_payout_accounts
    (store_id, bank_name, account_holder, country, currency, account_number, status)
  values
    (p_store_id, v_bank_name, v_account_holder, v_country, v_currency, v_account_number, 'submitted')
  on conflict (store_id) do update
    set bank_name = excluded.bank_name,
        account_holder = excluded.account_holder,
        country = excluded.country,
        currency = excluded.currency,
        account_number = excluded.account_number,
        status = 'submitted',
        review_reason = null,
        reviewed_by = null,
        reviewed_at = null
  returning * into v_account;

  perform public.write_audit('payout_account.submitted', 'store_payout_accounts', v_account.id, null, v_before,
    jsonb_build_object('status', 'submitted', 'bank_name', v_account.bank_name, 'currency', v_account.currency));
  return to_jsonb(v_account);
end;
$$;

grant execute on function public.store_submit_payout_account(uuid, text, text, text, text, text) to authenticated;

-- 3. A conta pública da empresa passa a usar o mesmo fallback da compra:
-- país primeiro e, se não houver, qualquer conta ativa.
create or replace function public.public_company_bank_account(p_country text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select to_jsonb(b)
  from (
    select id, country, bank_name, account_holder, currency, account_number, instructions, updated_at
    from public.platform_bank_accounts
    where status = 'active'
    order by coalesce(country = p_country, false) desc, is_preferred desc, created_at asc
    limit 1
  ) b;
$$;

revoke all on function public.public_company_bank_account(text) from public;
grant execute on function public.public_company_bank_account(text) to anon, authenticated;

-- 4. A prioridade do plano passa a desempatar o feed depois da elegibilidade
-- de qualidade. Pacote pago, externo, quota da casa e qualidade continuam à frente.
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
  v_day_start timestamptz;
  v_day_end timestamptz;
  v_total_today bigint;
  v_house_today bigint;
  v_prefer_house boolean;
  v_token uuid;
begin
  if coalesce(trim(p_viewer_ref), '') = '' then
    raise exception 'Identificador de audiência ausente.' using errcode = 'P0001';
  end if;
  select * into v_rules from public.distribution_rules where id = 1;
  v_day_start := (v_today::timestamp at time zone 'Africa/Luanda');
  v_day_end := ((v_today + 1)::timestamp at time zone 'Africa/Luanda');

  select coalesce(sum(c.starts), 0),
         coalesce(sum(c.starts) filter (where s.is_house), 0)
    into v_total_today, v_house_today
  from public.distribution_daily_counters c
  join public.stores s on s.id = c.store_id
  where c.day = v_today;

  v_prefer_house := v_total_today = 0
    or (v_house_today::numeric * 100 / greatest(v_total_today, 1)) < v_rules.house_share_pct;

  with store_day as materialized (
    select c.store_id, c.starts as starts_today
    from public.distribution_daily_counters c
    where c.day = v_today
  ),
  store_impressions as materialized (
    select a.store_id, coalesce(sum(m.impressions), 0) as impressions
    from public.ads a
    left join public.ad_metrics m on m.ad_id = a.id
    group by a.store_id
  ),
  candidates as (
    select
      a.id,
      pkg.id as package_purchase_id,
      a.is_external,
      greatest(0, least(1,
        coalesce(m.completions::numeric / nullif(m.impressions, 0), 0.5)
        - coalesce(m.complaints::numeric / nullif(m.impressions, 0), 0) * 2
      )) as quality,
      coalesce(si.impressions, 0) as store_impressions,
      coalesce((
        select max(d.created_at)
        from public.ad_distributions d
        where d.ad_id = a.id and d.viewer_ref = p_viewer_ref
      ), 'epoch'::timestamptz) as last_served,
      s.is_house,
      s.daily_start_cap,
      coalesce(sp.priority, 0) as plan_priority
    from public.ads a
    join public.stores s on s.id = a.store_id
    left join public.subscription_plans sp on sp.code = s.plan_code
    left join public.ad_metrics m on m.ad_id = a.id
    left join store_day sd on sd.store_id = a.store_id
    left join store_impressions si on si.store_id = a.store_id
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
              and d3.created_at >= v_day_start and d3.created_at < v_day_end
          ) < pp.views_daily
        )
      order by pp.expires_at asc, pp.created_at asc
      limit 1
    ) pkg on true
    where a.status = 'active'
      and s.status = 'active'
      and (pkg.id is not null or a.is_external or s.is_house)
      and (s.is_house or s.subscription_expires_at is null or s.subscription_expires_at > now())
      and (
        select count(*)
        from public.ad_distributions d
        where d.ad_id = a.id and d.viewer_ref = p_viewer_ref and d.event = 'start'
          and d.created_at > now() - interval '1 hour'
      ) < v_rules.frequency_cap_per_hour
      and coalesce(sd.starts_today, 0) < s.daily_start_cap
  )
  select id, package_purchase_id into v_ad_id, v_package_id
  from candidates
  order by (package_purchase_id is not null) desc,
           (is_external) desc,
           (is_house = v_prefer_house) desc,
           (quality >= v_rules.min_quality_score) desc,
           plan_priority desc,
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
  where a.id = v_ad_id
  returning session_token into v_token;

  if v_package_id is not null then
    update public.package_purchases
    set views_remaining = greatest(0, views_remaining - 1)
    where id = v_package_id;
  end if;

  return jsonb_build_object(
    'ad', public._ad_json(v_ad_id),
    'distribution_token', v_token,
    'reason', case when v_package_id is not null
      then 'Selecionado com visualizações de pacote.'
      when exists (select 1 from public.ads a where a.id = v_ad_id and a.is_external)
        then 'Anúncio externo aprovado após o anúncio pago.'
      else 'Selecionado por qualidade, frequência, prioridade e quota diária.'
    end
  );
end;
$$;

grant execute on function public.next_ad(text) to anon, authenticated;

notify pgrst, 'reload schema';
