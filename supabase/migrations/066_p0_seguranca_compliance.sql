-- TikTok CashPay — 066 — Correções P0 de segurança, compliance e integridade
-- Cobre: termos/idade, KYC manual, confirmação de email, anti-fraude de
-- visualizações, recuperação de viewer_ref, reservas no admin e leitura de
-- prontidão operacional. Nenhum dado bancário, fiscal ou de identidade é
-- inventado por esta migração.

-- 1. Perfil: consentimento, idade e estado KYC ------------------------------

alter table public.profiles
  add column if not exists terms_accepted_at timestamptz,
  add column if not exists terms_version text,
  add column if not exists age_confirmed_at timestamptz,
  add column if not exists kyc_status text not null default 'unverified',
  add column if not exists kyc_submitted_at timestamptz,
  add column if not exists kyc_reviewed_at timestamptz,
  add column if not exists kyc_review_reason text,
  add column if not exists viewer_ref_rebound_at timestamptz;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'profiles_kyc_status_check'
  ) then
    alter table public.profiles
      add constraint profiles_kyc_status_check
      check (kyc_status in ('unverified', 'pending', 'verified', 'rejected'));
  end if;
end
$$;

-- 2. KYC: detalhes em tabela separada, com acesso restrito ------------------

create table if not exists public.kyc_verifications (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  full_name text not null,
  date_of_birth date not null,
  country text not null,
  document_type text not null,
  document_number text not null,
  document_path text not null,
  submitted_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references public.profiles (id) on delete set null,
  review_reason text
);

alter table public.kyc_verifications enable row level security;

drop policy if exists kyc_verifications_select_own on public.kyc_verifications;
create policy kyc_verifications_select_own on public.kyc_verifications
  for select to authenticated
  using (user_id = auth.uid() or public.can_finance(auth.uid()));

revoke all on public.kyc_verifications from anon, authenticated;
grant select on public.kyc_verifications to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'kyc-documents', 'kyc-documents', false, 8388608,
  array['application/pdf', 'image/jpeg', 'image/png']
)
on conflict (id) do nothing;

drop policy if exists kyc_documents_insert_own on storage.objects;
create policy kyc_documents_insert_own on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'kyc-documents'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists kyc_documents_select_own_or_finance on storage.objects;
create policy kyc_documents_select_own_or_finance on storage.objects
  for select to authenticated
  using (
    bucket_id = 'kyc-documents'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or public.can_finance(auth.uid())
    )
  );

-- 3. Configuração pública de termos e segurança -----------------------------

alter table public.platform_settings
  add column if not exists terms_version text not null default '2026-12-15',
  add column if not exists privacy_version text not null default '2026-12-15';

update public.platform_settings
set require_email_confirmation = true
where id = 1;

alter table public.finance_settings
  add column if not exists min_watch_seconds integer not null default 5
    check (min_watch_seconds between 1 and 600),
  add column if not exists max_completes_per_user_hour integer not null default 10
    check (max_completes_per_user_hour between 1 and 1000),
  add column if not exists max_completes_per_user_day integer not null default 30
    check (max_completes_per_user_day between 1 and 10000);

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
    'terms_version', ps.terms_version,
    'privacy_version', ps.privacy_version,
    'kyc_required_for_withdrawal', true,
    'email_confirmation_required', ps.require_email_confirmation
  )
  from public.finance_settings fs
  cross join public.platform_settings ps
  where fs.id = 1 and ps.id = 1;
$$;

revoke all on function public.public_platform_terms() from public;
grant execute on function public.public_platform_terms() to anon, authenticated;

