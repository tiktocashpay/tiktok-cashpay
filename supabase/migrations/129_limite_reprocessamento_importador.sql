-- 129: limita o reprocessamento de trabalhos do importador IA.
-- Cada trabalho pode ser reivindicado no máximo três vezes, com um intervalo
-- mínimo de 30 segundos entre falhas, e cada utilizador só pode ter um
-- trabalho em processamento ao mesmo tempo.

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
  v_active integer;
  v_max_attempts constant integer := 3;
begin
  if v_user is null then
    raise exception 'Sessão necessária.' using errcode = '42501';
  end if;
  if not public.can_use_ad_importer(v_user) then
    raise exception 'O importador IA está disponível para administração e planos com anúncios externos.'
      using errcode = '42501';
  end if;

  select count(*) into v_active
  from public.ad_import_jobs
  where created_by = v_user
    and status = 'processing'
    and coalesce(processing_started_at, updated_at) > now() - interval '5 minutes';

  if v_active > 0 then
    raise exception 'Já tem uma importação em processamento. Aguarde a conclusão.'
      using errcode = 'P0001';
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
  if v_row.attempts >= v_max_attempts then
    raise exception 'Limite de tentativas desta importação atingido.' using errcode = 'P0001';
  end if;
  if v_row.status = 'failed'
     and coalesce(v_row.processing_started_at, v_row.updated_at) > now() - interval '30 seconds' then
    raise exception 'Aguarde 30 segundos antes de tentar novamente.' using errcode = 'P0001';
  end if;

  update public.ad_import_jobs
  set status = 'processing',
      processing_token = v_token,
      processing_started_at = now(),
      attempts = attempts + 1,
      updated_at = now(),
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
