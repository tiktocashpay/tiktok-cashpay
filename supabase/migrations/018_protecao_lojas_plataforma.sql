-- TikTok CashPay — 018 — Proteção das lojas de inventário próprio
-- Uma loja da plataforma não tem assinatura semestral e o marcador interno
-- não pode ser removido por uma alteração de distribuição.

create or replace function public.prevent_house_subscription()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (select 1 from public.stores where id = new.store_id and is_house) then
    raise exception 'A loja da plataforma não tem assinatura semestral.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists prevent_house_subscription on public.store_subscriptions;
create trigger prevent_house_subscription
  before insert or update on public.store_subscriptions
  for each row execute function public.prevent_house_subscription();

create or replace function public.prevent_house_unmark()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.is_house and not new.is_house then
    raise exception 'Não é possível remover o marcador de loja da plataforma.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists prevent_house_unmark on public.stores;
create trigger prevent_house_unmark
  before update of is_house on public.stores
  for each row execute function public.prevent_house_unmark();

revoke execute on function public.prevent_house_subscription() from anon, authenticated;
revoke execute on function public.prevent_house_unmark() from anon, authenticated;

create or replace function public.prevent_house_delete()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.is_house then
    raise exception 'A loja da plataforma não pode ser eliminada.' using errcode = 'P0001';
  end if;
  return old;
end;
$$;

drop trigger if exists prevent_house_delete on public.stores;
create trigger prevent_house_delete
  before delete on public.stores
  for each row execute function public.prevent_house_delete();

revoke execute on function public.prevent_house_delete() from anon, authenticated;
