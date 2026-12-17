-- 075: registo sem confirmação de email; a prontidão deixa de exigir essa confirmação.

alter table public.platform_settings
  alter column require_email_confirmation set default false;

update public.platform_settings
set require_email_confirmation = false,
    updated_at = now()
where id = 1;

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
  v_admins_without_mfa bigint;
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
  select count(distinct ur.user_id) into v_admins_without_mfa
  from public.user_roles ur
  where ur.role = 'admin'
    and not exists (
      select 1 from auth.mfa_factors f
      where f.user_id = ur.user_id and f.status = 'verified'
    );

  return jsonb_build_object(
    'active_bank_accounts', v_banks,
    'reserve_funded_currencies', v_funded,
    'pending_kyc', v_pending_kyc,
    'active_admins', v_active_admins,
    'admins_without_mfa', v_admins_without_mfa,
    'email_confirmation_required', v_platform.require_email_confirmation,
    'company_legal_complete', (
      coalesce(trim(v_company.legal_name), '') <> ''
      and coalesce(trim(v_company.tax_id), '') <> ''
      and coalesce(trim(v_company.email), '') <> ''
      and coalesce(trim(v_company.phone), '') <> ''
      and coalesce(trim(v_company.address), '') <> ''
    ),
    'terms_version', v_platform.terms_version,
    'ready_for_store_adhesion', v_banks > 0,
    'ready_for_withdrawals', v_funded > 0,
    'ready_for_admin_operations', v_admins_without_mfa = 0
  );
end;
$$;

revoke all on function public.platform_launch_readiness() from public;
grant execute on function public.platform_launch_readiness() to authenticated;

notify pgrst, 'reload schema';
