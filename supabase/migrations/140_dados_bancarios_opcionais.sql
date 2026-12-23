-- 140: dados bancários do perfil são opcionais.
-- Normaliza valores vazios para null e mantém a validação de formato no cliente.

update public.profiles
set iban = null
where iban is not null and btrim(iban) = '';

update public.profiles
set bank_name = null
where bank_name is not null and btrim(bank_name) = '';

update public.profiles
set iban_holder = null
where iban_holder is not null and btrim(iban_holder) = '';

create or replace function public.normalize_profile_bank_details()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.iban := nullif(upper(regexp_replace(coalesce(new.iban, ''), '[^A-Za-z0-9]', '', 'g')), '');
  new.bank_name := nullif(btrim(coalesce(new.bank_name, '')), '');
  new.iban_holder := nullif(btrim(coalesce(new.iban_holder, '')), '');
  return new;
end;
$$;

drop trigger if exists trg_normalize_profile_bank_details on public.profiles;
create trigger trg_normalize_profile_bank_details
before insert or update of iban, bank_name, iban_holder on public.profiles
for each row execute function public.normalize_profile_bank_details();

notify pgrst, 'reload schema';
