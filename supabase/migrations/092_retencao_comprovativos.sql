-- Comprovativos: retenção operacional de 3 dias.
-- O ficheiro é removido do Storage; o registo e a referência permanecem no histórico.
create or replace function public.purge_expired_proofs(p_days integer default 3)
returns jsonb
language plpgsql
security definer
set search_path = public, storage
as $$
declare
  v_cutoff timestamptz := now() - make_interval(days => greatest(coalesce(p_days, 3), 1));
  v_join integer := 0;
  v_participation integer := 0;
  v_declaration integer := 0;
  v_package integer := 0;
  v_external integer := 0;
begin
  delete from storage.objects o
  using public.store_join_payments p
  where o.bucket_id = 'join-proofs'
    and o.name = p.proof_path
    and p.proof_path is not null
    and p.proof_path not like 'purged:%'
    and p.created_at < v_cutoff;

  update public.store_join_payments p
  set proof_path = 'purged:' || p.proof_path
  where p.proof_path is not null
    and p.proof_path not like 'purged:%'
    and p.created_at < v_cutoff;
  get diagnostics v_join = row_count;

  delete from storage.objects o
  using public.participation_payments p
  where o.bucket_id = 'participation-proofs'
    and o.name = p.proof_path
    and p.proof_path not like 'purged:%'
    and p.created_at < v_cutoff;

  update public.participation_payments p
  set proof_path = 'purged:' || p.proof_path
  where p.proof_path not like 'purged:%'
    and p.created_at < v_cutoff;
  get diagnostics v_participation = row_count;

  delete from storage.objects o
  using public.declaration_payments p
  where o.bucket_id = 'declaration-proofs'
    and o.name = p.proof_path
    and p.proof_path not like 'purged:%'
    and p.created_at < v_cutoff;

  update public.declaration_payments p
  set proof_path = 'purged:' || p.proof_path
  where p.proof_path not like 'purged:%'
    and p.created_at < v_cutoff;
  get diagnostics v_declaration = row_count;

  delete from storage.objects o
  using public.package_purchases p
  where o.bucket_id = 'package-proofs'
    and o.name = p.proof_path
    and p.proof_path is not null
    and p.proof_path not like 'purged:%'
    and p.created_at < v_cutoff;

  update public.package_purchases p
  set proof_path = 'purged:' || p.proof_path
  where p.proof_path is not null
    and p.proof_path not like 'purged:%'
    and p.created_at < v_cutoff;
  get diagnostics v_package = row_count;

  delete from storage.objects o
  using public.external_ad_requests p
  where o.bucket_id = 'external-ad-proofs'
    and o.name = p.proof_path
    and p.proof_path is not null
    and p.proof_path not like 'purged:%'
    and p.created_at < v_cutoff;

  update public.external_ad_requests p
  set proof_path = 'purged:' || p.proof_path
  where p.proof_path is not null
    and p.proof_path not like 'purged:%'
    and p.created_at < v_cutoff;
  get diagnostics v_external = row_count;

  return jsonb_build_object(
    'cutoff', v_cutoff,
    'join', v_join,
    'participation', v_participation,
    'declaration', v_declaration,
    'package', v_package,
    'external', v_external
  );
end;
$$;

revoke all on function public.purge_expired_proofs(integer) from public;
grant execute on function public.purge_expired_proofs(integer) to service_role;

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    execute 'create extension if not exists pg_cron';
    if exists (select 1 from cron.job where jobname = 'purge-expired-payment-proofs') then
      perform cron.unschedule('purge-expired-payment-proofs');
    end if;
    perform cron.schedule(
      'purge-expired-payment-proofs',
      '15 3 * * *',
      $cron$select public.purge_expired_proofs(3);$cron$
    );
  end if;
end $$;

notify pgrst, 'reload schema';
