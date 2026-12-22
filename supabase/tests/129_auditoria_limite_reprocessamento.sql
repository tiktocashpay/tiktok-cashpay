-- 129: limite de tentativas, cooldown e um job ativo por utilizador.
\set ON_ERROR_STOP on

begin;

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
values
  ('00000000-0000-0000-0000-000000012901', 'qa-import-129@example.test', now(),
   '{"full_name":"QA Import 129","country":"Angola","currency":"AOA","terms_accepted":true,"age_confirmed":true}'::jsonb)
on conflict (id) do nothing;

insert into public.stores
  (id, owner_id, name, slug, description, country, status, ad_limit, daily_start_cap, plan_code, is_house)
values
  ('00000000-0000-0000-0000-0000000129a1', '00000000-0000-0000-0000-000000012901',
   'QA Import 129', 'qa-import-129', 'Loja de teste do limite de reprocessamento.', 'Angola', 'active',
   10, 100, 'plano_3', false);

select set_config('request.jwt.claims', '{"aal":"aal2"}', false);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000012901', false);

do $$
declare
  v_job1 uuid;
  v_job2 uuid;
  v_claim jsonb;
  v_blocked boolean;
begin
  v_job1 := (public.create_ad_import_job('https://example.com/qa-129-1') ->> 'id')::uuid;
  v_job2 := (public.create_ad_import_job('https://example.com/qa-129-2') ->> 'id')::uuid;

  v_claim := public.claim_ad_import_job(v_job1);
  if (v_claim ->> 'attempts')::integer <> 1 then
    raise exception 'a primeira tentativa devia ser 1';
  end if;

  v_blocked := false;
  begin
    perform public.claim_ad_import_job(v_job2);
  exception when others then
    v_blocked := true;
    if sqlerrm not like '%importação em processamento%' then raise; end if;
  end;
  if not v_blocked then
    raise exception 'foi permitido processar dois jobs ao mesmo tempo';
  end if;

  update public.ad_import_jobs
  set processing_started_at = now() - interval '6 minutes'
  where id = v_job1;

  v_claim := public.claim_ad_import_job(v_job1);
  if (v_claim ->> 'attempts')::integer <> 2 then
    raise exception 'a segunda tentativa devia ser 2';
  end if;

  update public.ad_import_jobs
  set status = 'failed', updated_at = now()
  where id = v_job1;

  v_blocked := false;
  begin
    perform public.claim_ad_import_job(v_job1);
  exception when others then
    v_blocked := true;
    if sqlerrm not like '%30 segundos%' then raise; end if;
  end;
  if not v_blocked then
    raise exception 'o cooldown de 30 segundos não foi aplicado';
  end if;

  update public.ad_import_jobs
  set updated_at = now() - interval '31 seconds',
      processing_started_at = now() - interval '31 seconds'
  where id = v_job1;

  v_claim := public.claim_ad_import_job(v_job1);
  if (v_claim ->> 'attempts')::integer <> 3 then
    raise exception 'a terceira tentativa devia ser 3';
  end if;

  update public.ad_import_jobs
  set status = 'failed', updated_at = now() - interval '31 seconds',
      processing_started_at = now() - interval '31 seconds'
  where id = v_job1;

  v_blocked := false;
  begin
    perform public.claim_ad_import_job(v_job1);
  exception when others then
    v_blocked := true;
    if sqlerrm not like '%Limite de tentativas%' then raise; end if;
  end;
  if not v_blocked then
    raise exception 'a quarta tentativa não foi bloqueada';
  end if;
end $$;

rollback;
