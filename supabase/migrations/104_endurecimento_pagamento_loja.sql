-- 104: o pagamento a utilizadores só pode ser marcado por um membro autenticado da loja.
revoke all on function public.store_mark_user_payment_paid(uuid, text) from public, anon;
grant execute on function public.store_mark_user_payment_paid(uuid, text) to authenticated;

revoke all on function public.store_mark_user_payment_paid(uuid, text, text) from public, anon;
grant execute on function public.store_mark_user_payment_paid(uuid, text, text) to authenticated;

notify pgrst, 'reload schema';
