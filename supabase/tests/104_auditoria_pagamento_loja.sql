-- 104: auditoria dos privilégios do pagamento a utilizadores.
\set ON_ERROR_STOP on

begin;

do $$
begin
  assert not has_function_privilege(
    'anon', 'public.store_mark_user_payment_paid(uuid, text, text)', 'EXECUTE'
  ), 'anon marca pagamentos a utilizadores';
  assert not has_function_privilege(
    'anon', 'public.store_mark_user_payment_paid(uuid, text)', 'EXECUTE'
  ), 'anon executa a versão antiga do pagamento';
  assert has_function_privilege(
    'authenticated', 'public.store_mark_user_payment_paid(uuid, text, text)', 'EXECUTE'
  ), 'authenticated perdeu o pagamento a utilizadores';
end;
$$;

rollback;
