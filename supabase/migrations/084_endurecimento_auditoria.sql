-- 084: a auditoria só é lida pelo RPC admin_audit_logs, que aplica o filtro
-- financeiro. A leitura direta da tabela permitia a qualquer staff contornar
-- esse filtro e ver dados de pagamentos/IBAN.

revoke select on table public.audit_logs from authenticated;
drop policy if exists audit_select_staff on public.audit_logs;

notify pgrst, 'reload schema';
