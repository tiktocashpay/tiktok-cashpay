-- TikTok CashPay — 087 — KYC com TikTok, fotografia e definições da conta
-- Adiciona os dados públicos de verificação exigidos pela plataforma, limita
-- os ficheiros a 5 MB e expõe a taxa única de verificação ao frontend.

alter table public.kyc_verifications
  add column if not exists tiktok_url text,
  add column if not exists profile_photo_path text;

update storage.buckets
set file_size_limit = 5242880,
    allowed_mime_types = array['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
where id = 'kyc-documents';

alter table public.finance_settings
  add column if not exists kyc_verification_fee_usd numeric(14, 2) not null default 5
    check (kyc_verification_fee_usd >= 0);

create or replace function public.public_platform_terms()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'auto_reward_enabled', fs.auto_reward_enabled,
    'reward_per_complete_usd', fs.reward_per_complete_usd,
    'store_charge_per_complete_usd', fs.store_charge_per_complete_usd,
    'withdrawal_limit_usd', fs.withdrawal_limit_usd,
    'withdrawal_fee_pct', fs.withdrawal_fee_pct,
    'withdrawal_sla_hours', fs.withdrawal_sla_hours,
    'min_watch_seconds', fs.min_watch_seconds,
    'kyc_verification_fee_usd', fs.kyc_verification_fee_usd,
    'terms_version', ps.terms_version,
    'privacy_version', ps.privacy_version,
    'kyc_required_for_withdrawal', true,
    'email_confirmation_required', ps.require_email_confirmation,
    'community_required', ps.community_required,
    'community_min_members', ps.community_min_members,
    'participation_enabled', fs.participation_enabled,
    'declaration_enabled', fs.declaration_enabled,
    'participation_requires_kyc', fs.participation_requires_kyc,
    'declaration_threshold_pct', fs.declaration_threshold_pct,
    'declaration_fee_pct', fs.declaration_fee_pct,
    'declaration_bonus_pct', fs.declaration_bonus_pct,
    'declaration_near_limit_pct', fs.declaration_near_limit_pct,
    'declaration_period_days', fs.declaration_period_days
  )
  from public.finance_settings fs
  cross join public.platform_settings ps
  where fs.id = 1 and ps.id = 1;
$$;

revoke all on function public.public_platform_terms() from public;
grant execute on function public.public_platform_terms() to anon, authenticated;

