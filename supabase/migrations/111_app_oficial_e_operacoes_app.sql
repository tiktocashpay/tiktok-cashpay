-- 111: app oficial para download e operações financeiras apenas na app instalada.
-- O site fica informativo. Saques e pagamentos de utilizadores exigem o cabeçalho
-- x-app-runtime=installed, enviado pelo cliente quando corre como app/PWA/nativo.

alter table public.platform_settings
  add column if not exists official_app_url text,
  add column if not exists official_app_version text not null default '1.1.0',
  add column if not exists official_app_enabled boolean not null default false,
  add column if not exists official_app_updated_at timestamptz not null default now();

alter table public.platform_settings
  drop constraint if exists platform_settings_official_app_url_check;
alter table public.platform_settings
  add constraint platform_settings_official_app_url_check check (
    official_app_url is null
    or official_app_url = ''
    or official_app_url ~ '^(https?://|/)'
  );

-- Bucket público para o APK oficial. A escrita fica reservada a administradores.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'official-app', 'official-app', true, 104857600,
  array['application/vnd.android.package-archive', 'application/octet-stream']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists official_app_storage_read on storage.objects;
create policy official_app_storage_read on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'official-app');

drop policy if exists official_app_storage_insert on storage.objects;
create policy official_app_storage_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'official-app' and public.has_role(auth.uid(), 'admin'));

drop policy if exists official_app_storage_update on storage.objects;
create policy official_app_storage_update on storage.objects
  for update to authenticated
  using (bucket_id = 'official-app' and public.has_role(auth.uid(), 'admin'))
  with check (bucket_id = 'official-app' and public.has_role(auth.uid(), 'admin'));

drop policy if exists official_app_storage_delete on storage.objects;
create policy official_app_storage_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'official-app' and public.has_role(auth.uid(), 'admin'));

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
    'declaration_period_days', fs.declaration_period_days,
    'official_app_url', case when ps.official_app_enabled then nullif(ps.official_app_url, '') else null end,
    'official_app_version', ps.official_app_version,
    'official_app_enabled', ps.official_app_enabled,
    'official_app_updated_at', ps.official_app_updated_at
  )
  from public.finance_settings fs
  cross join public.platform_settings ps
  where fs.id = 1 and ps.id = 1;
$$;

revoke all on function public.public_platform_terms() from public;
grant execute on function public.public_platform_terms() to anon, authenticated;

create or replace function public.admin_official_app_settings()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_row public.platform_settings;
begin
  if not public.is_admin(auth.uid()) then
    raise exception 'Apenas administradores podem ver esta configuração.' using errcode = '42501';
  end if;
  select * into v_row from public.platform_settings where id = 1;
  return jsonb_build_object(
    'url', v_row.official_app_url,
    'version', v_row.official_app_version,
    'enabled', v_row.official_app_enabled,
    'updated_at', v_row.official_app_updated_at
  );
end;
$$;

revoke all on function public.admin_official_app_settings() from public, anon;
grant execute on function public.admin_official_app_settings() to authenticated;

create or replace function public.admin_save_official_app_settings(
  p_url text,
  p_version text,
  p_enabled boolean
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_url text := btrim(coalesce(p_url, ''));
  v_version text := btrim(coalesce(p_version, ''));
  v_before jsonb;
begin
  if not public.is_admin(auth.uid()) then
    raise exception 'Apenas administradores podem alterar o app oficial.' using errcode = '42501';
  end if;
  if length(v_url) > 2048 then
    raise exception 'O URL do app é demasiado longo.' using errcode = 'P0001';
  end if;
  if v_url <> '' and v_url !~ '^(https?://|/)' then
    raise exception 'O URL do app tem de começar por https:// ou /.' using errcode = 'P0001';
  end if;
  if v_version = '' then
    v_version := '1.1.0';
  end if;
  if length(v_version) > 40 then
    raise exception 'A versão do app é demasiado longa.' using errcode = 'P0001';
  end if;
  if coalesce(p_enabled, false) and v_url = '' then
    raise exception 'Indique o URL do APK antes de ativar o download.' using errcode = 'P0001';
  end if;

  select jsonb_build_object(
    'url', official_app_url,
    'version', official_app_version,
    'enabled', official_app_enabled
  ) into v_before
  from public.platform_settings where id = 1;

  update public.platform_settings
  set official_app_url = nullif(v_url, ''),
      official_app_version = v_version,
      official_app_enabled = coalesce(p_enabled, false),
      official_app_updated_at = now(),
      updated_by = auth.uid(),
      updated_at = now()
  where id = 1;

  perform public.write_audit(
    'platform.official_app',
    'platform_settings',
    null,
    'App oficial atualizado',
    v_before,
    jsonb_build_object('url', nullif(v_url, ''), 'version', v_version, 'enabled', coalesce(p_enabled, false))
  );

  return jsonb_build_object(
    'url', nullif(v_url, ''),
    'version', v_version,
    'enabled', coalesce(p_enabled, false),
    'updated_at', now()
  );
end;
$$;

revoke all on function public.admin_save_official_app_settings(text, text, boolean) from public, anon;
grant execute on function public.admin_save_official_app_settings(text, text, boolean) to authenticated;

-- Operações financeiras só a partir da app instalada. O cabeçalho é enviado
-- pelo cliente Supabase quando isAppRuntime é verdadeiro; o staff fica isento
-- para poder operar o painel administrativo no browser.
create or replace function public.assert_installed_app_operation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_headers jsonb := '{}'::jsonb;
  v_runtime text;
begin
  if auth.uid() is null or public.is_staff(auth.uid()) then
    return new;
  end if;
  begin
    v_headers := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb;
  exception when others then
    v_headers := '{}'::jsonb;
  end;
  v_runtime := lower(coalesce(v_headers ->> 'x-app-runtime', 'web'));
  if v_runtime <> 'installed' then
    raise exception 'Saques e pagamentos estão disponíveis apenas na aplicação instalada.' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function public.assert_installed_app_operation() from public, anon, authenticated;

drop trigger if exists require_installed_app on public.user_withdrawals;
create trigger require_installed_app
  before insert on public.user_withdrawals
  for each row execute function public.assert_installed_app_operation();

drop trigger if exists require_installed_app on public.package_purchases;
create trigger require_installed_app
  before insert on public.package_purchases
  for each row execute function public.assert_installed_app_operation();

drop trigger if exists require_installed_app on public.store_join_payments;
create trigger require_installed_app
  before insert on public.store_join_payments
  for each row execute function public.assert_installed_app_operation();

drop trigger if exists require_installed_app on public.participation_purchases;
create trigger require_installed_app
  before insert on public.participation_purchases
  for each row execute function public.assert_installed_app_operation();

drop trigger if exists require_installed_app on public.declaration_payments;
create trigger require_installed_app
  before insert on public.declaration_payments
  for each row execute function public.assert_installed_app_operation();

drop trigger if exists require_installed_app on public.store_financial_obligations;
create trigger require_installed_app
  before update of status, payment_proof_path on public.store_financial_obligations
  for each row execute function public.assert_installed_app_operation();
