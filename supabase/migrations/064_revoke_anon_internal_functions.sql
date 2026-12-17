-- 064: remove o acesso anónimo às funções internas e de backoffice.
-- As funções públicas e o leitor de anúncios continuam disponíveis sem sessão.

do $$
declare
  r record;
begin
  for r in
    select p.oid::regprocedure as signature
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.prokind = 'f'
      and p.prorettype <> 'trigger'::regtype
      and p.proname !~ '^_'
      and p.proname not in ('create_staff', 'write_audit')
      and p.proname !~ '^(public_|external_|next_ad$|record_ad_event$|create_external_ad_request$|submit_external_ad_payment$|currency_for_country$|is_supported_video_url$)'
  loop
    execute format('revoke execute on function %s from public, anon', r.signature);
    execute format('grant execute on function %s to authenticated', r.signature);
  end loop;
end;
$$;

notify pgrst, 'reload schema';
