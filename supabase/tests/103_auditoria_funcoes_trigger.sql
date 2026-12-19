-- 103: auditoria dos privilégios das funções de trigger e backoffice.
\set ON_ERROR_STOP on

begin;

do $$
declare
  r record;
begin
  for r in
    select p.oid, p.oid::regprocedure::text as signature
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.prorettype = 'trigger'::regtype
  loop
    if has_function_privilege('anon', r.oid, 'EXECUTE') then
      raise exception 'anon executa a função de trigger %', r.signature;
    end if;
    if has_function_privilege('authenticated', r.oid, 'EXECUTE') then
      raise exception 'authenticated executa a função de trigger %', r.signature;
    end if;
  end loop;

  assert not has_function_privilege(
    'anon',
    'public.admin_save_package(uuid, text, text, text, numeric, text, integer, integer, integer, numeric, boolean, integer, boolean)',
    'EXECUTE'
  ), 'anon guarda pacotes';
  assert has_function_privilege(
    'authenticated',
    'public.admin_save_package(uuid, text, text, text, numeric, text, integer, integer, integer, numeric, boolean, integer, boolean)',
    'EXECUTE'
  ), 'authenticated perdeu admin_save_package';
end;
$$;

rollback;
