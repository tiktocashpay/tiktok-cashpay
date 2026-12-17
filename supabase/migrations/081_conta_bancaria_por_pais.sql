-- O IBAN nem sempre existe (EUA, Canadá, Japão, etc.) e os comprimentos
-- variam por país. A validação do formato vive no cliente; aqui apenas
-- garantimos um identificador alfanumérico entre 8 e 34 caracteres.
alter table public.profiles
  drop constraint if exists profiles_iban_check;

alter table public.profiles
  add constraint profiles_iban_check
  check (
    iban is null
    or length(regexp_replace(iban, '[^A-Za-z0-9]', '', 'g')) between 8 and 34
  );
