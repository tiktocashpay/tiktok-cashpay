-- 107: endurecimento para o lançamento público.
-- Algumas RPCs de backoffice e de loja tinham EXECUTE implícito para PUBLIC;
-- o corpo já valida auth.uid(), mas a superfície anónima deve ser mínima.
-- A tabela interna de contadores também passa a ter RLS sem políticas públicas.

revoke all on function public.admin_store_vault_settings() from public, anon;
revoke all on function public.admin_update_store_vault_settings(
  numeric, numeric, numeric, numeric, numeric
) from public, anon;
revoke all on function public.store_set_tiktok_channel(uuid, text) from public, anon;
revoke all on function public.store_save_participation_offer(
  uuid, uuid, numeric, text, numeric, boolean
) from public, anon;
revoke all on function public.store_review_participation_payment(uuid, text, text) from public, anon;
revoke all on function public.store_credit_participation_return(uuid, numeric, text, text) from public, anon;
revoke all on function public.store_vault_summary(uuid) from public, anon;
revoke all on function public.store_vault_entries(uuid, integer) from public, anon;
revoke all on function public.purchase_participation_from_store(
  uuid, text, date, text, boolean
) from public, anon;

-- A conta de recebimento só é necessária dentro da área autenticada de compra.
revoke all on function public.public_store_payment_account(uuid) from public, anon;
grant execute on function public.public_store_payment_account(uuid) to authenticated;

alter table public.distribution_daily_counters enable row level security;
revoke all on table public.distribution_daily_counters from anon, authenticated;

notify pgrst, 'reload schema';
