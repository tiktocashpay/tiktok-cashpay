-- TikTok CashPay — 020 — Limites internos fora das vistas e respostas da loja

create or replace view public.v_my_stores
with (security_invoker = true) as
select
  s.id, s.owner_id, p.full_name as owner_name, s.name, s.slug, s.description, s.country,
  s.status, s.ad_limit, s.created_at,
  (select count(*) from public.ads a where a.store_id = s.id and a.status = 'active') as active_ads,
  s.plan_code, s.subscription_started_at, s.subscription_expires_at
from public.stores s
join public.profiles p on p.id = s.owner_id;

create or replace function public._store_json(p_store_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select to_jsonb(v) - 'is_house' - 'daily_start_cap'
  from public.v_admin_stores v
  where v.id = p_store_id;
$$;

create or replace function public.join_payment_bank_account(p_store_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_bank public.platform_bank_accounts;
begin
  if not public.is_store_member(p_store_id, auth.uid()) then
    raise exception 'Sem permissão para esta loja.' using errcode = '42501';
  end if;

  select b.* into v_bank
  from public.store_join_payments j
  join public.platform_bank_accounts b on b.id = j.bank_account_id
  where j.store_id = p_store_id and b.status = 'active'
  limit 1;

  if v_bank.id is null then
    return null;
  end if;

  return jsonb_build_object(
    'id', v_bank.id,
    'country', v_bank.country,
    'bank_name', v_bank.bank_name,
    'account_holder', v_bank.account_holder,
    'currency', v_bank.currency,
    'account_number', v_bank.account_number,
    'instructions', v_bank.instructions,
    'is_preferred', v_bank.is_preferred,
    'status', v_bank.status
  );
end;
$$;

grant execute on function public.join_payment_bank_account(uuid) to authenticated;