-- 4. Registo: guardar consentimento e idade ---------------------------------

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_country text := coalesce(new.raw_user_meta_data ->> 'country', 'Reino Unido');
  v_currency text := upper(nullif(trim(coalesce(new.raw_user_meta_data ->> 'currency', '')), ''));
  v_iban text := nullif(upper(regexp_replace(coalesce(new.raw_user_meta_data ->> 'iban', ''), '\s', '', 'g')), '');
  v_bank text := nullif(trim(coalesce(new.raw_user_meta_data ->> 'bank_name', '')), '');
  v_holder text := nullif(trim(coalesce(new.raw_user_meta_data ->> 'iban_holder', '')), '');
  v_ref_code text := upper(nullif(trim(coalesce(new.raw_user_meta_data ->> 'referral_code', '')), ''));
  v_terms boolean := coalesce((new.raw_user_meta_data ->> 'terms_accepted')::boolean, false);
  v_age boolean := coalesce((new.raw_user_meta_data ->> 'age_confirmed')::boolean, false);
  v_terms_version text := nullif(trim(coalesce(new.raw_user_meta_data ->> 'terms_version', '')), '');
  v_affiliate uuid;
begin
  insert into public.profiles (
    id, full_name, email, country, currency, iban, iban_holder, bank_name,
    terms_accepted_at, terms_version, age_confirmed_at
  )
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    coalesce(new.email, ''),
    v_country,
    coalesce(v_currency, public.currency_for_country(v_country)),
    v_iban,
    v_holder,
    v_bank,
    case when v_terms then now() else null end,
    case when v_terms then coalesce(v_terms_version, '2026-12-15') else null end,
    case when v_age then now() else null end
  )
  on conflict (id) do update set
    iban = coalesce(excluded.iban, profiles.iban),
    iban_holder = coalesce(excluded.iban_holder, profiles.iban_holder),
    bank_name = coalesce(excluded.bank_name, profiles.bank_name),
    terms_accepted_at = coalesce(profiles.terms_accepted_at, excluded.terms_accepted_at),
    terms_version = coalesce(profiles.terms_version, excluded.terms_version),
    age_confirmed_at = coalesce(profiles.age_confirmed_at, excluded.age_confirmed_at);

  if v_ref_code is not null then
    select ap.user_id into v_affiliate
    from public.affiliate_profiles ap
    where ap.code = v_ref_code
      and ap.user_id <> new.id;

    if v_affiliate is not null
       and (select count(*) from public.affiliate_referrals r where r.affiliate_id = v_affiliate and r.status = 'active') < 30
       and not exists (select 1 from public.affiliate_referrals r where r.referred_id = new.id) then
      insert into public.affiliate_referrals (affiliate_id, referred_id, status)
      values (v_affiliate, new.id, 'active')
      on conflict (referred_id) do nothing;
    end if;
  end if;

  return new;
end;
$$;

-- 5. Aceitação de termos para contas existentes -----------------------------

create or replace function public.accept_legal_terms(
  p_terms_version text default '2026-12-15',
  p_age_confirmed boolean default false
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_version text := coalesce(nullif(trim(p_terms_version), ''), '2026-12-15');
begin
  if v_uid is null then
    raise exception 'Sessão necessária.' using errcode = '42501';
  end if;
  if not coalesce(p_age_confirmed, false) then
    raise exception 'É necessário confirmar que tem 18 anos ou mais.' using errcode = 'P0001';
  end if;

  update public.profiles
  set terms_accepted_at = coalesce(terms_accepted_at, now()),
      terms_version = case when terms_accepted_at is null then v_version else terms_version end,
      age_confirmed_at = coalesce(age_confirmed_at, now())
  where id = v_uid;

  perform public.write_audit(
    'legal.terms_accepted', 'profiles', v_uid, 'Termos e idade confirmados',
    null, jsonb_build_object('terms_version', v_version, 'age_confirmed', true)
  );
end;
$$;

revoke all on function public.accept_legal_terms(text, boolean) from public;
grant execute on function public.accept_legal_terms(text, boolean) to authenticated;

-- 6. Submissão e revisão manual de KYC --------------------------------------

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

  insert into public.kyc_verifications
    (user_id, full_name, date_of_birth, country, document_type, document_number, document_path, submitted_at)
  values
    (v_uid, v_full_name, v_dob, v_country, v_doc_type, v_doc_number, v_path, now())
  on conflict (user_id) do update set
    full_name = excluded.full_name,
    date_of_birth = excluded.date_of_birth,
    country = excluded.country,
    document_type = excluded.document_type,
    document_number = excluded.document_number,
    document_path = excluded.document_path,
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
    null, jsonb_build_object('document_type', v_doc_type)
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
      'document_path', k.document_path
    ) order by p.kyc_submitted_at desc nulls last)
    from public.profiles p
    left join public.kyc_verifications k on k.user_id = p.id
    where p.kyc_status in ('pending', 'rejected')
  ), '[]'::jsonb);
