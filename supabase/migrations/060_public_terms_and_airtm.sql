-- TikTok CashPay — 060 — Termos públicos de remuneração e parceiro AIRTM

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
    'withdrawal_sla_hours', fs.withdrawal_sla_hours
  )
  from public.finance_settings fs
  where fs.id = 1;
$$;

revoke all on function public.public_platform_terms() from public;
grant execute on function public.public_platform_terms() to anon, authenticated;

insert into public.company_partners
  (name, partnership_type, description, website, sort_order, is_active)
select
  'AIRTM',
  'Pagamentos internacionais',
  'Rede de carteiras locais e contactos autorizados que permite liquidações em qualquer lugar do mundo. A AIRTM executa a transferência; a TikTok CashPay não custodia os fundos.',
  'https://www.airtm.com',
  10,
  true
where not exists (
  select 1 from public.company_partners where lower(trim(name)) = 'airtm'
);

update public.company_profile
set description = 'Marketplace de publicidade com lojas independentes, participantes remunerados por audiência validada e regras públicas de pagamento, câmbio e divisão de receita.'
where id = 1
  and trim(description) = '';

notify pgrst, 'reload schema';
