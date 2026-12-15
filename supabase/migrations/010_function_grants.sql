-- Endurecimento de permissões das funções do schema public.
-- O PostgreSQL concede EXECUTE a PUBLIC por omissão; sem este ajuste,
-- create_staff (security definer) podia ser chamada por qualquer visitante.

revoke execute on all functions in schema public from public, anon, authenticated;

do $$
declare
  fn text;
  client_fns text[] := array[
    'admin_audit_logs', 'admin_distributions', 'admin_grant_role', 'admin_join_payments',
    'admin_moderation_queue', 'admin_overview', 'admin_reports', 'admin_review_ad',
    'admin_review_join', 'admin_review_payout_account', 'admin_revoke_role',
    'admin_save_bank_account', 'admin_save_distribution_rules', 'admin_set_ad_limit',
    'admin_set_bank_status', 'admin_set_store_status', 'admin_staff',
    'create_store_request', 'link_viewer_ref', 'my_activity',
    'store_ad_reviews', 'store_ads', 'store_create_ad', 'store_create_sale',
    'store_dashboard', 'store_metrics', 'store_set_ad_status', 'store_set_sale_status',
    'store_submit_ad', 'store_submit_payout_account', 'store_update', 'store_update_ad',
    'submit_join_proof',
    'is_admin', 'is_staff', 'has_role', 'is_store_member', 'can_finance', 'can_moderate'
  ];
begin
  foreach fn in array client_fns loop
    execute format('grant execute on function public.%I to authenticated', fn);
  end loop;

  -- Audiência pública (sem sessão).
  foreach fn in array array['next_ad', 'record_ad_event'] loop
    execute format('grant execute on function public.%I to anon, authenticated', fn);
  end loop;
end $$;
