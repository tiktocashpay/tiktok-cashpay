-- 122: endurece o importador IA.
-- - utilizadores deixam de poder inserir/atualizar jobs diretamente;
-- - o limite por hora passa a ser atómico por utilizador;
-- - cada execução reivindica o job com um token e um bloqueio temporal.

alter table public.ad_import_jobs
  add column if not exists processing_token uuid,
  add column if not exists processing_started_at timestamptz,
  add column if not exists attempts integer not null default 0;

create index if not exists ad_import_jobs_processing_idx
  on public.ad_import_jobs (status, processing_started_at);

drop policy if exists ad_import_jobs_insert on public.ad_import_jobs;
drop policy if exists ad_import_jobs_update on public.ad_import_jobs;

revoke insert, update on public.ad_import_jobs from authenticated;
revoke all on public.ad_import_jobs from anon;
grant select on public.ad_import_jobs to authenticated;
grant select, insert, update on public.ad_import_jobs to service_role;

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

  perform pg_advisory_xact_lock(hashtextextended(v_user::text, 0));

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

create or replace function public.claim_ad_import_job(p_job_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_row public.ad_import_jobs;
  v_token uuid := gen_random_uuid();
begin
  if v_user is null then
    raise exception 'Sessão necessária.' using errcode = '42501';
  end if;
  if not public.can_use_ad_importer(v_user) then
    raise exception 'O importador IA está disponível para administração e planos com anúncios externos.'
      using errcode = '42501';
  end if;

  select * into v_row
  from public.ad_import_jobs
  where id = p_job_id
  for update;

  if v_row.id is null then
    raise exception 'Importação não encontrada.' using errcode = 'P0001';
  end if;
  if v_row.created_by <> v_user and not public.is_staff(v_user) then
    raise exception 'Sem permissão para esta importação.' using errcode = '42501';
  end if;
  if v_row.status in ('completed', 'approved', 'rejected') then
    raise exception 'Esta importação já foi concluída.' using errcode = 'P0001';
  end if;
  if v_row.status = 'processing'
     and coalesce(v_row.processing_started_at, v_row.updated_at) > now() - interval '5 minutes' then
    raise exception 'Esta importação já está a ser processada.' using errcode = 'P0001';
  end if;

  update public.ad_import_jobs
  set status = 'processing',
      processing_token = v_token,
      processing_started_at = now(),
      attempts = attempts + 1,
      error = null
  where id = p_job_id
  returning * into v_row;

  perform public.write_audit('ad_import.claimed', 'ad_import_jobs', v_row.id, null, null,
    jsonb_build_object('attempt', v_row.attempts));

  return to_jsonb(v_row);
end;
$$;

revoke all on function public.claim_ad_import_job(uuid) from public, anon;
grant execute on function public.claim_ad_import_job(uuid) to authenticated;

notify pgrst, 'reload schema';
