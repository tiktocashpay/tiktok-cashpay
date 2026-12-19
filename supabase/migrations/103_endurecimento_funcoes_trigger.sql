-- 103: remove a execução direta das funções de trigger e de backoffice.
-- As funções de trigger continuam a correr nos INSERT/UPDATE; o PostgreSQL não
-- exige EXECUTE ao role que dispara o trigger.

do $$
declare
  r record;
begin
  for r in
    select p.oid::regprocedure as signature
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.prorettype = 'trigger'::regtype
  loop
    execute format('revoke all on function %s from public, anon, authenticated', r.signature);
  end loop;
end;
$$;

revoke all on function public.admin_save_package(
  uuid, text, text, text, numeric, text, integer, integer, integer, numeric, boolean, integer, boolean
) from public, anon;

grant execute on function public.admin_save_package(
  uuid, text, text, text, numeric, text, integer, integer, integer, numeric, boolean, integer, boolean
) to authenticated;

notify pgrst, 'reload schema';
