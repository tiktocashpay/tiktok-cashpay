-- 110: funções de trigger não são APIs públicas.
-- Só o PostgreSQL as invoca no contexto do trigger; chamadas diretas não têm uso legítimo.
revoke all on function public._validate_package_offer_margin() from public, anon, authenticated;
revoke all on function public._validate_package_purchase_margin() from public, anon, authenticated;

notify pgrst, 'reload schema';
