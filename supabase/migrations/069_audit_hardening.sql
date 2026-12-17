-- 069: correções da auditoria de segurança/qualidade.
-- 1) v_public_stores deixa de ser SECURITY DEFINER e de expor o nome do proprietário.
-- 2) Revoga execução anónima de funções de trigger.
-- 3) Fixa search_path em funções que ainda estavam mutáveis.
-- 4) Remove índice duplicado.

create or replace view public.v_public_stores as
select
  s.id,
  s.owner_id,
  null::text as owner_name,
  s.name,
  s.slug,
  s.description,
  s.country,
  s.status,
  s.ad_limit,
  s.created_at,
  (
    select count(*)
    from public.ads a
    where a.store_id = s.id and a.status = 'active'
  ) as active_ads
from public.stores s
where s.status = 'active';

alter view public.v_public_stores set (security_invoker = true);
grant select on public.v_public_stores to anon, authenticated;

revoke all on function public.affiliate_commission_on_package_purchase() from public, anon;
revoke all on function public.affiliate_commission_on_withdrawal() from public, anon;
revoke all on function public.enforce_ad_verification() from public, anon;
revoke all on function public.enforce_platform_bank_limit() from public, anon;
revoke all on function public.enforce_store_verification() from public, anon;
revoke all on function public.enforce_withdrawal_kyc() from public, anon;
revoke all on function public.prevent_house_delete() from public, anon;
revoke all on function public.prevent_house_subscription() from public, anon;
revoke all on function public.prevent_house_unmark() from public, anon;
revoke all on function public.seed_currency_financial_accounts() from public, anon;
revoke all on function public.set_obligation_beneficiary() from public, anon;
revoke all on function public.set_withdrawal_suspicion() from public, anon;

alter function public.set_updated_at() set search_path = public, pg_temp;
alter function public.currency_for_country(text) set search_path = public, pg_temp;
alter function public.is_supported_video_url(text) set search_path = public, pg_temp;
alter function public.validate_supported_video_url() set search_path = public, pg_temp;

drop index if exists public.distributions_viewer_idx;

notify pgrst, 'reload schema';
