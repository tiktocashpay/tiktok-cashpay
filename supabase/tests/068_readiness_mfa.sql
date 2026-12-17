-- 068: prontidão conta administradores sem MFA verificado.

\set ON_ERROR_STOP on

select set_config('request.jwt.claim.sub', '99999999-9999-9999-9999-999999999999', false);
select set_config('request.jwt.claims', '{"sub":"99999999-9999-9999-9999-999999999999","role":"authenticated","aal":"aal2"}', false);
set role authenticated;

do $$
declare
  v_ready jsonb;
begin
  v_ready := public.platform_launch_readiness();
  assert (v_ready ->> 'admins_without_mfa')::int >= 1, 'admin sem fator MFA conta como pendente';
  assert not (v_ready ->> 'ready_for_admin_operations')::boolean, 'operações administrativas bloqueadas sem MFA';
end
$$;

reset role;

insert into auth.mfa_factors (id, user_id, status, factor_type)
values
  ('abababab-abab-abab-abab-abababababab', '99999999-9999-9999-9999-999999999999', 'verified', 'totp'),
  ('acacacac-acac-acac-acac-acacacacacac', '77777777-7777-7777-7777-777777777777', 'verified', 'totp')
on conflict (id) do nothing;

set role authenticated;

do $$
declare
  v_ready jsonb;
begin
  v_ready := public.platform_launch_readiness();
  assert not exists (
    select 1
    from public.user_roles ur
    where ur.role = 'admin'
      and ur.user_id in ('99999999-9999-9999-9999-999999999999', '77777777-7777-7777-7777-777777777777')
      and not exists (
        select 1 from auth.mfa_factors f
        where f.user_id = ur.user_id and f.status = 'verified'
      )
  ), 'fator verificado remove os administradores de teste da pendência';
  assert (v_ready ->> 'ready_for_admin_operations')::boolean = ((v_ready ->> 'admins_without_mfa')::int = 0),
    'prontidão administrativa reflete admins sem MFA';
end
$$;

reset role;

delete from auth.mfa_factors where id in ('abababab-abab-abab-abab-abababababab', 'acacacac-acac-acac-acac-acacacacacac');

select 'TikTok CashPay 068 READINESS MFA: OK' as resultado;
