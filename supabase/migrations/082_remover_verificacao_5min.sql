-- Remove a verificação artificial de 5 minutos.
-- A conta fica utilizável imediatamente após o registo; o KYC continua
-- obrigatório antes do primeiro levantamento.

drop trigger if exists enforce_store_verification on public.stores;
drop trigger if exists enforce_ad_verification on public.ads;

drop function if exists public.enforce_store_verification();
drop function if exists public.enforce_ad_verification();
drop function if exists public.account_verification_state();

update public.profiles
  set advertiser_verification_until = null
  where advertiser_verification_until is not null;

alter table public.profiles
  drop column if exists advertiser_verification_until;
