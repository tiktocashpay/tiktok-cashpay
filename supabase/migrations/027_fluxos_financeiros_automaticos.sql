-- TikTok CashPay — 027 — Fluxos financeiros automáticos, sessões de distribuição e suspeitas
-- Fecha as lacunas entre visualização concluída, carteira do utilizador e obrigação
-- da loja. Os valores são configuráveis; o evento só é aceite com o token emitido
-- por next_ad e a recompensa é idempotente por distribuição.

-- Configuração de remuneração ------------------------------------------------

alter table public.finance_settings
  add column if not exists auto_reward_enabled boolean not null default true,
  add column if not exists reward_per_complete_usd numeric(14, 4) not null default 0.095
    check (reward_per_complete_usd >= 0),
  add column if not exists store_charge_per_complete_usd numeric(14, 4) not null default 0.02
    check (store_charge_per_complete_usd >= 0),
  add column if not exists store_obligation_due_days integer not null default 7
    check (store_obligation_due_days between 1 and 90);

create or replace function public.admin_reward_settings()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_settings public.finance_settings;
begin
  if not public.can_finance(auth.uid()) then
    raise exception 'Sem permissão financeira.' using errcode = '42501';
  end if;
  select * into v_settings from public.finance_settings where id = 1;
  return jsonb_build_object(
    'auto_reward_enabled', v_settings.auto_reward_enabled,
    'reward_per_complete_usd', v_settings.reward_per_complete_usd,
    'store_charge_per_complete_usd', v_settings.store_charge_per_complete_usd,
    'store_obligation_due_days', v_settings.store_obligation_due_days
  );
end;
$$;

grant execute on function public.admin_reward_settings() to authenticated;