end;
$$;

revoke all on function public.admin_kyc_queue() from public;
grant execute on function public.admin_kyc_queue() to authenticated;

create or replace function public.admin_review_kyc(
  p_user_id uuid,
  p_status text,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile public.profiles;
begin
  if not public.can_finance(auth.uid()) then
    raise exception 'Sem permissão financeira.' using errcode = '42501';
  end if;
  if p_status not in ('verified', 'rejected') then
    raise exception 'Decisão inválida.' using errcode = 'P0001';
  end if;
  if length(trim(coalesce(p_reason, ''))) < 3 then
    raise exception 'Indique o motivo da decisão.' using errcode = 'P0001';
  end if;
  select * into v_profile from public.profiles where id = p_user_id for update;
  if v_profile.id is null then
    raise exception 'Utilizador não encontrado.' using errcode = 'P0001';
  end if;
  if v_profile.kyc_status <> 'pending' then
    raise exception 'Só um KYC pendente pode ser revisto.' using errcode = 'P0001';
  end if;

  update public.profiles
  set kyc_status = p_status,
      kyc_reviewed_at = now(),
      kyc_review_reason = trim(p_reason)
  where id = p_user_id;

  update public.kyc_verifications
  set reviewed_at = now(),
      reviewed_by = auth.uid(),
      review_reason = trim(p_reason)
  where user_id = p_user_id;

  perform public.write_audit(
    'kyc.' || p_status, 'profiles', p_user_id, trim(p_reason),
    jsonb_build_object('status', v_profile.kyc_status),
    jsonb_build_object('status', p_status)
  );
end;
$$;

revoke all on function public.admin_review_kyc(uuid, text, text) from public;
grant execute on function public.admin_review_kyc(uuid, text, text) to authenticated;

-- 7. Levantamentos exigem KYC verificado e termos aceites -------------------

create or replace function public.request_user_withdrawal(
  p_amount numeric,
  p_method text,
  p_details text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles;
  v_settings public.finance_settings;
  v_balance jsonb;
  v_amount_usd numeric;
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'Sessão necessária.' using errcode = '42501';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'Indique um valor positivo.' using errcode = 'P0001';
  end if;
  if length(trim(coalesce(p_method, ''))) < 3 then
    raise exception 'Indique o método de pagamento.' using errcode = 'P0001';
  end if;
  if length(trim(coalesce(p_details, ''))) < 5 then
    raise exception 'Indique os dados de pagamento.' using errcode = 'P0001';
  end if;

  select * into v_profile from public.profiles where id = v_uid for update;
  if v_profile.id is null then
    raise exception 'Perfil não encontrado.' using errcode = 'P0001';
  end if;
  if public.can_finance(v_uid) then
    raise exception 'Contas de administração e financeiro não podem pedir levantamento.' using errcode = 'P0001';
  end if;
  if v_profile.terms_accepted_at is null or v_profile.age_confirmed_at is null then
    raise exception 'Aceite os termos e confirme que tem 18 anos ou mais.' using errcode = 'P0001';
  end if;
  if v_profile.kyc_status <> 'verified' then
    raise exception 'A verificação de identidade (KYC) tem de estar aprovada antes do levantamento.' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.user_withdrawals
    where user_id = v_uid and status in ('requested', 'under_review', 'approved')
  ) then
    raise exception 'Já existe um levantamento em processamento.' using errcode = 'P0001';
  end if;

  select * into v_settings from public.finance_settings where id = 1;
  v_amount_usd := public._amount_to_usd(p_amount, v_profile.currency);
  if v_amount_usd > v_settings.withdrawal_limit_usd then
    raise exception 'O limite por levantamento é de % USD.', v_settings.withdrawal_limit_usd using errcode = 'P0001';
  end if;

  v_balance := public._user_wallet_balance(v_uid);
  if p_amount > coalesce((v_balance ->> 'available')::numeric, 0) then
    raise exception 'Saldo disponível insuficiente.' using errcode = 'P0001';
  end if;

  insert into public.user_withdrawals
    (user_id, amount, currency, amount_usd, fee_amount, status, payout_method, payout_details, due_at)
  values
    (v_uid, p_amount, v_profile.currency, v_amount_usd, 0, 'requested',
     trim(p_method), trim(p_details),
     now() + make_interval(hours => v_settings.withdrawal_sla_hours))
  returning id into v_id;

  perform public.write_audit(
    'wallet.withdrawal_requested',
    'user_withdrawals',
    v_id,
    'Pedido de levantamento',
    null,
    jsonb_build_object('amount', p_amount, 'currency', v_profile.currency, 'amount_usd', v_amount_usd)
  );
  return v_id;
end;
$$;

revoke all on function public.request_user_withdrawal(numeric, text, text) from public, anon;
grant execute on function public.request_user_withdrawal(numeric, text, text) to authenticated;

-- Rede de segurança: mesmo que um pedido antigo seja aprovado por SQL, não
-- pode ser pago sem KYC verificado e consentimento registado.
create or replace function public.enforce_withdrawal_kyc()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile public.profiles;
begin
  if new.status in ('approved', 'paid') and (tg_op = 'INSERT' or old.status is distinct from new.status) then
    select * into v_profile from public.profiles where id = new.user_id;
    if v_profile.terms_accepted_at is null or v_profile.age_confirmed_at is null then
      raise exception 'O utilizador não aceitou os termos/idade.' using errcode = 'P0001';
    end if;
    if v_profile.kyc_status <> 'verified' then
      raise exception 'O utilizador não tem KYC verificado.' using errcode = 'P0001';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists enforce_withdrawal_kyc on public.user_withdrawals;
create trigger enforce_withdrawal_kyc
  before insert or update of status on public.user_withdrawals
  for each row execute function public.enforce_withdrawal_kyc();

-- 8. Anti-fraude de visualizações -------------------------------------------

create or replace function public.record_ad_event(
  p_ad_id uuid,
  p_event text,
  p_watched_seconds integer,
  p_viewer_ref text,
  p_session_token uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_event public.distribution_event;
  v_store uuid;
  v_status public.ad_status;
  v_start public.ad_distributions;
  v_distribution_id uuid;
  v_settings public.finance_settings;
  v_profile public.profiles;
  v_elapsed integer;
  v_watched integer := least(3600, greatest(0, coalesce(p_watched_seconds, 0)));
  v_hour_count bigint;
  v_day_count bigint;
begin
  begin
    v_event := p_event::public.distribution_event;
  exception when invalid_text_representation then
    raise exception 'Evento inválido.' using errcode = 'P0001';
  end;

  if v_event = 'start' then
    raise exception 'O início é emitido por next_ad.' using errcode = 'P0001';
  end if;
  if p_session_token is null then
    raise exception 'Token de distribuição obrigatório.' using errcode = 'P0001';
  end if;
  if coalesce(trim(p_viewer_ref), '') = '' then
    raise exception 'Identificador de audiência ausente.' using errcode = 'P0001';
  end if;

  select * into v_start
  from public.ad_distributions
  where session_token = p_session_token
    and ad_id = p_ad_id
    and viewer_ref = p_viewer_ref
    and event = 'start'
  order by created_at desc
  limit 1;

  if v_start.id is null then
    raise exception 'Sessão de distribuição inválida.' using errcode = 'P0001';
  end if;
  if v_start.created_at < now() - interval '2 hours' then
    raise exception 'Sessão de distribuição expirada.' using errcode = 'P0001';
  end if;
  if v_start.closed_at is not null then
    raise exception 'Sessão de distribuição já concluída.' using errcode = 'P0001';
  end if;

  select store_id, status into v_store, v_status from public.ads where id = p_ad_id;
  if v_store is null then
    raise exception 'Anúncio não encontrado.' using errcode = 'P0001';
  end if;
  if v_status <> 'active' then
    raise exception 'Anúncio indisponível para distribuição.' using errcode = 'P0001';
  end if;

  select * into v_settings from public.finance_settings where id = 1;
  v_elapsed := greatest(0, floor(extract(epoch from (now() - v_start.created_at)))::integer);

  if v_event = 'complete' then
    if v_elapsed < coalesce(v_settings.min_watch_seconds, 5) then
      raise exception 'Tempo mínimo de visualização não cumprido.' using errcode = 'P0001';
    end if;
    if v_watched < coalesce(v_settings.min_watch_seconds, 5) then
      raise exception 'Tempo de visualização inválido.' using errcode = 'P0001';
    end if;
    if v_watched > v_elapsed + 10 then
      raise exception 'Tempo de visualização superior ao tempo real da sessão.' using errcode = 'P0001';
    end if;

    select count(*) into v_hour_count
    from public.ad_distributions
    where viewer_ref = p_viewer_ref
      and event = 'complete'
      and created_at > now() - interval '1 hour';
    if v_hour_count >= coalesce(v_settings.max_completes_per_user_hour, 10) then
      raise exception 'Limite de conclusões por hora atingido.' using errcode = 'P0001';
    end if;

    select count(*) into v_day_count
    from public.ad_distributions
    where viewer_ref = p_viewer_ref
      and event = 'complete'
      and created_at > now() - interval '24 hours';
    if v_day_count >= coalesce(v_settings.max_completes_per_user_day, 30) then
      raise exception 'Limite diário de conclusões atingido.' using errcode = 'P0001';
    end if;
  end if;

  insert into public.ad_distributions
    (ad_id, store_id, event, watched_seconds, viewer_ref, session_token)
  values
    (p_ad_id, v_store, v_event, v_watched, p_viewer_ref, p_session_token)
  on conflict do nothing
  returning id into v_distribution_id;

  if v_distribution_id is null then
    return;
  end if;

  if v_event in ('complete', 'abandon', 'complaint') then
    update public.ad_distributions
    set closed_at = now()
    where id = v_start.id;
  end if;

  if v_event = 'complete' then
    select * into v_profile
    from public.profiles
    where viewer_ref = p_viewer_ref
    limit 1;

    -- Sem KYC aprovado o evento fica registado para métricas, mas não gera
    -- recompensa financeira.
    if v_profile.id is not null and v_profile.kyc_status = 'verified' then
      perform public._settle_completed_distribution(v_distribution_id);
    end if;
  end if;
end;
$$;

grant execute on function public.record_ad_event(uuid, text, integer, text, uuid) to anon, authenticated;

-- 9. Recuperação de viewer_ref sem permitir partilha entre contas -----------

create or replace function public.link_viewer_ref(p_ref text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_ref text := btrim(coalesce(p_ref, ''));
begin
  if v_uid is null or length(v_ref) < 8 or length(v_ref) > 120 then
    return;
  end if;

  if exists (
    select 1 from public.profiles
    where viewer_ref = v_ref and id <> v_uid
  ) then
    raise exception 'Este dispositivo já está ligado a outra conta.' using errcode = 'P0001';
  end if;

  update public.profiles
  set viewer_ref = v_ref
  where id = v_uid
    and (viewer_ref is null or viewer_ref = v_ref);
exception when unique_violation then
  raise exception 'Este dispositivo já está ligado a outra conta.' using errcode = 'P0001';
end;
$$;

revoke all on function public.link_viewer_ref(text) from public;
grant execute on function public.link_viewer_ref(text) to authenticated;

create or replace function public.repair_viewer_ref(p_ref text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_ref text := btrim(coalesce(p_ref, ''));
  v_profile public.profiles;
begin
  if v_uid is null then
    raise exception 'Sessão necessária.' using errcode = '42501';
  end if;
  if length(v_ref) < 8 or length(v_ref) > 120 then
    raise exception 'Identificador de dispositivo inválido.' using errcode = 'P0001';
  end if;

  select * into v_profile from public.profiles where id = v_uid for update;
  if v_profile.id is null then
    raise exception 'Perfil não encontrado.' using errcode = 'P0001';
  end if;
  if v_profile.viewer_ref = v_ref then
    return jsonb_build_object('viewer_ref', v_ref, 'changed', false);
  end if;
  if v_profile.viewer_ref_rebound_at is not null
     and v_profile.viewer_ref_rebound_at > now() - interval '30 days' then
    raise exception 'A recuperação de dispositivo só pode ser feita uma vez a cada 30 dias.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.profiles where viewer_ref = v_ref and id <> v_uid) then
    raise exception 'Este dispositivo já está ligado a outra conta.' using errcode = 'P0001';
  end if;

  update public.profiles
  set viewer_ref = v_ref,
      viewer_ref_rebound_at = now()
  where id = v_uid;

  perform public.write_audit(
    'viewer.rebound', 'profiles', v_uid, 'Dispositivo de audiência recuperado',
    jsonb_build_object('viewer_ref', v_profile.viewer_ref),
    jsonb_build_object('viewer_ref', v_ref)
  );

  return jsonb_build_object('viewer_ref', v_ref, 'changed', true);
end;
$$;

revoke all on function public.repair_viewer_ref(text) from public;
grant execute on function public.repair_viewer_ref(text) to authenticated;

-- 10. Reservas visíveis e financiamento no painel ---------------------------

create or replace function public.admin_reserve_overview()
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
      'currency', r.currency,
      'reserve_balance', public._account_balance(r.id),
      'profit_balance', coalesce((
        select public._account_balance(p.id)
        from public.financial_accounts p
        where p.code = 'platform_profit'
          and p.currency = r.currency
          and p.is_active
      ), 0)
    ) order by r.currency)
    from public.financial_accounts r
    where r.code = 'payment_reserve' and r.is_active
  ), '[]'::jsonb);
