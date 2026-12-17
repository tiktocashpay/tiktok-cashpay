-- TikTok CashPay — 035 — Separação de papéis na fila de moderação
-- Admin, moderador e suporte podem consultar a fila; só admin e moderador decidem.
-- Financeiro mantém acesso apenas aos módulos financeiros.

create or replace function public.can_view_moderation(p_user uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.user_roles
    where user_id = p_user and role in ('admin', 'moderator', 'support')
  );
$$;

grant execute on function public.can_view_moderation(uuid) to authenticated;

create or replace function public.admin_moderation_queue()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.can_view_moderation(auth.uid()) then
    raise exception 'Sem permissão para consultar a moderação.' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(to_jsonb(v) order by v.submitted_at asc nulls last)
    from public.v_ads_full v
    where v.status in ('submitted', 'under_review')
  ), '[]'::jsonb);
end;
$$;

grant execute on function public.admin_moderation_queue() to authenticated;
