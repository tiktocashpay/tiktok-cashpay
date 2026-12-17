-- 056: rebrand público para TikTok CashPay.
-- Mantém identificadores internos e o histórico de migrações; atualiza apenas
-- dados e funções que apresentam o nome/URL da plataforma ao utilizador.

update public.company_profile
set display_name = 'TikTok CashPay',
    website = 'https://tiktok-cashpay.vercel.app',
    updated_at = now()
where id = 1;

update public.subscription_plans
set features = replace(features::text, 'TikTok CashPay', 'TikTok CashPay')::jsonb
where features::text like '%TikTok CashPay%';

create or replace function public.my_affiliate()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.affiliate_profiles;
  v_count integer;
  v_commissions numeric := 0;
  v_commission_usd numeric := 0;
begin
  if v_uid is null then
    raise exception 'Sessão necessária.' using errcode = '42501';
  end if;
  v_profile := public._ensure_affiliate_profile(v_uid);

  select count(*) into v_count
  from public.affiliate_referrals where affiliate_id = v_uid and status = 'active';

  select coalesce(sum(amount), 0), coalesce(sum(amount_usd), 0)
  into v_commissions, v_commission_usd
  from public.affiliate_commissions
  where affiliate_id = v_uid and status = 'approved';

  return jsonb_build_object(
    'code', v_profile.code,
    'invite_url', 'https://tiktok-cashpay.vercel.app/registar?ref=' || v_profile.code,
    'max_referrals', v_profile.max_referrals,
    'referral_count', v_count,
    'remaining', greatest(0, v_profile.max_referrals - v_count),
    'commission_pct', 5,
    'commission_total', v_commissions,
    'commission_total_usd', v_commission_usd,
    'referrals', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', r.id,
        'name', p.full_name,
        'email', p.email,
        'created_at', r.created_at,
        'status', r.status
      ) order by r.created_at desc)
      from public.affiliate_referrals r
      join public.profiles p on p.id = r.referred_id
      where r.affiliate_id = v_uid
    ), '[]'::jsonb),
    'commissions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', c.id,
        'amount', c.amount,
        'currency', c.currency,
        'amount_usd', c.amount_usd,
        'created_at', c.created_at
      ) order by c.created_at desc)
      from public.affiliate_commissions c
      where c.affiliate_id = v_uid
    ), '[]'::jsonb)
  );
end;
$$;

grant execute on function public.my_affiliate() to authenticated;
