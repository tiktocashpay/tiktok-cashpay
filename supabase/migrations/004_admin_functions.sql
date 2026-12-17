-- TikTok CashPay — 004 — Operações administrativas, distribuição e audiência

create or replace function public.is_admin(p_user uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.user_roles where user_id = p_user and role = 'admin');
$$;

create or replace function public.can_finance(p_user uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.user_roles where user_id = p_user and role in ('admin', 'finance'));
$$;

create or replace function public.can_moderate(p_user uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.user_roles where user_id = p_user and role in ('admin', 'moderator'));
$$;

grant execute on function public.is_admin(uuid) to authenticated;
grant execute on function public.can_finance(uuid) to authenticated;
grant execute on function public.can_moderate(uuid) to authenticated;

-- Resumo --------------------------------------------------------------------

create or replace function public.admin_overview()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_result jsonb;
begin
  if not public.is_staff(auth.uid()) then
    raise exception 'Acesso restrito à administração.' using errcode = '42501';
  end if;

  select jsonb_build_object(
    'pending_stores', (select count(*) from public.stores where status in ('payment_pending', 'under_review')),
    'pending_payments', (select count(*) from public.store_join_payments where status in ('proof_submitted', 'under_review')),
    'ads_in_review', (select count(*) from public.ads where status in ('submitted', 'under_review')),
    'active_stores', (select count(*) from public.stores where status = 'active'),
    'active_ads', (select count(*) from public.ads where status = 'active'),
    'open_complaints', (select coalesce(sum(complaints), 0) from public.ad_metrics),
    'join_confirmed_usd', (select coalesce(sum(amount_usd), 0) from public.store_join_payments where status = 'confirmed'),
    'distributions_24h', (select count(*) from public.ad_distributions where created_at > now() - interval '24 hours')
  ) into v_result;

  return v_result;
end;
$$;

grant execute on function public.admin_overview() to authenticated;

create or replace function public.admin_join_payments()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_staff(auth.uid()) then
    raise exception 'Acesso restrito à administração.' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', j.id, 'store_id', j.store_id, 'store_name', j.store_name,
      'requested_by', j.requested_by, 'amount_usd', j.amount_usd, 'currency', j.currency,
      'reference', j.reference, 'paid_on', j.paid_on, 'proof_path', j.proof_path,
      'bank_account_id', j.bank_account_id, 'status', j.status, 'review_reason', j.review_reason,
      'reviewed_by', j.reviewed_by_name, 'reviewed_at', j.reviewed_at, 'created_at', j.created_at
    ) order by j.created_at desc)
    from public.v_join_payments j
  ), '[]'::jsonb);
end;
$$;

grant execute on function public.admin_join_payments() to authenticated;

