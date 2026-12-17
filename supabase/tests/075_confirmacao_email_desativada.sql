begin;

do $$
declare
  v_required boolean;
  v_default text;
begin
  select require_email_confirmation into v_required
  from public.platform_settings
  where id = 1;

  if coalesce(v_required, true) then
    raise exception 'confirmação de email devia estar desativada';
  end if;

  select column_default into v_default
  from information_schema.columns
  where table_schema = 'public'
    and table_name = 'platform_settings'
    and column_name = 'require_email_confirmation';

  if v_default <> 'false' then
    raise exception 'default da confirmação de email errado: %', v_default;
  end if;
end $$;

rollback;
