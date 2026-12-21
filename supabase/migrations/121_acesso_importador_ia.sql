-- 121: define quem pode usar o importador IA.
-- Administração e lojas ativas com anúncios externos no plano.

create or replace function public.can_use_ad_importer(p_user uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_staff(p_user)
    or exists (
      select 1
      from public.stores s
      join public.subscription_plans sp on sp.code = s.plan_code
      where s.owner_id = p_user
        and s.status = 'active'
        and (s.is_house or coalesce(sp.external_ad_limit, 0) > 0)
    );
$$;

revoke all on function public.can_use_ad_importer(uuid) from public, anon;
grant execute on function public.can_use_ad_importer(uuid) to authenticated, service_role;

create or replace function public.create_ad_import_job(p_source_url text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_url text := trim(coalesce(p_source_url, ''));
  v_row public.ad_import_jobs;
  v_recent integer;
begin
  if v_user is null then
    raise exception 'Sessão necessária.' using errcode = '42501';
  end if;
  if not public.can_use_ad_importer(v_user) then
    raise exception 'O importador IA está disponível para administração e planos com anúncios externos.'
      using errcode = '42501';
  end if;
  if v_url !~* '^https?://' or length(v_url) > 2000 then
    raise exception 'Indique um URL http(s) válido.' using errcode = 'P0001';
  end if;

  select count(*) into v_recent
  from public.ad_import_jobs
  where created_by = v_user and created_at > now() - interval '1 hour';
  if v_recent >= 10 then
    raise exception 'Limite de importações por hora atingido.' using errcode = 'P0001';
  end if;

  insert into public.ad_import_jobs (created_by, source_url)
  values (v_user, v_url)
  returning * into v_row;

  perform public.write_audit('ad_import.created', 'ad_import_jobs', v_row.id, null, null,
    jsonb_build_object('source_url', v_row.source_url));
  return to_jsonb(v_row);
end;
$$;

revoke all on function public.create_ad_import_job(text) from public, anon;
grant execute on function public.create_ad_import_job(text) to authenticated;

notify pgrst, 'reload schema';