create or replace function public.admin_review_join(p_payment_id uuid, p_decision text, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_payment public.store_join_payments;
  v_store public.stores;
  v_before jsonb;
begin
  if not public.can_finance(auth.uid()) then
    raise exception 'Sem permissão financeira.' using errcode = '42501';
  end if;
  if p_decision not in ('confirmed', 'rejected') then
    raise exception 'Decisão inválida.' using errcode = 'P0001';
  end if;
  if length(trim(coalesce(p_reason, ''))) < 3 then
    raise exception 'Indique o motivo da decisão.' using errcode = 'P0001';
  end if;

  select * into v_payment from public.store_join_payments where id = p_payment_id for update;
  if v_payment.id is null then
    raise exception 'Pagamento não encontrado.' using errcode = 'P0001';
  end if;
  if v_payment.status = 'confirmed' then
    raise exception 'Este pagamento já foi confirmado.' using errcode = 'P0001';
  end if;

  select * into v_store from public.stores where id = v_payment.store_id for update;
  v_before := jsonb_build_object('payment', v_payment.status, 'store', v_store.status);

  update public.store_join_payments
  set status = p_decision::public.join_status,
      review_reason = trim(p_reason),
      reviewed_by = auth.uid(),
      reviewed_at = now()
  where id = p_payment_id;

  update public.stores
  set status = case when p_decision = 'confirmed' then 'active'::public.store_status else 'rejected'::public.store_status end
  where id = v_payment.store_id;

  perform public.write_audit(
    'join_payment.' || p_decision, 'store_join_payments', p_payment_id, trim(p_reason), v_before,
    jsonb_build_object('payment', p_decision, 'store', case when p_decision = 'confirmed' then 'active' else 'rejected' end)
  );
end;
$$;

grant execute on function public.admin_review_join(uuid, text, text) to authenticated;

create or replace function public.admin_set_store_status(p_store_id uuid, p_status text, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_store public.stores;
  v_status public.store_status;
begin
  if not public.is_admin(auth.uid()) then
    raise exception 'Apenas administradores podem alterar lojas.' using errcode = '42501';
  end if;
  if length(trim(coalesce(p_reason, ''))) < 3 then
    raise exception 'Indique o motivo.' using errcode = 'P0001';
  end if;
  begin
    v_status := p_status::public.store_status;
  exception when invalid_text_representation then
    raise exception 'Estado inválido.' using errcode = 'P0001';
  end;
  if v_status not in ('active', 'suspended', 'closed') then
    raise exception 'Estado não permitido nesta operação.' using errcode = 'P0001';
  end if;

  select * into v_store from public.stores where id = p_store_id for update;
  if v_store.id is null then
    raise exception 'Loja não encontrada.' using errcode = 'P0001';
  end if;

  update public.stores set status = v_status where id = p_store_id;
  if v_status <> 'active' then
    update public.ads set status = 'paused' where store_id = p_store_id and status = 'active';
  end if;

  perform public.write_audit('store.' || p_status, 'stores', p_store_id, trim(p_reason),
    jsonb_build_object('status', v_store.status), jsonb_build_object('status', v_status));
end;
$$;

grant execute on function public.admin_set_store_status(uuid, text, text) to authenticated;

create or replace function public.admin_set_ad_limit(p_store_id uuid, p_limit integer, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_store public.stores;
begin
  if not public.is_admin(auth.uid()) then
    raise exception 'Apenas administradores podem alterar limites.' using errcode = '42501';
  end if;
  if p_limit is null or p_limit < 1 or p_limit > 100 then
    raise exception 'Limite inválido (1 a 100).' using errcode = 'P0001';
  end if;
  if length(trim(coalesce(p_reason, ''))) < 3 then
    raise exception 'Indique o motivo do ajuste.' using errcode = 'P0001';
  end if;

  select * into v_store from public.stores where id = p_store_id for update;
  if v_store.id is null then
    raise exception 'Loja não encontrada.' using errcode = 'P0001';
  end if;

  update public.stores set ad_limit = p_limit where id = p_store_id;
  perform public.write_audit('store.limit_updated', 'stores', p_store_id, trim(p_reason),
    jsonb_build_object('ad_limit', v_store.ad_limit), jsonb_build_object('ad_limit', p_limit));
end;
$$;

grant execute on function public.admin_set_ad_limit(uuid, integer, text) to authenticated;

-- Bancos --------------------------------------------------------------------

create or replace function public.admin_save_bank_account(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid := nullif(p_payload ->> 'id', '')::uuid;
  v_row public.platform_bank_accounts;
  v_before jsonb;
  v_preferred boolean := coalesce((p_payload ->> 'is_preferred')::boolean, false);
begin
  if not public.can_finance(auth.uid()) then
    raise exception 'Sem permissão financeira.' using errcode = '42501';
  end if;
  if length(trim(coalesce(p_payload ->> 'bank_name', ''))) < 3 then
    raise exception 'Indique o banco.' using errcode = 'P0001';
  end if;
  if length(regexp_replace(coalesce(p_payload ->> 'account_number', ''), '\s', '', 'g')) < 8 then
    raise exception 'Indique um número de conta válido.' using errcode = 'P0001';
  end if;

  if v_preferred then
    update public.platform_bank_accounts
    set is_preferred = false
    where country = p_payload ->> 'country'
      and currency = p_payload ->> 'currency'
      and id is distinct from v_id;
  end if;

  if v_id is null then
    insert into public.platform_bank_accounts
      (country, bank_name, account_holder, currency, account_number, instructions, is_preferred, status, created_by)
    values (
      p_payload ->> 'country', trim(p_payload ->> 'bank_name'), trim(p_payload ->> 'account_holder'),
      p_payload ->> 'currency', trim(p_payload ->> 'account_number'),
      coalesce(p_payload ->> 'instructions', ''), v_preferred, 'active', auth.uid()
    )
    returning * into v_row;
    perform public.write_audit('bank_account.created', 'platform_bank_accounts', v_row.id, null, null,
      jsonb_build_object('bank', v_row.bank_name, 'currency', v_row.currency));
  else
    select jsonb_build_object('bank', bank_name, 'account_number', account_number)
    into v_before from public.platform_bank_accounts where id = v_id;

    update public.platform_bank_accounts
    set country = p_payload ->> 'country',
        bank_name = trim(p_payload ->> 'bank_name'),
        account_holder = trim(p_payload ->> 'account_holder'),
        currency = p_payload ->> 'currency',
        account_number = trim(p_payload ->> 'account_number'),
        instructions = coalesce(p_payload ->> 'instructions', ''),
        is_preferred = v_preferred
    where id = v_id
    returning * into v_row;

    if v_row.id is null then
      raise exception 'Conta não encontrada.' using errcode = 'P0001';
    end if;
    perform public.write_audit('bank_account.updated', 'platform_bank_accounts', v_row.id, null, v_before,
      jsonb_build_object('bank', v_row.bank_name, 'currency', v_row.currency));
  end if;

  return to_jsonb(v_row);
end;
$$;

grant execute on function public.admin_save_bank_account(jsonb) to authenticated;

create or replace function public.admin_set_bank_status(p_id uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.platform_bank_accounts;
  v_status public.bank_status;
begin
  if not public.can_finance(auth.uid()) then
    raise exception 'Sem permissão financeira.' using errcode = '42501';
  end if;
  begin
    v_status := p_status::public.bank_status;
  exception when invalid_text_representation then
    raise exception 'Estado inválido.' using errcode = 'P0001';
  end;

  select * into v_row from public.platform_bank_accounts where id = p_id for update;
  if v_row.id is null then
    raise exception 'Conta não encontrada.' using errcode = 'P0001';
  end if;

  update public.platform_bank_accounts set status = v_status, is_preferred = false where id = p_id;
  perform public.write_audit('bank_account.' || p_status, 'platform_bank_accounts', p_id, null,
    jsonb_build_object('status', v_row.status), jsonb_build_object('status', v_status));
end;
$$;

grant execute on function public.admin_set_bank_status(uuid, text) to authenticated;

-- Moderação -----------------------------------------------------------------

create or replace function public.admin_moderation_queue()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_staff(auth.uid()) then
    raise exception 'Acesso restrito à administração.' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(to_jsonb(v) order by v.submitted_at asc nulls last)
    from public.v_ads_full v
    where v.status in ('submitted', 'under_review')
  ), '[]'::jsonb);
end;
$$;

grant execute on function public.admin_moderation_queue() to authenticated;

create or replace function public.admin_review_ad(p_ad_id uuid, p_decision text, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ad public.ads;
  v_status public.ad_status;
  v_name text;
begin
  if not public.can_moderate(auth.uid()) then
    raise exception 'Sem permissão de moderação.' using errcode = '42501';
  end if;
  if p_decision not in ('approved', 'rejected', 'changes_requested') then
    raise exception 'Decisão inválida.' using errcode = 'P0001';
  end if;
  if length(trim(coalesce(p_reason, ''))) < 3 then
    raise exception 'Indique o motivo da decisão.' using errcode = 'P0001';
  end if;

  select * into v_ad from public.ads where id = p_ad_id for update;
  if v_ad.id is null then
    raise exception 'Anúncio não encontrado.' using errcode = 'P0001';
  end if;
  if v_ad.status not in ('submitted', 'under_review') then
    raise exception 'O anúncio não está em revisão.' using errcode = 'P0001';
  end if;

  v_status := case p_decision
    when 'approved' then 'approved'::public.ad_status
    when 'rejected' then 'rejected'::public.ad_status
    else 'draft'::public.ad_status
  end;

  update public.ads
  set status = v_status,
      rejection_reason = case when p_decision = 'approved' then null else trim(p_reason) end,
      approved_at = case when p_decision = 'approved' then now() else approved_at end
  where id = p_ad_id;

  select full_name into v_name from public.profiles where id = auth.uid();

  insert into public.ad_reviews (ad_id, reviewer_id, reviewer_name, decision, reason)
  values (p_ad_id, auth.uid(), coalesce(v_name, 'moderação'), p_decision, trim(p_reason));

  perform public.write_audit('ad.' || p_decision, 'ads', p_ad_id, trim(p_reason),
    jsonb_build_object('status', v_ad.status), jsonb_build_object('status', v_status));
end;
$$;

grant execute on function public.admin_review_ad(uuid, text, text) to authenticated;

-- Distribuição ---------------------------------------------------------------

create or replace function public.admin_save_distribution_rules(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.distribution_rules;
  v_before jsonb;
begin
  if not public.is_admin(auth.uid()) then
    raise exception 'Apenas administradores podem alterar regras.' using errcode = '42501';
  end if;

  select to_jsonb(r) into v_before from public.distribution_rules r where id = 1;

  update public.distribution_rules
  set frequency_cap_per_hour = coalesce((p_payload ->> 'frequency_cap_per_hour')::integer, frequency_cap_per_hour),
      min_quality_score = coalesce((p_payload ->> 'min_quality_score')::numeric, min_quality_score),
      max_share_per_store_pct = coalesce((p_payload ->> 'max_share_per_store_pct')::numeric, max_share_per_store_pct),
      updated_by = auth.uid(),
      updated_at = now()
  where id = 1
  returning * into v_row;

  perform public.write_audit('distribution_rules.updated', 'distribution_rules', null, null, v_before, to_jsonb(v_row));
  return to_jsonb(v_row);
end;
$$;

grant execute on function public.admin_save_distribution_rules(jsonb) to authenticated;

create or replace function public.admin_distributions(p_limit integer default 100)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_staff(auth.uid()) then
    raise exception 'Acesso restrito à administração.' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', d.id, 'ad_id', d.ad_id, 'ad_title', a.title, 'store_name', s.name,
      'event', d.event, 'watched_seconds', d.watched_seconds,
      'viewer_ref', d.viewer_ref, 'created_at', d.created_at
    ) order by d.created_at desc)
    from (
      select * from public.ad_distributions order by created_at desc limit greatest(1, least(coalesce(p_limit, 100), 500))
    ) d
    join public.ads a on a.id = d.ad_id
    join public.stores s on s.id = d.store_id
  ), '[]'::jsonb);
end;
$$;

grant execute on function public.admin_distributions(integer) to authenticated;

create or replace function public.admin_audit_logs(p_limit integer default 200)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_staff(auth.uid()) then
    raise exception 'Acesso restrito à administração.' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', l.id, 'actor_name', l.actor_name, 'action', l.action, 'entity', l.entity,
      'entity_id', l.entity_id, 'reason', l.reason, 'before', l.before, 'after', l.after,
      'created_at', l.created_at
    ) order by l.created_at desc)
    from (
      select * from public.audit_logs order by created_at desc limit greatest(1, least(coalesce(p_limit, 200), 500))
    ) l
  ), '[]'::jsonb);
