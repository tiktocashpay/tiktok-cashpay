-- 084: a tabela audit_logs não pode ser lida diretamente por authenticated.
do $$
begin
  if exists (
    select 1
    from information_schema.role_table_grants
    where table_schema = 'public'
      and table_name = 'audit_logs'
      and grantee = 'authenticated'
      and privilege_type = 'SELECT'
  ) then
    raise exception 'authenticated ainda pode ler audit_logs diretamente';
  end if;

  if exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'audit_logs'
  ) then
    raise exception 'audit_logs ainda tem políticas diretas';
  end if;
end $$;
