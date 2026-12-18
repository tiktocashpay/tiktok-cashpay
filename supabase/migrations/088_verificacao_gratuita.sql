-- 088: a verificação de identidade passa a ser gratuita.
-- Mantém a coluna por compatibilidade, mas o valor efetivo é zero.

alter table public.finance_settings
  alter column kyc_verification_fee_usd set default 0;

update public.finance_settings
set kyc_verification_fee_usd = 0
where id = 1;