create or replace function public.submit_kyc(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles;
  v_full_name text := trim(coalesce(p_payload ->> 'full_name', ''));
  v_dob date;
  v_country text := trim(coalesce(p_payload ->> 'country', ''));
  v_doc_type text := lower(trim(coalesce(p_payload ->> 'document_type', '')));
  v_doc_number text := trim(coalesce(p_payload ->> 'document_number', ''));
  v_path text := trim(coalesce(p_payload ->> 'document_path', ''));
  v_tiktok text := trim(coalesce(p_payload ->> 'tiktok_url', ''));
  v_profile_photo text := trim(coalesce(p_payload ->> 'profile_photo_path', ''));
  v_age integer;
begin
  if v_uid is null then
    raise exception 'Sessão necessária.' using errcode = '42501';
  end if;
  select * into v_profile from public.profiles where id = v_uid;
  if v_profile.id is null then
    raise exception 'Perfil não encontrado.' using errcode = 'P0001';
  end if;
  if v_profile.terms_accepted_at is null or v_profile.age_confirmed_at is null then
    raise exception 'Aceite os termos e confirme a idade antes de enviar o KYC.' using errcode = 'P0001';
  end if;
  if v_profile.kyc_status = 'verified' then
    raise exception 'A verificação de identidade já está concluída.' using errcode = 'P0001';
  end if;
  if length(v_full_name) < 3 then
    raise exception 'Indique o nome completo como consta no documento.' using errcode = 'P0001';
  end if;
  begin
    v_dob := (p_payload ->> 'date_of_birth')::date;
  exception when others then
    raise exception 'Data de nascimento inválida.' using errcode = 'P0001';
  end;
  v_age := date_part('year', age(v_dob))::integer;
  if v_age < 18 then
    raise exception 'É necessário ter 18 anos ou mais.' using errcode = 'P0001';
  end if;
  if length(v_country) < 2 then
    raise exception 'Indique o país de residência.' using errcode = 'P0001';
  end if;
  if v_doc_type not in ('passport', 'national_id', 'drivers_license', 'residence_permit') then
    raise exception 'Tipo de documento inválido.' using errcode = 'P0001';
  end if;
  if length(v_doc_number) < 4 then
    raise exception 'Indique o número do documento.' using errcode = 'P0001';
  end if;
  if v_path = '' or v_path not like v_uid::text || '/%' then
    raise exception 'O documento tem de ser enviado para a sua pasta privada.' using errcode = 'P0001';
  end if;
  if v_profile_photo = '' or v_profile_photo not like v_uid::text || '/%' then
    raise exception 'A fotografia de perfil tem de ser enviada para a sua pasta privada.' using errcode = 'P0001';
  end if;
  if v_tiktok like '@%' then
    v_tiktok := 'https://www.tiktok.com/' || v_tiktok;
  end if;
  if v_tiktok !~* '^https://(www\.)?tiktok\.com/@[A-Za-z0-9._-]+/?$' then
    raise exception 'Indique um link válido do TikTok, por exemplo https://www.tiktok.com/@o_seu_perfil.' using errcode = 'P0001';
  end if;

  insert into public.kyc_verifications
    (user_id, full_name, date_of_birth, country, document_type, document_number, document_path,
     tiktok_url, profile_photo_path, submitted_at)
  values
    (v_uid, v_full_name, v_dob, v_country, v_doc_type, v_doc_number, v_path,
     v_tiktok, v_profile_photo, now())
  on conflict (user_id) do update set
    full_name = excluded.full_name,
    date_of_birth = excluded.date_of_birth,
    country = excluded.country,
    document_type = excluded.document_type,
    document_number = excluded.document_number,
    document_path = excluded.document_path,
    tiktok_url = excluded.tiktok_url,
    profile_photo_path = excluded.profile_photo_path,
    submitted_at = now(),
    reviewed_at = null,
    reviewed_by = null,
    review_reason = null;

  update public.profiles
  set kyc_status = 'pending',
      kyc_submitted_at = now(),
      kyc_reviewed_at = null,
      kyc_review_reason = null
  where id = v_uid;

  perform public.write_audit(
    'kyc.submitted', 'profiles', v_uid, 'Verificação de identidade submetida',
    null, jsonb_build_object('document_type', v_doc_type, 'tiktok_url', v_tiktok)
  );

  return jsonb_build_object('status', 'pending');
end;
$$;

revoke all on function public.submit_kyc(jsonb) from public;
grant execute on function public.submit_kyc(jsonb) to authenticated;

create or replace function public.my_kyc_status()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles;
  v_row public.kyc_verifications;
begin
  if v_uid is null then
    raise exception 'Sessão necessária.' using errcode = '42501';
  end if;
  select * into v_profile from public.profiles where id = v_uid;
  select * into v_row from public.kyc_verifications where user_id = v_uid;
  return jsonb_build_object(
    'status', coalesce(v_profile.kyc_status, 'unverified'),
    'submitted_at', v_profile.kyc_submitted_at,
    'reviewed_at', v_profile.kyc_reviewed_at,
    'review_reason', v_profile.kyc_review_reason,
    'document_type', v_row.document_type,
    'document_path', v_row.document_path,
    'tiktok_url', v_row.tiktok_url,
    'profile_photo_path', v_row.profile_photo_path,
    'terms_accepted_at', v_profile.terms_accepted_at,
    'age_confirmed_at', v_profile.age_confirmed_at,
    'can_submit', v_profile.kyc_status in ('unverified', 'rejected')
      and v_profile.terms_accepted_at is not null
      and v_profile.age_confirmed_at is not null
  );
end;
$$;

revoke all on function public.my_kyc_status() from public;
grant execute on function public.my_kyc_status() to authenticated;

create or replace function public.admin_kyc_queue()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.can_finance(auth.uid()) then
    raise exception 'Sem permissão financeira.' using errcode = '42501';
  end if;

  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'user_id', p.id,
      'full_name', p.full_name,
      'email', p.email,
      'country', p.country,
      'currency', p.currency,
      'status', p.kyc_status,
      'submitted_at', p.kyc_submitted_at,
      'reviewed_at', p.kyc_reviewed_at,
      'review_reason', p.kyc_review_reason,
      'legal_full_name', k.full_name,
      'date_of_birth', k.date_of_birth,
      'document_type', k.document_type,
      'document_number', k.document_number,
      'document_path', k.document_path,
      'tiktok_url', k.tiktok_url,
      'profile_photo_path', k.profile_photo_path
    ) order by p.kyc_submitted_at desc nulls last)
    from public.profiles p
    left join public.kyc_verifications k on k.user_id = p.id
    where p.kyc_status in ('pending', 'rejected')
  ), '[]'::jsonb);
end;
$$;

revoke all on function public.admin_kyc_queue() from public;
grant execute on function public.admin_kyc_queue() to authenticated;

create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Sessão necessária.' using errcode = '42501';
  end if;
  if exists (select 1 from public.stores where owner_id = v_uid) then
    raise exception 'Feche ou transfira a loja antes de eliminar a conta.' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.user_withdrawals
    where user_id = v_uid and status in ('requested', 'under_review', 'approved')
  ) then
    raise exception 'Existe um levantamento em processamento. Aguarde a conclusão.' using errcode = 'P0001';
  end if;
  delete from auth.users where id = v_uid;
exception
  when foreign_key_violation then
    raise exception 'Existem registos financeiros associados à conta. Contacte o suporte para concluir a eliminação.' using errcode = 'P0001';
end;
$$;

revoke all on function public.delete_my_account() from public;
grant execute on function public.delete_my_account() to authenticated;
