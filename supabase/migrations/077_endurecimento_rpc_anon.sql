-- TikTok CashPay — 077 — Reduzir a superfície RPC exposta a anon.
--
-- As funções abaixo são internas ou exigem sessão. O grant implícito a PUBLIC
-- mantinha-as chamáveis por visitantes, mesmo quando a lógica interna as
-- rejeitava. Revogar PUBLIC + anon e manter authenticated reduz ruído e abuso.

revoke execute on function public.admin_review_community(uuid, text, integer, text) from public, anon;
grant execute on function public.admin_review_community(uuid, text, integer, text) to authenticated;

revoke execute on function public.admin_save_store_coupon(uuid, text, text, integer, timestamptz, timestamptz, boolean) from public, anon;
grant execute on function public.admin_save_store_coupon(uuid, text, text, integer, timestamptz, timestamptz, boolean) to authenticated;

revoke execute on function public.admin_store_communities() from public, anon;
grant execute on function public.admin_store_communities() to authenticated;

revoke execute on function public.admin_store_coupon_redemptions(uuid) from public, anon;
grant execute on function public.admin_store_coupon_redemptions(uuid) to authenticated;

revoke execute on function public.admin_store_coupons() from public, anon;
grant execute on function public.admin_store_coupons() to authenticated;

revoke execute on function public.create_store_request_v3(text, text, text, text, text, text, text, integer, boolean, text) from public, anon;
grant execute on function public.create_store_request_v3(text, text, text, text, text, text, text, integer, boolean, text) to authenticated;

revoke execute on function public.my_store_community(uuid) from public, anon;
grant execute on function public.my_store_community(uuid) to authenticated;

revoke execute on function public.validate_store_coupon(text) from public, anon;
grant execute on function public.validate_store_coupon(text) to authenticated;

revoke execute on function public.has_mfa() from public, anon;
grant execute on function public.has_mfa() to authenticated;

revoke execute on function public.trg_apply_declaration_benefit() from public, anon, authenticated;
revoke execute on function public.trg_store_activate_benefits() from public, anon, authenticated;

-- Funções de trigger e helpers não precisam de search_path mutável.
alter function public._validate_community_url(text, text) set search_path = public;

-- RPCs públicas intencionais permanecem em anon:
-- next_ad, record_ad_event, create_external_ad_request,
-- submit_external_ad_payment, external_request_token_valid e public_*.