end;
$$;

revoke all on function public.admin_reserve_overview() from public;
grant execute on function public.admin_reserve_overview() to authenticated;

-- 11. Configuração e prontidão operacional ----------------------------------

create or replace function public.admin_security_settings()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_finance public.finance_settings;
  v_platform public.platform_settings;
begin
  if not public.can_finance(auth.uid()) then
    raise exception 'Sem permissão financeira.' using errcode = '42501';
  end if;
  select * into v_finance from public.finance_settings where id = 1;
  select * into v_platform from public.platform_settings where id = 1;

  return jsonb_build_object(
    'email_confirmation_required', v_platform.require_email_confirmation,
    'terms_version', v_platform.terms_version,
    'privacy_version', v_platform.privacy_version,
    'min_watch_seconds', v_finance.min_watch_seconds,
    'max_completes_per_user_hour', v_finance.max_completes_per_user_hour,
    'max_completes_per_user_day', v_finance.max_completes_per_user_day,
    'auto_reward_enabled', v_finance.auto_reward_enabled,
    'mfa_factors', coalesce((
      select count(*) from auth.mfa_factors f
      where f.user_id = auth.uid() and f.status = 'verified'
    ), 0),
    'aal', coalesce(auth.jwt() ->> 'aal', 'aal1')
  );
