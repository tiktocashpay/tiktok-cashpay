-- TikTok CashPay — 073 — Configuração de comunidade, bónus de declaração e
-- leitura corrigida da percentagem de participação.
--
-- A 071 já contém as tabelas e RPCs da participação. Esta migração só fecha
-- lacunas operacionais: configuração da comunidade pelo admin, aplicação do
-- bónus de 18% à loja ativa e cálculo da percentagem face ao valor do plano.

-- Configuração da comunidade -------------------------------------------------

create or replace function public.admin_community_settings()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_settings public.platform_settings;
begin
  if not public.can_finance(auth.uid()) then
    raise exception 'Sem permissão financeira.' using errcode = '42501';
  end if;
  select * into v_settings from public.platform_settings where id = 1;
  return jsonb_build_object(
    'community_required', coalesce(v_settings.community_required, true),
    'community_min_members', coalesce(v_settings.community_min_members, 0),
    'updated_at', v_settings.updated_at
  );
end;
$$;

revoke all on function public.admin_community_settings() from public;
grant execute on function public.admin_community_settings() to authenticated;

create or replace function public.admin_save_community_settings(
  p_required boolean,
  p_min_members integer
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_before jsonb;
  v_after jsonb;
begin
  if not public.can_finance(auth.uid()) then
    raise exception 'Sem permissão financeira.' using errcode = '42501';
  end if;
  if p_min_members is null or p_min_members < 0 or p_min_members > 1000000 then
    raise exception 'O mínimo de membros tem de estar entre 0 e 1 000 000.' using errcode = 'P0001';
  end if;

  select jsonb_build_object(
    'community_required', community_required,
    'community_min_members', community_min_members
  ) into v_before
  from public.platform_settings where id = 1;

  update public.platform_settings
  set community_required = coalesce(p_required, true),
      community_min_members = p_min_members,
      updated_by = auth.uid(),
      updated_at = now()
  where id = 1
  returning jsonb_build_object(
    'community_required', community_required,
    'community_min_members', community_min_members,
    'updated_at', updated_at
  ) into v_after;

  perform public.write_audit(
    'platform.community_settings', 'platform_settings', null,
    'Configuração de comunidade atualizada', v_before, v_after
  );
  return v_after;
end;
$$;

revoke all on function public.admin_save_community_settings(boolean, integer) from public;
grant execute on function public.admin_save_community_settings(boolean, integer) to authenticated;

-- Bónus de anúncios ----------------------------------------------------------

alter table public.declaration_benefits
  add column if not exists applied_ad_limit integer not null default 0
    check (applied_ad_limit >= 0),
  add column if not exists applied_daily_start_cap integer not null default 0
    check (applied_daily_start_cap >= 0),
  add column if not exists reversed_at timestamptz;

create index if not exists declaration_benefits_expiry_idx
  on public.declaration_benefits (status, expires_at);

-- Aplica um bónus pendente à primeira loja ativa do utilizador. Se ainda não
-- houver loja, o bónus fica pendente e é aplicado quando a loja for ativada.
create or replace function public._apply_declaration_benefit(p_declaration_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_benefit public.declaration_benefits;
  v_store public.stores;
  v_new_ad_limit integer;
  v_new_cap integer;
  v_applied_ads integer;
  v_applied_cap integer;
begin
  select * into v_benefit
  from public.declaration_benefits
  where declaration_id = p_declaration_id
  for update;

  if v_benefit.id is null or v_benefit.status <> 'pending' then
    return;
  end if;

  if v_benefit.store_id is not null then
    select * into v_store
    from public.stores
    where id = v_benefit.store_id and owner_id = v_benefit.user_id and status = 'active'
    for update;
  end if;

  if v_store.id is null then
    select * into v_store
    from public.stores
    where owner_id = v_benefit.user_id and status = 'active'
    order by created_at
    limit 1
    for update;
  end if;

  if v_store.id is null then
    return;
  end if;

  v_new_ad_limit := least(100, v_store.ad_limit + v_benefit.ad_limit_bonus);
  v_new_cap := least(100000, v_store.daily_start_cap + v_benefit.daily_start_cap_bonus);
  v_applied_ads := greatest(0, v_new_ad_limit - v_store.ad_limit);
  v_applied_cap := greatest(0, v_new_cap - v_store.daily_start_cap);

  update public.stores
  set ad_limit = v_new_ad_limit,
      daily_start_cap = v_new_cap
  where id = v_store.id;

  update public.declaration_benefits
  set status = 'applied',
      store_id = v_store.id,
      applied_at = now(),
      applied_ad_limit = v_applied_ads,
      applied_daily_start_cap = v_applied_cap
  where id = v_benefit.id;

  perform public.write_audit(
    'declaration.benefit_applied', 'declaration_benefits', v_benefit.id,
    'Bónus de anúncios aplicado à loja', to_jsonb(v_benefit),
    jsonb_build_object(
      'store_id', v_store.id,
      'ad_limit_bonus', v_applied_ads,
      'daily_start_cap_bonus', v_applied_cap
    )
  );
end;
$$;

revoke all on function public._apply_declaration_benefit(uuid) from public;

create or replace function public._apply_pending_declaration_benefits(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_declaration_id uuid;
begin
  for v_declaration_id in
    select declaration_id
    from public.declaration_benefits
    where user_id = p_user_id and status = 'pending'
    order by created_at
  loop
    perform public._apply_declaration_benefit(v_declaration_id);
  end loop;
end;
$$;

revoke all on function public._apply_pending_declaration_benefits(uuid) from public;

create or replace function public.trg_apply_declaration_benefit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public._apply_declaration_benefit(new.declaration_id);
  return new;
end;
$$;

drop trigger if exists apply_declaration_benefit on public.declaration_benefits;
create trigger apply_declaration_benefit
  after insert on public.declaration_benefits
  for each row execute function public.trg_apply_declaration_benefit();

create or replace function public.trg_store_activate_benefits()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'active' and old.status is distinct from 'active' then
    perform public._apply_pending_declaration_benefits(new.owner_id);
  end if;
  return new;
end;
$$;

drop trigger if exists store_activate_benefits on public.stores;
create trigger store_activate_benefits
  after update of status on public.stores
  for each row execute function public.trg_store_activate_benefits();

create or replace function public.admin_expire_declaration_benefits()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_benefit public.declaration_benefits;
  v_store public.stores;
  v_count integer := 0;
begin
  if not public.can_finance(auth.uid()) then
    raise exception 'Sem permissão financeira.' using errcode = '42501';
  end if;

  for v_benefit in
    select * from public.declaration_benefits
    where status = 'applied'
      and expires_at is not null
      and expires_at < now()
    order by expires_at
    for update
  loop
    if v_benefit.store_id is not null then
      select * into v_store from public.stores where id = v_benefit.store_id for update;
      if v_store.id is not null then
        update public.stores
        set ad_limit = greatest(1, v_store.ad_limit - v_benefit.applied_ad_limit),
            daily_start_cap = greatest(1, v_store.daily_start_cap - v_benefit.applied_daily_start_cap)
        where id = v_store.id;
      end if;
    end if;

    update public.declaration_benefits
    set status = 'expired',
        reversed_at = now()
    where id = v_benefit.id;

    perform public.write_audit(
      'declaration.benefit_expired', 'declaration_benefits', v_benefit.id,
      'Bónus de anúncios expirado', to_jsonb(v_benefit),
      jsonb_build_object('status', 'expired', 'reversed_at', now())
    );
    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$$;

revoke all on function public.admin_expire_declaration_benefits() from public;
grant execute on function public.admin_expire_declaration_benefits() to authenticated;

-- Resumo do utilizador -------------------------------------------------------

create or replace function public.my_participation_summary()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles;
  v_finance public.finance_settings;
  v_week_start date;
  v_week_end date;
  v_weekly numeric;
begin
  if v_uid is null then
    raise exception 'Sessão necessária.' using errcode = '42501';
  end if;
  select * into v_profile from public.profiles where id = v_uid;
  if v_profile.id is null then
    raise exception 'Perfil não encontrado.' using errcode = 'P0001';
  end if;
  select * into v_finance from public.finance_settings where id = 1;
  v_week_start := date_trunc('week', (now() at time zone 'Africa/Luanda'))::date;
  v_week_end := v_week_start + 6;
  v_weekly := public._participation_weekly_total(v_uid, v_profile.currency, v_week_start, v_week_end);

  return jsonb_build_object(
    'currency', v_profile.currency,
    'participation_enabled', v_finance.participation_enabled,
    'declaration_enabled', v_finance.declaration_enabled,
    'settings', jsonb_build_object(
      'threshold_pct', v_finance.declaration_threshold_pct,
      'fee_pct', v_finance.declaration_fee_pct,
      'bonus_pct', v_finance.declaration_bonus_pct,
      'near_limit_pct', v_finance.declaration_near_limit_pct,
      'period_days', v_finance.declaration_period_days
    ),
    'week', jsonb_build_object('start', v_week_start, 'end', v_week_end),
    'weekly_total', v_weekly,
    'estimated_fee', round(v_weekly * v_finance.declaration_fee_pct / 100, 2),
    'purchases', coalesce((
      select jsonb_agg(
        to_jsonb(p) || jsonb_build_object(
          'declaration_status', public._participation_declaration_status(p.id),
          'percent_achieved', round(p.return_accrued / nullif(p.amount_local, 0) * 100, 2),
          'remaining_to_threshold', greatest(0, p.threshold_amount - p.return_accrued),
          'latest_declaration', (
            select to_jsonb(d)
            from public.declaration_records d
            where d.purchase_id = p.id
            order by d.created_at desc
            limit 1
          )
        ) order by p.created_at desc
      )
      from public.participation_purchases p
      where p.user_id = v_uid
    ), '[]'::jsonb),
    'declarations', coalesce((
      select jsonb_agg(to_jsonb(d) order by d.created_at desc)
      from public.declaration_records d
      where d.user_id = v_uid
    ), '[]'::jsonb),
    'declaration_payments', coalesce((
      select jsonb_agg(to_jsonb(dp) order by dp.created_at desc)
      from public.declaration_payments dp
      where dp.user_id = v_uid
    ), '[]'::jsonb),
    'purchase_payments', coalesce((
      select jsonb_agg(to_jsonb(pp) order by pp.created_at desc)
      from public.participation_payments pp
      where pp.user_id = v_uid
    ), '[]'::jsonb),
    'seals', coalesce((
      select jsonb_agg(to_jsonb(s) order by s.issued_at desc)
      from public.declaration_seals s
      where s.user_id = v_uid
    ), '[]'::jsonb),
    'benefits', coalesce((
      select jsonb_agg(to_jsonb(b) order by b.created_at desc)
      from public.declaration_benefits b
      where b.user_id = v_uid
    ), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.my_participation_summary() from public;
grant execute on function public.my_participation_summary() to authenticated;

-- Visão administrativa -------------------------------------------------------

create or replace function public.admin_participation_overview()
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
      'purchase_id', p.id,
      'user_id', p.user_id,
      'user_name', pr.full_name,
      'user_email', pr.email,
      'plan_code', p.plan_code,
      'plan_name', p.plan_name,
      'amount_local', p.amount_local,
      'currency', p.local_currency,
      'return_accrued', p.return_accrued,
      'threshold_amount', p.threshold_amount,
      'threshold_pct', p.declaration_threshold_pct,
      'percent_achieved', round(p.return_accrued / nullif(p.amount_local, 0) * 100, 2),
      'declaration_status', public._participation_declaration_status(p.id),
      'status', p.status,
      'created_at', p.created_at,
      'purchase_payment', (
        select to_jsonb(pp) from public.participation_payments pp
        where pp.purchase_id = p.id order by pp.created_at desc limit 1
      ),
      'latest_declaration', (
        select to_jsonb(d) from public.declaration_records d
        where d.purchase_id = p.id order by d.created_at desc limit 1
      ),
      'latest_payment', (
        select to_jsonb(dp) from public.declaration_payments dp
        where dp.user_id = p.user_id
          and dp.declaration_id in (select id from public.declaration_records where purchase_id = p.id)
        order by dp.created_at desc limit 1
      ),
      'latest_seal', (
        select to_jsonb(s) from public.declaration_seals s
        where s.purchase_id = p.id order by s.issued_at desc limit 1
      ),
      'latest_benefit', (
        select to_jsonb(b) from public.declaration_benefits b
        where b.purchase_id = p.id order by b.created_at desc limit 1
      )
    ) order by p.created_at desc)
    from public.participation_purchases p
    join public.profiles pr on pr.id = p.user_id
  ), '[]'::jsonb);
end;
$$;

revoke all on function public.admin_participation_overview() from public;
grant execute on function public.admin_participation_overview() to authenticated;

notify pgrst, 'reload schema';
