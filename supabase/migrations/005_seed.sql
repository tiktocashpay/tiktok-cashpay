-- PUBLYX — 005 — Dados iniciais e Storage
-- Contas bancárias de exemplo e bucket privado para comprovativos.

insert into public.platform_bank_accounts
  (country, bank_name, account_holder, currency, account_number, instructions, is_preferred, status)
select 'Angola', 'BAI', 'PUBLYX — Serviços Digitais', 'AOA', '0040 0000 1234 5678 9012 3',
       'Transferência interbancária. Indique a referência PUBLYX-<nome da loja> no descritivo.', true, 'active'
where not exists (
  select 1 from public.platform_bank_accounts
  where country = 'Angola' and currency = 'AOA' and bank_name = 'BAI'
);

insert into public.platform_bank_accounts
  (country, bank_name, account_holder, currency, account_number, instructions, is_preferred, status)
select 'Angola', 'BFA', 'PUBLYX — Serviços Digitais', 'USD', '0006 0000 9876 5432 1011 2',
       'Transferência em USD. Envie o comprovativo com referência e data.', true, 'active'
where not exists (
  select 1 from public.platform_bank_accounts
  where country = 'Angola' and currency = 'USD' and bank_name = 'BFA'
);

insert into public.platform_bank_accounts
  (country, bank_name, account_holder, currency, account_number, instructions, is_preferred, status)
select 'Portugal', 'Millennium BCP', 'PUBLYX Lda', 'EUR', 'PT50 0033 0000 1234 5678 9012 3',
       'Transferência SEPA. Indique o nome da loja na descrição.', true, 'active'
where not exists (
  select 1 from public.platform_bank_accounts
  where country = 'Portugal' and currency = 'EUR'
);

-- Storage privado para comprovativos de adesão --------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'join-proofs', 'join-proofs', false, 5242880,
  array['application/pdf', 'image/jpeg', 'image/png']
)
on conflict (id) do nothing;

drop policy if exists "join_proofs_insert_member" on storage.objects;
create policy "join_proofs_insert_member" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'join-proofs'
    and public.is_store_member(((storage.foldername(name))[1])::uuid, auth.uid())
  );

drop policy if exists "join_proofs_select_member" on storage.objects;
create policy "join_proofs_select_member" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'join-proofs'
    and (
      public.is_store_member(((storage.foldername(name))[1])::uuid, auth.uid())
      or public.is_staff(auth.uid())
    )
  );

-- Primeiro administrador ------------------------------------------------------
-- Execute depois de criar a conta em Auth:
--
--   insert into public.user_roles (user_id, role)
--   select id, 'admin' from public.profiles where email = 'admin@exemplo.com'
--   on conflict (user_id, role) do nothing;
--
-- Para separar funções, use 'finance' ou 'moderator' em vez de 'admin'.
