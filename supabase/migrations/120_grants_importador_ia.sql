-- 120: a Edge Function usa service_role para ler/escrever os jobs.
-- O revoke da 119 removeu também o acesso herdado do service_role.

grant select, insert, update on public.ad_import_jobs to service_role;

notify pgrst, 'reload schema';
