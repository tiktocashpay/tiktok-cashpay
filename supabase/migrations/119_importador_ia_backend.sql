-- 119: backend do importador IA de anúncios.
-- O frontend não é alterado nesta migração. A Edge Function ai-ad-import usa
-- service role para atualizar o job; utilizadores autenticados só veem os seus.

create table if not exists public.ad_import_jobs (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references public.profiles (id) on delete cascade,
  source_url text not null check (source_url ~* '^https?://' and length(source_url) <= 2000),
  status text not null default 'queued'
    check (status in ('queued', 'processing', 'completed', 'failed', 'approved', 'rejected')),
  provider text not null default 'openrouter',
  model text,
  extracted jsonb not null default '{}'::jsonb,
  error text,
  approved_request_id uuid references public.external_ad_requests (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists ad_import_jobs_created_by_idx
  on public.ad_import_jobs (created_by, created_at desc);
create index if not exists ad_import_jobs_status_idx
  on public.ad_import_jobs (status, created_at desc);

drop trigger if exists set_updated_at on public.ad_import_jobs;
create trigger set_updated_at
  before update on public.ad_import_jobs
  for each row execute function public.set_updated_at();

alter table public.ad_import_jobs enable row level security;

drop policy if exists ad_import_jobs_select on public.ad_import_jobs;
create policy ad_import_jobs_select on public.ad_import_jobs
  for select to authenticated
  using (created_by = auth.uid() or public.is_staff(auth.uid()));

drop policy if exists ad_import_jobs_insert on public.ad_import_jobs;
create policy ad_import_jobs_insert on public.ad_import_jobs
  for insert to authenticated
  with check (created_by = auth.uid());

drop policy if exists ad_import_jobs_update on public.ad_import_jobs;
create policy ad_import_jobs_update on public.ad_import_jobs
  for update to authenticated
  using (created_by = auth.uid() or public.is_staff(auth.uid()))
  with check (created_by = auth.uid() or public.is_staff(auth.uid()));

revoke all on public.ad_import_jobs from anon, authenticated;
grant select, insert, update on public.ad_import_jobs to authenticated;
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

create or replace function public.my_ad_import_jobs()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(to_jsonb(j) order by j.created_at desc), '[]'::jsonb)
  from public.ad_import_jobs j
  where j.created_by = auth.uid();
$$;

revoke all on function public.my_ad_import_jobs() from public, anon;
grant execute on function public.my_ad_import_jobs() to authenticated;

create or replace function public.admin_ad_import_jobs()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_staff(auth.uid()) then
    raise exception 'Acesso restrito à administração.' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(to_jsonb(j) order by j.created_at desc)
    from public.ad_import_jobs j
  ), '[]'::jsonb);
end;
$$;

revoke all on function public.admin_ad_import_jobs() from public, anon;
grant execute on function public.admin_ad_import_jobs() to authenticated;

notify pgrst, 'reload schema';
