-- 121: auditoria do acesso ao importador IA.
\set ON_ERROR_STOP on

begin;

select set_config('request.jwt.claims', '{"aal":"aal2"}', false);

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
values
  ('00000000-0000-0000-0000-000000002101', 'ai-starter@example.test', now(),
   '{"full_name":"AI Starter","country":"Angola","currency":"AOA","terms_accepted":true,"age_confirmed":true}'::jsonb),
  ('00000000-0000-0000-0000-000000002102', 'ai-plano3@example.test', now(),
   '{"full_name":"AI Plano 3","country":"Angola","currency":"AOA","terms_accepted":true,"age_confirmed":true}'::jsonb),
  ('00000000-0000-0000-0000-000000002103', 'ai-sem-loja@example.test', now(),
   '{"full_name":"AI Sem Loja","country":"Angola","currency":"AOA","terms_accepted":true,"age_confirmed":true}'::jsonb)
on conflict (id) do nothing;

insert into public.stores
  (id, owner_id, name, slug, description, country, status, ad_limit, daily_start_cap, plan_code, is_house)
values
  ('00000000-0000-0000-0000-0000000021a1', '00000000-0000-0000-0000-000000002101',
   'QA AI Starter', 'qa-ai-starter-121', 'Loja de teste do importador.', 'Angola', 'active', 3, 50,
   'loja_semestral', false),
  ('00000000-0000-0000-0000-0000000021a2', '00000000-0000-0000-0000-000000002102',
   'QA AI Plano 3', 'qa-ai-plano3-121', 'Loja de teste do importador.', 'Angola', 'active', 25, 200,
   'plano_3', false);

do $$
begin
  if public.can_use_ad_importer('00000000-0000-0000-0000-000000002101') then
    raise exception 'plano sem anúncios externos recebeu acesso';
  end if;
  if not public.can_use_ad_importer('00000000-0000-0000-0000-000000002102') then
    raise exception 'plano com anúncios externos não recebeu acesso';
  end if;
  if public.can_use_ad_importer('00000000-0000-0000-0000-000000002103') then
    raise exception 'utilizador sem loja recebeu acesso';
  end if;
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000002101', false);

do $$
declare
  v_blocked boolean := false;
begin
  begin
    perform public.create_ad_import_job('https://example.com');
  exception when others then
    v_blocked := true;
  end;
  if not v_blocked then raise exception 'plano sem anúncios externos criou job'; end if;
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000002102', false);

do $$
declare
  v_job jsonb;
begin
  v_job := public.create_ad_import_job('https://example.com');
  if (v_job ->> 'status') <> 'queued' then raise exception 'job não ficou em fila'; end if;
  if not exists (
    select 1 from public.ad_import_jobs
    where created_by = '00000000-0000-0000-0000-000000002102'
      and source_url = 'https://example.com'
  ) then
    raise exception 'job não foi guardado';
  end if;
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000002103', false);

do $$
declare
  v_blocked boolean := false;
begin
  begin
    perform public.create_ad_import_job('https://example.com');
  exception when others then
    v_blocked := true;
  end;
  if not v_blocked then raise exception 'utilizador sem loja criou job'; end if;
end $$;

rollback;
