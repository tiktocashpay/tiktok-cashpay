-- 141: funções de trigger não são executáveis por clientes.
revoke all on function public.normalize_profile_bank_details() from public, anon, authenticated;

notify pgrst, 'reload schema';
