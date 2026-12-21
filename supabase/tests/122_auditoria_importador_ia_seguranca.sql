-- 122: auditoria do endurecimento do importador IA.
\set ON_ERROR_STOP on

begin;

select set_config('request.jwt.claims', '{"aal":"aal2"}', false);

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
values
  ('00000000-0000-0000-0000-000000002201', 'ai-seguranca@example.test', now(),
   '{"full_name":"AI Segurança","country":"Angola","currency":"AOA","terms_accepted":true,"age_confirmed":true}'::jsonb)
on conflict (id) do nothing;

insert into public.stores
  (id, owner_id, name, slug, description, country, status, ad_limit, daily_start_cap, plan_code, is_house)
values
  ('00000000-0000-0000-0000-0000000022a1', '00000000-0000-0000-0000-000000002201',
   'QA AI Segurança', 'qa-ai-seguranca-122', 'Loja de teste do importador.', 'Angola', 'active', 25, 200,
   'plano_3', false);

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000002201', false);

do $$
declare
  i integer;
  v_blocked boolean := false;
begin
  for i in 1..10 loop
    perform public.create_ad_import_job('https://example.com/pagina-' || i);
  end loop;
  begin
    perform public.create_ad_import_job('https://example.com/pagina-11');
  exception when others then
    v_blocked := true;
  end;
  if not v_blocked then
    raise exception 'o 11.º job por hora não foi bloqueado';
  end if;
end $$;

do $$
declare
  v_id uuid;
  v_job jsonb;
  v_first_token uuid;
  v_blocked boolean := false;
begin
  select id into v_id
  from public.ad_import_jobs
  where created_by = '00000000-0000-0000-0000-000000002201'
  order by created_at
  limit 1;

  v_job := public.claim_ad_import_job(v_id);
  if (v_job ->> 'status') <> 'processing' then
    raise exception 'job não passou a processing';
  end if;
  if nullif(v_job ->> 'processing_token', '') is null then
    raise exception 'job sem token de processamento';
  end if;
  v_first_token := (v_job ->> 'processing_token')::uuid;

  begin
    perform public.claim_ad_import_job(v_id);
  exception when others then
    v_blocked := true;
  end;
  if not v_blocked then
    raise exception 'o mesmo job foi reivindicado duas vezes';
  end if;

  update public.ad_import_jobs
  set processing_started_at = now() - interval '6 minutes'
  where id = v_id;

  v_job := public.claim_ad_import_job(v_id);
  if (v_job ->> 'processing_token')::uuid = v_first_token then
    raise exception 'o token de processamento não mudou';
  end if;
  if (v_job ->> 'attempts')::integer <> 2 then
    raise exception 'o número de tentativas não foi incrementado';
  end if;
end $$;

set role authenticated;

do $$
begin
  begin
    insert into public.ad_import_jobs (created_by, source_url)
    values ('00000000-0000-0000-0000-000000002201', 'https://example.com/direto');
    raise exception 'insert direto passou';
  exception
    when insufficient_privilege then null;
    when others then
      if sqlerrm like 'insert direto passou%' then raise; end if;
  end;
end $$;

do $$
begin
  begin
    update public.ad_import_jobs
    set status = 'failed'
    where created_by = '00000000-0000-0000-0000-000000002201';
    raise exception 'update direto passou';
  exception
    when insufficient_privilege then null;
    when others then
      if sqlerrm like 'update direto passou%' then raise; end if;
  end;
end $$;

reset role;

rollback;
