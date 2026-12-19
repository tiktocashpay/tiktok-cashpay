-- A rota pública de contas de adesão expõe números de conta.
-- O frontend usa apenas public_join_bank_availability; a lista fica restrita a sessões autenticadas.
revoke execute on function public.public_join_bank_accounts(text, text) from anon;

notify pgrst, 'reload schema';