end;
$$;

grant execute on function public.admin_audit_logs(integer) to authenticated;

create or replace function public.admin_review_payout_account(p_id uuid, p_decision text, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.store_payout_accounts;
begin
  if not public.can_finance(auth.uid()) then
    raise exception 'Sem permissão financeira.' using errcode = '42501';
  end if;
  if p_decision not in ('verified', 'rejected') then
    raise exception 'Decisão inválida.' using errcode = 'P0001';
  end if;
  if length(trim(coalesce(p_reason, ''))) < 3 then
    raise exception 'Indique o motivo.' using errcode = 'P0001';
  end if;

  select * into v_row from public.store_payout_accounts where id = p_id for update;
  if v_row.id is null then
    raise exception 'Conta não encontrada.' using errcode = 'P0001';
  end if;

  update public.store_payout_accounts
  set status = p_decision::public.payout_status,
      review_reason = case when p_decision = 'rejected' then trim(p_reason) else null end,
      reviewed_by = auth.uid(),
      reviewed_at = now()
  where id = p_id;

  perform public.write_audit('payout_account.' || p_decision, 'store_payout_accounts', p_id, trim(p_reason),
    jsonb_build_object('status', v_row.status), jsonb_build_object('status', p_decision));
end;
$$;

grant execute on function public.admin_review_payout_account(uuid, text, text) to authenticated;

-- Distribuição e audiência ---------------------------------------------------

create or replace function public.next_ad(p_viewer_ref text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_rules public.distribution_rules;
  v_ad_id uuid;
begin
  if coalesce(trim(p_viewer_ref), '') = '' then
    raise exception 'Identificador de audiência ausente.' using errcode = 'P0001';
  end if;
  select * into v_rules from public.distribution_rules where id = 1;

  with candidates as (
    select
      a.id,
      coalesce(m.completions::numeric / nullif(m.impressions, 0), 0.5) as quality,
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
      ), 'epoch'::timestamptz) as last_served
    from public.ads a
    join public.stores s on s.id = a.store_id
    left join public.ad_metrics m on m.ad_id = a.id
    where a.status = 'active'
      and s.status = 'active'
      and (
        select count(*)
        from public.ad_distributions d
        where d.ad_id = a.id and d.viewer_ref = p_viewer_ref and d.event = 'start'
          and d.created_at > now() - interval '1 hour'
      ) < v_rules.frequency_cap_per_hour
  )
  select id into v_ad_id
  from candidates
  order by (quality >= v_rules.min_quality_score) desc, quality desc, store_impressions asc, last_served asc, random()
  limit 1;

  if v_ad_id is null then
    return jsonb_build_object('ad', null, 'reason', 'Sem anúncios elegíveis ou limite de frequência atingido.');
  end if;

  insert into public.ad_distributions (ad_id, store_id, event, watched_seconds, viewer_ref)
  select a.id, a.store_id, 'start', 0, p_viewer_ref from public.ads a where a.id = v_ad_id;

  return jsonb_build_object('ad', public._ad_json(v_ad_id), 'reason', 'Selecionado por qualidade e frequência.');
end;
$$;

grant execute on function public.next_ad(text) to anon, authenticated;

create or replace function public.record_ad_event(
  p_ad_id uuid,
  p_event text,
  p_watched_seconds integer,
  p_viewer_ref text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_event public.distribution_event;
  v_store uuid;
begin
  begin
    v_event := p_event::public.distribution_event;
  exception when invalid_text_representation then
    raise exception 'Evento inválido.' using errcode = 'P0001';
  end;

  select store_id into v_store from public.ads where id = p_ad_id;
  if v_store is null then
    raise exception 'Anúncio não encontrado.' using errcode = 'P0001';
  end if;
  if coalesce(trim(p_viewer_ref), '') = '' then
    raise exception 'Identificador de audiência ausente.' using errcode = 'P0001';
  end if;

  insert into public.ad_distributions (ad_id, store_id, event, watched_seconds, viewer_ref)
  values (p_ad_id, v_store, v_event, greatest(0, coalesce(p_watched_seconds, 0)), p_viewer_ref);
end;
$$;

grant execute on function public.record_ad_event(uuid, text, integer, text) to anon, authenticated;
