-- 135: liga a distribuição ao UID autenticado e usa essa ligação na
-- liquidação da recompensa. O viewer_ref do browser deixa de escolher o
-- perfil beneficiário; distribuições anónimas não geram recompensa.

alter table public.ad_distributions
  add column if not exists user_id uuid;

create index if not exists idx_ad_distributions_user_created
  on public.ad_distributions (user_id, created_at desc);

create or replace function public._set_ad_distribution_user_id()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- A identidade autenticada vem do JWT, nunca do corpo do pedido. Chamadas
  -- internas sem JWT (service_role/SQL) mantêm o valor explícito.
  if auth.uid() is not null then
    new.user_id := auth.uid();
  end if;
  return new;
end;
$$;

revoke all on function public._set_ad_distribution_user_id() from public, anon, authenticated;

drop trigger if exists trg_set_ad_distribution_user_id on public.ad_distributions;
create trigger trg_set_ad_distribution_user_id
before insert on public.ad_distributions
for each row execute function public._set_ad_distribution_user_id();

create or replace function public._settle_completed_distribution(p_distribution_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_distribution public.ad_distributions;
  v_ad_title text;
  v_task_type text;
  v_task_reward_usd numeric;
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

  select a.title, a.task_type, a.task_reward_usd
    into v_ad_title, v_task_type, v_task_reward_usd
  from public.ads a
  where a.id = v_distribution.ad_id;

  if coalesce(v_task_type, 'view') <> 'view' then
    return;
  end if;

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

  if v_distribution.user_id is null then
    return;
  end if;

  select * into v_profile
  from public.profiles
  where id = v_distribution.user_id;
  if v_profile.id is null or v_profile.kyc_status <> 'verified' then
    return;
  end if;

  v_reward_amount := round(
    coalesce(v_task_reward_usd, v_settings.reward_per_complete_usd)
      * public._units_per_usd(v_profile.currency),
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

  if coalesce(v_settings.company_model_enabled, true) then
    perform public._pay_company_participant(
      v_reward_amount, v_profile.currency,
      'user_earnings', v_earning_id,
      'Visualização concluída: ' || v_ad_title
    );
  else
    perform public._post_financial_transaction(
      'user_earning', 'user_earnings', v_earning_id,
      'Visualização concluída: ' || v_ad_title, v_profile.currency,
      'distribution:' || p_distribution_id::text || ':earning',
      'platform_expense', 'user_wallet_liability', v_reward_amount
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
            'finance.obligation_auto_created', 'store_financial_obligations',
            v_obligation_id, 'Visualização remunerada', null,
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
  end if;

  perform public.write_audit(
    'wallet.earning_auto_created', 'user_earnings', v_earning_id,
    'Visualização concluída', null,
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
  v_settings public.finance_settings;
  v_profile public.profiles;
  v_elapsed integer;
  v_watched integer := least(3600, greatest(0, coalesce(p_watched_seconds, 0)));
  v_hour_count bigint;
  v_day_count bigint;
  v_audience_ref text;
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

  v_audience_ref := public._audience_ref(p_viewer_ref);

  select * into v_start
  from public.ad_distributions
  where session_token = p_session_token
    and ad_id = p_ad_id
    and coalesce(audience_ref, viewer_ref) = v_audience_ref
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

  select * into v_settings from public.finance_settings where id = 1;
  v_elapsed := greatest(0, floor(extract(epoch from (now() - v_start.created_at)))::integer);

  if v_event = 'complete' then
    if v_elapsed < coalesce(v_settings.min_watch_seconds, 5) then
      raise exception 'Tempo mínimo de visualização não cumprido.' using errcode = 'P0001';
    end if;
    if v_watched < coalesce(v_settings.min_watch_seconds, 5) then
      raise exception 'Tempo de visualização inválido.' using errcode = 'P0001';
    end if;
    if v_watched > v_elapsed + 10 then
      raise exception 'Tempo de visualização superior ao tempo real da sessão.' using errcode = 'P0001';
    end if;

    select count(*) into v_hour_count
    from public.ad_distributions
    where coalesce(audience_ref, viewer_ref) = v_audience_ref
      and event = 'complete'
      and created_at > now() - interval '1 hour';
    if v_hour_count >= coalesce(v_settings.max_completes_per_user_hour, 10) then
      raise exception 'Limite de conclusões por hora atingido.' using errcode = 'P0001';
    end if;

    select count(*) into v_day_count
    from public.ad_distributions
    where coalesce(audience_ref, viewer_ref) = v_audience_ref
      and event = 'complete'
      and created_at > now() - interval '24 hours';
    if v_day_count >= coalesce(v_settings.max_completes_per_user_day, 30) then
      raise exception 'Limite diário de conclusões atingido.' using errcode = 'P0001';
    end if;
  end if;

  insert into public.ad_distributions
    (ad_id, store_id, event, watched_seconds, viewer_ref, audience_ref, session_token)
  values
    (p_ad_id, v_store, v_event, v_watched, p_viewer_ref, v_audience_ref, p_session_token)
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
    select * into v_profile
    from public.profiles
    where id = auth.uid();

    -- Sem KYC aprovado o evento fica registado para métricas, mas não gera
    -- recompensa financeira.
    if v_profile.id is not null and v_profile.kyc_status = 'verified' then
      perform public._settle_completed_distribution(v_distribution_id);
    end if;
  end if;
end;
$$;


revoke all on function public.record_ad_event(uuid, text, integer, text, uuid) from public, anon;
grant execute on function public.record_ad_event(uuid, text, integer, text, uuid) to anon, authenticated;

comment on column public.ad_distributions.user_id is
  'UID autenticado que iniciou a distribuição; base da atribuição de recompensa.';
comment on function public._set_ad_distribution_user_id() is
  'Sobrepõe user_id com auth.uid() para impedir atribuição manual entre contas.';

notify pgrst, 'reload schema';