end;
$$;

revoke all on function public.admin_security_settings() from public;
grant execute on function public.admin_security_settings() to authenticated;

create or replace function public.admin_update_security_settings(
  p_min_watch_seconds integer,
  p_max_hour integer,
  p_max_day integer
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_before jsonb;
begin
  if not public.can_finance(auth.uid()) then
    raise exception 'Sem permissão financeira.' using errcode = '42501';
  end if;
  if p_min_watch_seconds is null or p_min_watch_seconds < 1 or p_min_watch_seconds > 600 then
    raise exception 'Tempo mínimo inválido (1 a 600 segundos).' using errcode = 'P0001';
  end if;
  if p_max_hour is null or p_max_hour < 1 or p_max_hour > 1000 then
    raise exception 'Limite horário inválido.' using errcode = 'P0001';
  end if;
  if p_max_day is null or p_max_day < 1 or p_max_day > 10000 then
    raise exception 'Limite diário inválido.' using errcode = 'P0001';
  end if;

  select to_jsonb(f) into v_before from public.finance_settings f where id = 1;
  update public.finance_settings
  set min_watch_seconds = p_min_watch_seconds,
      max_completes_per_user_hour = p_max_hour,
      max_completes_per_user_day = p_max_day,
      updated_by = auth.uid(),
      updated_at = now()
  where id = 1;

  perform public.write_audit(
    'security.fraud_settings', 'finance_settings', null, 'Limites anti-fraude atualizados',
    v_before,
    jsonb_build_object(
      'min_watch_seconds', p_min_watch_seconds,
      'max_completes_per_user_hour', p_max_hour,
      'max_completes_per_user_day', p_max_day
    )
  );
end;
$$;

revoke all on function public.admin_update_security_settings(integer, integer, integer) from public;
grant execute on function public.admin_update_security_settings(integer, integer, integer) to authenticated;

create or replace function public.platform_launch_readiness()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_platform public.platform_settings;
  v_company public.company_profile;
  v_banks bigint;
  v_funded bigint;
  v_pending_kyc bigint;
  v_active_admins bigint;
begin
  if not public.can_finance(auth.uid()) then
    raise exception 'Sem permissão financeira.' using errcode = '42501';
  end if;

  select * into v_platform from public.platform_settings where id = 1;
  select * into v_company from public.company_profile where id = 1;
  select count(*) into v_banks from public.platform_bank_accounts where status = 'active';
  select count(*) into v_funded
  from public.financial_accounts a
  where a.code = 'payment_reserve' and a.is_active and public._account_balance(a.id) > 0;
  select count(*) into v_pending_kyc from public.profiles where kyc_status = 'pending';
  select count(distinct ur.user_id) into v_active_admins
  from public.user_roles ur where ur.role = 'admin';

  return jsonb_build_object(
    'active_bank_accounts', v_banks,
    'reserve_funded_currencies', v_funded,
    'pending_kyc', v_pending_kyc,
    'active_admins', v_active_admins,
    'email_confirmation_required', v_platform.require_email_confirmation,
    'company_legal_complete', (
      coalesce(trim(v_company.legal_name), '') <> ''
      and coalesce(trim(v_company.tax_id), '') <> ''
      and coalesce(trim(v_company.email), '') <> ''
      and coalesce(trim(v_company.phone), '') <> ''
      and coalesce(trim(v_company.address), '') <> ''
    ),
    'terms_version', v_platform.terms_version,
    'ready_for_store_adhesion', v_banks > 0 and v_platform.require_email_confirmation,
    'ready_for_withdrawals', v_funded > 0 and v_platform.require_email_confirmation
  );
end;
$$;

revoke all on function public.platform_launch_readiness() from public;
grant execute on function public.platform_launch_readiness() to authenticated;

notify pgrst, 'reload schema';