create or replace function public.admin_update_reward_settings(
  p_enabled boolean,
  p_reward_usd numeric,
  p_store_charge_usd numeric,
  p_due_days integer
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_before jsonb;
begin
  if not public.can_finance(auth.uid()) then
    raise exception 'Sem permissão financeira.' using errcode = '42501';
  end if;
  if p_reward_usd is null or p_reward_usd < 0 then
    raise exception 'A recompensa não pode ser negativa.' using errcode = 'P0001';
  end if;
  if p_store_charge_usd is null or p_store_charge_usd < 0 then
    raise exception 'A cobrança à loja não pode ser negativa.' using errcode = 'P0001';
  end if;
  if p_due_days is null or p_due_days < 1 or p_due_days > 90 then
    raise exception 'O prazo da obrigação deve estar entre 1 e 90 dias.' using errcode = 'P0001';
  end if;

  select to_jsonb(s) into v_before from public.finance_settings s where id = 1;
  update public.finance_settings
  set auto_reward_enabled = coalesce(p_enabled, auto_reward_enabled),
      reward_per_complete_usd = p_reward_usd,
      store_charge_per_complete_usd = p_store_charge_usd,
      store_obligation_due_days = p_due_days,
      updated_by = auth.uid(),
      updated_at = now()
  where id = 1;

  perform public.write_audit(
    'wallet.reward_settings',
    'finance_settings',
    null,
    'Configuração de remuneração por visualização',
    v_before,
    jsonb_build_object(
      'auto_reward_enabled', p_enabled,
      'reward_per_complete_usd', p_reward_usd,
      'store_charge_per_complete_usd', p_store_charge_usd,
      'store_obligation_due_days', p_due_days
    )
  );
end;
$$;

grant execute on function public.admin_update_reward_settings(boolean, numeric, numeric, integer) to authenticated;

-- Sessão de distribuição com token ------------------------------------------

alter table public.ad_distributions
  add column if not exists session_token uuid,
  add column if not exists closed_at timestamptz;

update public.ad_distributions
set session_token = gen_random_uuid()
where session_token is null;

alter table public.ad_distributions alter column session_token set default gen_random_uuid();
alter table public.ad_distributions alter column session_token set not null;

create index if not exists distributions_session_idx
  on public.ad_distributions (session_token, created_at desc);
create unique index if not exists distributions_session_event_key
  on public.ad_distributions (session_token, event)
  where session_token is not null;

create or replace function public.next_ad(p_viewer_ref text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_rules public.distribution_rules;
  v_ad_id uuid;
  v_token uuid := gen_random_uuid();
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
  select id into v_ad_id
  from candidates
  order by (is_house = v_prefer_house) desc,
           (quality >= v_rules.min_quality_score) desc,
           quality desc,
           store_impressions asc,
           last_served asc,
           random()
  limit 1;

  if v_ad_id is null then
    return jsonb_build_object('ad', null, 'reason', 'Sem anúncios elegíveis ou limite diário atingido.');
  end if;

  insert into public.ad_distributions
    (ad_id, store_id, event, watched_seconds, viewer_ref, session_token)
  select a.id, a.store_id, 'start', 0, p_viewer_ref, v_token
  from public.ads a
  where a.id = v_ad_id;

  return jsonb_build_object(
    'ad', public._ad_json(v_ad_id),
    'reason', 'Selecionado por qualidade, frequência e quota diária.',
    'distribution_token', v_token
  );
end;
$$;

grant execute on function public.next_ad(text) to anon, authenticated;

-- Liquidação automática de uma conclusão -------------------------------------

create or replace function public._settle_completed_distribution(p_distribution_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_distribution public.ad_distributions;
  v_ad_title text;
  v_store public.stores;
  v_profile public.profiles;
  v_settings public.finance_settings;
  v_earning_id uuid;
  v_obligation_id uuid;
  v_reward_amount numeric;
  v_store_amount numeric;
  v_store_currency text;
begin
  select d.* into v_distribution
  from public.ad_distributions d
  where d.id = p_distribution_id;

  if v_distribution.id is null then
    return;
  end if;

  select a.title into v_ad_title
  from public.ads a
  where a.id = v_distribution.ad_id;

  select * into v_store
  from public.stores
  where id = v_distribution.store_id;

  if v_store.id is null then
    return;
  end if;

  select * into v_settings from public.finance_settings where id = 1;
  if not coalesce(v_settings.auto_reward_enabled, false) then
    return;
  end if;

  select * into v_profile
  from public.profiles
  where viewer_ref = v_distribution.viewer_ref
  limit 1;
  if v_profile.id is null then
    return;
  end if;

  v_reward_amount := round(
    v_settings.reward_per_complete_usd * public._units_per_usd(v_profile.currency),
    2
  );
  if v_reward_amount <= 0 then
    return;
  end if;

  insert into public.user_earnings
    (user_id, amount, currency, status, source_type, source_id, description, approved_at)
  values
    (v_profile.id, v_reward_amount, v_profile.currency, 'approved', 'distribution',
     p_distribution_id, 'Visualização concluída: ' || v_ad_title, now())
  on conflict do nothing
  returning id into v_earning_id;

  if v_earning_id is null then
    return;
  end if;

  perform public._post_financial_transaction(
    'user_earning',
    'user_earnings',
    v_earning_id,
    'Visualização concluída: ' || v_ad_title,
    v_profile.currency,
    'distribution:' || p_distribution_id::text || ':earning',
    'platform_expense',
    'user_wallet_liability',
    v_reward_amount
  );

  if not coalesce(v_store.is_house, false) and v_settings.store_charge_per_complete_usd > 0 then
    select currency into v_store_currency
    from public.store_payout_accounts
    where store_id = v_store.id;

    v_store_currency := coalesce(v_store_currency, 'AOA');
    v_store_amount := round(
      v_settings.store_charge_per_complete_usd * public._units_per_usd(v_store_currency),
      2
    );

    if v_store_amount > 0 then
      insert into public.store_financial_obligations
        (store_id, kind, amount, currency, status, due_date, description, source_type, source_id)
      values
        (v_store.id, 'user_payout', v_store_amount, v_store_currency, 'pending',
         current_date + v_settings.store_obligation_due_days,
         'Visualização remunerada: ' || v_ad_title,
         'ad_distribution', p_distribution_id)
      on conflict do nothing
      returning id into v_obligation_id;

      if v_obligation_id is not null then
        perform public.write_audit(
          'finance.obligation_auto_created',
          'store_financial_obligations',
          v_obligation_id,
          'Visualização remunerada',
          null,
          jsonb_build_object(
            'store_id', v_store.id,
            'distribution_id', p_distribution_id,
            'amount', v_store_amount,
            'currency', v_store_currency
          )
        );
      end if;
    end if;
  end if;

  perform public.write_audit(
    'wallet.earning_auto_created',
    'user_earnings',
    v_earning_id,
    'Visualização concluída',
    null,
    jsonb_build_object(
      'user_id', v_profile.id,
      'distribution_id', p_distribution_id,
      'amount', v_reward_amount,
      'currency', v_profile.currency
    )
  );
end;
$$;

revoke all on function public._settle_completed_distribution(uuid) from public;

-- Eventos com token de sessão ------------------------------------------------

drop function if exists public.record_ad_event(uuid, text, integer, text);

create or replace function public.record_ad_event(
  p_ad_id uuid,
  p_event text,
  p_watched_seconds integer,
  p_viewer_ref text,
  p_session_token uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_event public.distribution_event;
  v_store uuid;
  v_status public.ad_status;
  v_start public.ad_distributions;
  v_distribution_id uuid;
begin
  begin
    v_event := p_event::public.distribution_event;
  exception when invalid_text_representation then
    raise exception 'Evento inválido.' using errcode = 'P0001';
  end;

  if v_event = 'start' then
    raise exception 'O início é emitido por next_ad.' using errcode = 'P0001';
  end if;
  if p_session_token is null then
    raise exception 'Token de distribuição obrigatório.' using errcode = 'P0001';
  end if;
  if coalesce(trim(p_viewer_ref), '') = '' then
    raise exception 'Identificador de audiência ausente.' using errcode = 'P0001';
  end if;

  select * into v_start
  from public.ad_distributions
  where session_token = p_session_token
    and ad_id = p_ad_id
    and viewer_ref = p_viewer_ref
    and event = 'start'
  order by created_at desc
  limit 1;

  if v_start.id is null then
    raise exception 'Sessão de distribuição inválida.' using errcode = 'P0001';
  end if;
  if v_start.created_at < now() - interval '2 hours' then
    raise exception 'Sessão de distribuição expirada.' using errcode = 'P0001';
  end if;
  if v_start.closed_at is not null then
    raise exception 'Sessão de distribuição já concluída.' using errcode = 'P0001';
  end if;

  select store_id, status into v_store, v_status from public.ads where id = p_ad_id;
  if v_store is null then
    raise exception 'Anúncio não encontrado.' using errcode = 'P0001';
  end if;
  if v_status <> 'active' then
    raise exception 'Anúncio indisponível para distribuição.' using errcode = 'P0001';
  end if;

  insert into public.ad_distributions
    (ad_id, store_id, event, watched_seconds, viewer_ref, session_token)
  values
    (p_ad_id, v_store, v_event,
     least(3600, greatest(0, coalesce(p_watched_seconds, 0))),
     p_viewer_ref, p_session_token)
  on conflict do nothing
  returning id into v_distribution_id;

  if v_distribution_id is null then
    return;
  end if;

  if v_event in ('complete', 'abandon', 'complaint') then
    update public.ad_distributions
    set closed_at = now()
    where id = v_start.id;
  end if;

  if v_event = 'complete' then
    perform public._settle_completed_distribution(v_distribution_id);
  end if;
end;
$$;

grant execute on function public.record_ad_event(uuid, text, integer, text, uuid) to anon, authenticated;

-- Índices de idempotência financeira ----------------------------------------

create unique index if not exists user_earnings_distribution_source_key
  on public.user_earnings (source_type, source_id)
  where source_type = 'distribution' and source_id is not null;

create unique index if not exists store_obligations_distribution_source_key
  on public.store_financial_obligations (source_type, source_id)
  where source_type = 'ad_distribution' and source_id is not null;

-- Preservar histórico financeiro --------------------------------------------

alter table public.user_earnings
  drop constraint if exists user_earnings_user_id_fkey;
alter table public.user_earnings
  add constraint user_earnings_user_id_fkey
  foreign key (user_id) references public.profiles (id) on delete restrict;

alter table public.user_withdrawals
  drop constraint if exists user_withdrawals_user_id_fkey;
alter table public.user_withdrawals
  add constraint user_withdrawals_user_id_fkey
  foreign key (user_id) references public.profiles (id) on delete restrict;

-- Deteção de suspeitas ------------------------------------------------------

create or replace function public._user_suspicion(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile public.profiles;
  v_starts bigint := 0;
  v_completes bigint := 0;
  v_distribution_earnings_count bigint := 0;
  v_distribution_earnings_total numeric := 0;
  v_approved_total numeric := 0;
  v_withdrawals_total numeric := 0;
  v_flags text[] := '{}';
begin
  select * into v_profile from public.profiles where id = p_user_id;
  if v_profile.id is null then
    return jsonb_build_object(
      'suspicious', true,
      'flags', jsonb_build_array('perfil_inexistente'),
      'notes', 'Perfil inexistente.'
    );
  end if;

  if coalesce(trim(v_profile.viewer_ref), '') = '' then
    v_flags := array_append(v_flags, 'sem_referencia_visualizacao');
  else
    select
      count(*) filter (where event = 'start'),
      count(*) filter (where event = 'complete')
      into v_starts, v_completes
    from public.ad_distributions
    where viewer_ref = v_profile.viewer_ref;
  end if;

  select count(*), coalesce(sum(amount), 0)
    into v_distribution_earnings_count, v_distribution_earnings_total
  from public.user_earnings
  where user_id = p_user_id
    and status = 'approved'
    and source_type = 'distribution';

  select coalesce(sum(amount), 0)
    into v_approved_total
  from public.user_earnings
  where user_id = p_user_id and status = 'approved';

  select coalesce(sum(amount), 0)
    into v_withdrawals_total
  from public.user_withdrawals
  where user_id = p_user_id
    and status in ('requested', 'under_review', 'approved', 'paid');

  if v_completes = 0 and (v_distribution_earnings_count > 0 or v_withdrawals_total > 0) then
    v_flags := array_append(v_flags, 'sem_visualizacoes_concluidas');
  end if;
  if v_distribution_earnings_count > v_completes then
    v_flags := array_append(v_flags, 'ganhos_sem_conclusao');
  end if;
  if v_withdrawals_total > v_approved_total + 0.01 then
    v_flags := array_append(v_flags, 'levantamento_acima_dos_ganhos');
  end if;
  if v_completes > v_starts then
    v_flags := array_append(v_flags, 'conclusoes_sem_inicio');
  end if;

  if exists (select 1 from public.stores s where s.owner_id = p_user_id)
     and exists (
       select 1 from public.store_financial_obligations o
       join public.stores s on s.id = o.store_id
       where s.owner_id = p_user_id
         and o.status in ('pending', 'approved')
     )
     and not exists (
       select 1 from public.store_sales ss
       join public.stores s on s.id = ss.store_id
       where s.owner_id = p_user_id and ss.status = 'confirmed'
     ) then
    v_flags := array_append(v_flags, 'loja_com_obrigacoes_sem_vendas');
  end if;

  return jsonb_build_object(
    'suspicious', cardinality(v_flags) > 0,
    'flags', to_jsonb(v_flags),
    'notes', nullif(array_to_string(v_flags, '; '), ''),
    'starts', v_starts,
    'completes', v_completes,
    'distribution_earnings_count', v_distribution_earnings_count,
    'distribution_earnings_total', v_distribution_earnings_total,
    'approved_total', v_approved_total,
    'withdrawals_total', v_withdrawals_total
  );
end;
$$;

revoke all on function public._user_suspicion(uuid) from public;

create or replace function public.set_withdrawal_suspicion()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_result jsonb;
begin
  v_result := public._user_suspicion(new.user_id);
  new.suspicion := coalesce((v_result ->> 'suspicious')::boolean, false);
  new.suspicion_notes := nullif(v_result ->> 'notes', '');
  return new;
end;
$$;

drop trigger if exists set_withdrawal_suspicion on public.user_withdrawals;
create trigger set_withdrawal_suspicion
  before insert or update of amount on public.user_withdrawals
  for each row execute function public.set_withdrawal_suspicion();

create or replace function public.admin_suspicion_report()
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
    select jsonb_agg(jsonb_build_object(
      'user_id', p.id,
      'full_name', p.full_name,
      'email', p.email,
      'country', p.country,
      'currency', p.currency,
      'suspicion', public._user_suspicion(p.id)
    ) order by p.created_at desc)
    from public.profiles p
    where (public._user_suspicion(p.id) ->> 'suspicious')::boolean
  ), '[]'::jsonb);
end;
$$;

grant execute on function public.admin_suspicion_report() to authenticated;

create or replace function public.admin_refresh_wallet_suspicions()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.user_withdrawals;
  v_result jsonb;
  v_count integer := 0;
begin
  if not public.can_finance(auth.uid()) then
    raise exception 'Sem permissão financeira.' using errcode = '42501';
  end if;

  for v_row in
    select * from public.user_withdrawals
    where status in ('requested', 'under_review', 'approved')
    for update
  loop
    v_result := public._user_suspicion(v_row.user_id);
    update public.user_withdrawals
    set suspicion = coalesce((v_result ->> 'suspicious')::boolean, false),
        suspicion_notes = nullif(v_result ->> 'notes', '')
    where id = v_row.id;
    v_count := v_count + 1;
  end loop;

  perform public.write_audit(
    'wallet.suspicions_refreshed',
    'user_withdrawals',
    null,
    'Reavaliação de suspeitas',
    null,
    jsonb_build_object('withdrawals', v_count)
  );

  return public.admin_suspicion_report();
end;
$$;

grant execute on function public.admin_refresh_wallet_suspicions() to authenticated;

-- Avisos de dívida por WhatsApp ---------------------------------------------

create or replace function public.admin_store_debt_notice(p_store_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_store public.stores;
  v_owner public.profiles;
  v_currency text;
  v_total numeric := 0;
  v_overdue integer := 0;
  v_message text;
  v_phone text;
begin
  if not public.can_finance(auth.uid()) then
    raise exception 'Sem permissão financeira.' using errcode = '42501';
  end if;

  select * into v_store from public.stores where id = p_store_id;
  if v_store.id is null then
    raise exception 'Loja não encontrada.' using errcode = 'P0001';
  end if;
  select * into v_owner from public.profiles where id = v_store.owner_id;

  select o.currency, sum(o.amount)
    into v_currency, v_total
  from public.store_financial_obligations o
  where o.store_id = p_store_id and o.status in ('pending', 'approved')
  group by o.currency
  order by sum(o.amount) desc
  limit 1;

  select count(*) into v_overdue
  from public.store_financial_obligations
  where store_id = p_store_id
    and status in ('pending', 'approved')
    and due_date < current_date;

  v_phone := regexp_replace(coalesce(v_owner.phone, ''), '[^0-9]', '', 'g');
  v_message := format(
    'Olá %s, a loja %s tem %s %s em obrigações pendentes na TikTok CashPay (%s em atraso). Regularize para evitar a suspensão.',
    coalesce(nullif(v_owner.full_name, ''), 'lojista'),
    v_store.name,
    round(coalesce(v_total, 0), 2),
    coalesce(v_currency, 'AOA'),
    v_overdue
  );

  return jsonb_build_object(
    'store_id', v_store.id,
    'store_name', v_store.name,
    'owner_name', v_owner.full_name,
    'phone', nullif(v_phone, ''),
    'amount', coalesce(v_total, 0),
    'currency', coalesce(v_currency, 'AOA'),
    'overdue_count', v_overdue,
    'message', v_message,
    'whatsapp_url', case when v_phone = '' then null
      else 'https://wa.me/' || v_phone || '?text=' || replace(v_message, ' ', '%20')
    end
  );
end;
$$;

grant execute on function public.admin_store_debt_notice(uuid) to authenticated;

create or replace function public.admin_store_debt_notices()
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
    select jsonb_agg(public.admin_store_debt_notice(s.id) order by s.name)
    from public.stores s
    where exists (
      select 1 from public.store_financial_obligations o
      where o.store_id = s.id and o.status in ('pending', 'approved')
    )
  ), '[]'::jsonb);
end;
$$;

grant execute on function public.admin_store_debt_notices() to authenticated;

-- Confirmação de email configurável -----------------------------------------

create table if not exists public.platform_settings (
  id integer primary key default 1 check (id = 1),
  require_email_confirmation boolean not null default true,
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);

insert into public.platform_settings (id)
values (1)
on conflict (id) do nothing;

alter table public.platform_settings enable row level security;
drop policy if exists platform_settings_staff on public.platform_settings;
create policy platform_settings_staff on public.platform_settings
  for select to authenticated using (public.is_staff(auth.uid()));
revoke all on public.platform_settings from anon, authenticated;
grant select on public.platform_settings to authenticated;

create or replace function public.admin_set_email_confirmation(p_required boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin(auth.uid()) then
    raise exception 'Apenas administradores podem alterar esta opção.' using errcode = '42501';
  end if;
  update public.platform_settings
  set require_email_confirmation = coalesce(p_required, false),
      updated_by = auth.uid(),
      updated_at = now()
  where id = 1;
  perform public.write_audit(
    'platform.email_confirmation',
    'platform_settings',
    null,
    'Confirmação de email atualizada',
    null,
    jsonb_build_object('required', coalesce(p_required, false))
  );
end;
$$;

grant execute on function public.admin_set_email_confirmation(boolean) to authenticated;

create or replace function public.auto_confirm_email()
returns trigger
language plpgsql
security definer
set search_path = auth, public
as $$
declare
  v_required boolean := false;
begin
  select require_email_confirmation into v_required
  from public.platform_settings
  where id = 1;

  if not coalesce(v_required, false) and new.email_confirmed_at is null then
    new.email_confirmed_at := now();
    new.confirmation_sent_at := null;
  end if;
  return new;
end;
$$;
