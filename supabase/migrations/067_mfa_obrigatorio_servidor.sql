-- 067: exige AAL2 (MFA validado) nas funções de equipa.
-- O gate visual não chega: sem esta verificação, um JWT de equipa em aal1
-- continuaria a poder chamar RPCs administrativas diretamente.

create or replace function public.has_mfa()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  -- JWTs emitidos pelo Supabase incluem sempre "aal". Chamadas internas
  -- (service_role/SQL) não têm o claim e não devem ser bloqueadas por MFA.
  select coalesce(auth.jwt() ->> 'aal', 'aal2') = 'aal2';
$$;

revoke all on function public.has_mfa() from public;
grant execute on function public.has_mfa() to anon, authenticated;

create or replace function public.has_role(p_user uuid, p_role public.app_role)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.has_mfa()
    and exists (select 1 from public.user_roles where user_id = p_user and role = p_role);
$$;

create or replace function public.is_staff(p_user uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.has_mfa()
    and exists (select 1 from public.user_roles where user_id = p_user);
$$;

create or replace function public.is_admin(p_user uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.has_mfa()
    and exists (select 1 from public.user_roles where user_id = p_user and role = 'admin');
$$;

create or replace function public.can_finance(p_user uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.has_mfa()
    and exists (select 1 from public.user_roles where user_id = p_user and role in ('admin', 'finance'));
$$;

create or replace function public.can_moderate(p_user uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.has_mfa()
    and exists (select 1 from public.user_roles where user_id = p_user and role in ('admin', 'moderator'));
$$;

create or replace function public.can_view_moderation(p_user uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.has_mfa()
    and exists (
      select 1 from public.user_roles
      where user_id = p_user and role in ('admin', 'moderator', 'support')
    );
$$;

revoke all on function public.has_role(uuid, public.app_role) from public, anon;
revoke all on function public.is_staff(uuid) from public, anon;
revoke all on function public.is_admin(uuid) from public, anon;
revoke all on function public.can_finance(uuid) from public, anon;
revoke all on function public.can_moderate(uuid) from public, anon;
revoke all on function public.can_view_moderation(uuid) from public, anon;

grant execute on function public.has_role(uuid, public.app_role) to authenticated;
grant execute on function public.is_staff(uuid) to authenticated;
grant execute on function public.is_admin(uuid) to authenticated;
grant execute on function public.can_finance(uuid) to authenticated;
grant execute on function public.can_moderate(uuid) to authenticated;
grant execute on function public.can_view_moderation(uuid) to authenticated;

notify pgrst, 'reload schema';
