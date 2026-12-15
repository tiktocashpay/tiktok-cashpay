-- Os dados bancários de adesão só são necessários a utilizadores autenticados.
revoke execute on function public.public_join_bank_accounts(text, text) from anon;
