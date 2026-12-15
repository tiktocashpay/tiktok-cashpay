-- Documento 07: área do utilizador comum (atividade), relatórios e acessos administrativos.

alter table public.profiles add column if not exists viewer_ref text;
create unique index if not exists profiles_viewer_ref_key on public.profiles (viewer_ref) where viewer_ref is not null;
create index if not exists ad_distributions_viewer_idx on public.ad_distributions (viewer_ref, created_at desc);

-- Liga o identificador anónimo do dispositivo à conta, para o histórico de atividade.
create or replace function public.link_viewer_ref(p_ref text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_ref text := btrim(coalesce(p_ref, ''));
begin
  if v_uid is null or length(v_ref) < 8 or length(v_ref) > 120 then
    return;
  end if;
  begin
    update public.profiles
      set viewer_ref = v_ref
      where id = v_uid and coalesce(viewer_ref, '') <> v_ref;
  exception when unique_violation then
    null; -- o dispositivo já está ligado a outra conta; não reatribuir
  end;
end;
$$;

grant execute on function public.link_viewer_ref(text) to authenticated;

create or replace function public.my_activity(p_limit integer default 50)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with mine as (
    select viewer_ref from public.profiles where id = auth.uid()
  ), rows as (
    select d.id, d.ad_id, a.title as ad_title, s.name as store_name,
           d.event, d.watched_seconds, d.created_at
    from public.ad_distributions d
    join public.ads a on a.id = d.ad_id
    join public.stores s on s.id = d.store_id
    join mine on mine.viewer_ref = d.viewer_ref
    order by d.created_at desc
    limit greatest(1, least(coalesce(p_limit, 50), 200))
  )
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', rows.id,
        'ad_id', rows.ad_id,
        'ad_title', rows.ad_title,
        'store_name', rows.store_name,
        'event', rows.event,
        'watched_seconds', rows.watched_seconds,
        'created_at', rows.created_at
      ) order by rows.created_at desc
    ),
    '[]'::jsonb
  )
  from rows;
$$;

grant execute on function public.my_activity(integer) to authenticated;

-- Contas com acesso ao painel (qualquer função administrativa).
create or replace function public.admin_staff()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.has_role(auth.uid(), 'admin') then
    raise exception 'Apenas administradores podem consultar acessos.' using errcode = '42501';
  end if;

  return coalesce((
    select jsonb_agg(
      jsonb_build_object(
        'id', p.id,
        'full_name', p.full_name,
        'email', p.email,
        'country', p.country,
        'created_at', p.created_at,
        'roles', coalesce((
          select jsonb_agg(ur.role order by ur.role)
          from public.user_roles ur
          where ur.user_id = p.id
        ), '[]'::jsonb)
      ) order by p.created_at
    )
    from public.profiles p
    where exists (select 1 from public.user_roles ur where ur.user_id = p.id)
  ), '[]'::jsonb);
end;
$$;

grant execute on function public.admin_staff() to authenticated;

create or replace function public.admin_grant_role(p_email text, p_role public.app_role)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
begin
  if not public.has_role(auth.uid(), 'admin') then
    raise exception 'Apenas administradores podem gerir acessos.' using errcode = '42501';
  end if;

  select id into v_uid from public.profiles where lower(email) = lower(btrim(coalesce(p_email, '')));
  if v_uid is null then
    raise exception 'Não existe conta com esse email. Peça ao utilizador para se registar primeiro.'
      using errcode = 'P0001';
  end if;

  insert into public.user_roles (user_id, role) values (v_uid, p_role)
  on conflict (user_id, role) do nothing;

  perform public.write_audit('staff.role_granted', 'user_roles', v_uid, 'Acesso concedido', null,
    jsonb_build_object('role', p_role, 'email', lower(btrim(p_email))));
  return v_uid;
end;
$$;

create or replace function public.admin_revoke_role(p_user_id uuid, p_role public.app_role)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.has_role(auth.uid(), 'admin') then
    raise exception 'Apenas administradores podem gerir acessos.' using errcode = '42501';
  end if;
  if p_user_id = auth.uid() and p_role = 'admin' then
    raise exception 'Não pode remover o seu próprio acesso de administrador.' using errcode = 'P0001';
  end if;

  delete from public.user_roles where user_id = p_user_id and role = p_role;
  perform public.write_audit('staff.role_revoked', 'user_roles', p_user_id, 'Acesso removido', null,
    jsonb_build_object('role', p_role));
end;
$$;

revoke execute on function public.admin_grant_role(text, public.app_role) from anon;
revoke execute on function public.admin_revoke_role(uuid, public.app_role) from anon;
grant execute on function public.admin_grant_role(text, public.app_role) to authenticated;
grant execute on function public.admin_revoke_role(uuid, public.app_role) to authenticated;

-- Indicadores operacionais para a página de relatórios.
create or replace function public.admin_reports()
returns jsonb
language plpgsql
stable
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
    'stores', jsonb_build_object(
      'total', (select count(*) from public.stores),
      'active', (select count(*) from public.stores where status = 'active'),
      'pending', (select count(*) from public.stores where status in ('draft', 'payment_pending', 'under_review')),
      'suspended', (select count(*) from public.stores where status = 'suspended'),
      'rejected', (select count(*) from public.stores where status = 'rejected')
    ),
    'joins', jsonb_build_object(
      'confirmed_count', (select count(*) from public.store_join_payments where status = 'confirmed'),
      'confirmed_usd', (select coalesce(sum(amount_usd), 0) from public.store_join_payments where status = 'confirmed'),
      'pending_count', (select count(*) from public.store_join_payments where status in ('initiated', 'proof_submitted', 'under_review')),
      'rejected_count', (select count(*) from public.store_join_payments where status = 'rejected')
    ),
    'ads', jsonb_build_object(
      'in_review', (select count(*) from public.ads where status in ('submitted', 'under_review')),
      'approved', (select count(*) from public.ads where status = 'approved'),
      'active', (select count(*) from public.ads where status = 'active'),
      'paused', (select count(*) from public.ads where status = 'paused'),
      'rejected', (select count(*) from public.ads where status = 'rejected')
    ),
    'distribution', jsonb_build_object(
      'starts_24h', (select count(*) from public.ad_distributions where event = 'start' and created_at > now() - interval '24 hours'),
      'completes_24h', (select count(*) from public.ad_distributions where event = 'complete' and created_at > now() - interval '24 hours'),
      'abandons_24h', (select count(*) from public.ad_distributions where event = 'abandon' and created_at > now() - interval '24 hours'),
      'complaints_24h', (select count(*) from public.ad_distributions where event = 'complaint' and created_at > now() - interval '24 hours'),
      'starts_7d', (select count(*) from public.ad_distributions where event = 'start' and created_at > now() - interval '7 days'),
      'avg_watched_seconds_24h', (select coalesce(round(avg(watched_seconds)), 0) from public.ad_distributions where created_at > now() - interval '24 hours')
    ),
    'payouts', jsonb_build_object(
      'verified', (select count(*) from public.store_payout_accounts where status = 'verified'),
      'pending', (select count(*) from public.store_payout_accounts where status in ('submitted', 'under_review'))
    )
  ) into v_result;

  return v_result;
end;
$$;

grant execute on function public.admin_reports() to authenticated;
