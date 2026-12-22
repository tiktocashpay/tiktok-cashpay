-- 137: individualiza os dados societários usados no KYB e nos termos.

alter table public.company_profile
  add column if not exists company_type text not null default '',
  add column if not exists registered_office text not null default '',
  add column if not exists sic_code text not null default '',
  add column if not exists director_name text not null default '';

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
    company_type = coalesce(p_payload ->> 'company_type', ''),
    registered_office = coalesce(p_payload ->> 'registered_office', ''),
    sic_code = coalesce(p_payload ->> 'sic_code', ''),
    director_name = coalesce(p_payload ->> 'director_name', ''),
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

notify pgrst, 'reload schema';
