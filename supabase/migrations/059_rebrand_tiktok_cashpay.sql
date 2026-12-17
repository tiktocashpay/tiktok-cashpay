-- TikTok CashPay — 059 — Consolidação da marca e remoção de PUBLYX

update public.company_profile
set display_name = 'TikTok CashPay',
    website = replace(website, 'publyx.vercel.app', 'tiktok-cashpay.vercel.app'),
    updated_at = now()
where id = 1;

update public.profiles
set full_name = 'TikTok CashPay Admin'
where lower(trim(full_name)) = 'publyx admin';

update public.subscription_plans
set features = replace(features::text, 'PUBLYX', 'TikTok CashPay')::jsonb
where features::text ilike '%PUBLYX%';

create or replace function public.admin_save_company_profile(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.company_profile;
begin
  if not public.can_finance(auth.uid()) then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  update public.company_profile set
    display_name = coalesce(nullif(trim(p_payload ->> 'display_name'), ''), 'TikTok CashPay'),
    legal_name = coalesce(p_payload ->> 'legal_name', ''),
    tax_id = coalesce(p_payload ->> 'tax_id', ''),
    email = coalesce(p_payload ->> 'email', ''),
    phone = coalesce(p_payload ->> 'phone', ''),
    address = coalesce(p_payload ->> 'address', ''),
    website = coalesce(p_payload ->> 'website', ''),
    description = coalesce(p_payload ->> 'description', ''),
    logo_url = coalesce(p_payload ->> 'logo_url', ''),
    updated_by = auth.uid(),
    updated_at = now()
  where id = 1
  returning * into v_row;

  perform public.write_audit('company.profile_updated', 'company_profile', null, null, null, to_jsonb(v_row));
  return to_jsonb(v_row);
end;
$$;

grant execute on function public.admin_save_company_profile(jsonb) to authenticated;
