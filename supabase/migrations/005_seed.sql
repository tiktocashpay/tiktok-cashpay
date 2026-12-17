-- TikTok CashPay — 005 — Storage e dados iniciais
-- As contas bancárias de adesão são criadas pelo administrador em /admin/bancos
-- com dados reais. Não inserir IBAN/números de exemplo: seriam apresentados
-- aos lojistas como destino de transferência.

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
