-- O envio de email do Supabase (SMTP interno) tem limites baixos e o domínio ainda não tem
-- servidor de correio próprio. Enquanto isso, as contas são confirmadas no momento do registo
-- e a entrada é feita com email + palavra-passe. Remover este trigger quando o SMTP estiver ativo.
create or replace function public.auto_confirm_email()
returns trigger
language plpgsql
security definer
set search_path = auth, public
as $$
begin
  if new.email_confirmed_at is null then
    new.email_confirmed_at := now();
    new.confirmation_sent_at := null;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_auto_confirm_email on auth.users;
create trigger trg_auto_confirm_email
before insert on auth.users
for each row execute function public.auto_confirm_email();
