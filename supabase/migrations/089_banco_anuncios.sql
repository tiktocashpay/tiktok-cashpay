-- 089: banco de anúncios e separação de origens.
-- Anúncios de empresas entram pelo fluxo externo (is_external = true).
-- Anúncios da plataforma são criados pelo admin na loja is_house.
-- Lojas comuns não podem criar anúncios próprios diretamente.

create or replace function public.enforce_store_ad_bank_source()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_is_house boolean;
begin
  -- Service role e migrações não têm sessão de utilizador.
  if auth.uid() is null then
    return new;
  end if;
  if public.is_admin(auth.uid()) then
    return new;
  end if;
  if coalesce(new.is_external, false) then
    return new;
  end if;

  select s.is_house into v_is_house
  from public.stores s
  where s.id = new.store_id;

  if not coalesce(v_is_house, false) then
    if tg_op = 'INSERT' then
      raise exception 'A loja só adiciona anúncios de empresas pelo portal de publicidade externa.'
        using errcode = 'P0001';
    end if;
    if new.is_external is distinct from old.is_external
      or new.title is distinct from old.title
      or new.description is distinct from old.description
      or new.video_url is distinct from old.video_url
      or new.category is distinct from old.category
      or new.price is distinct from old.price
      or new.currency is distinct from old.currency then
      raise exception 'Anúncios legados da loja ficam apenas para consulta e arquivo.'
        using errcode = 'P0001';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists enforce_store_ad_bank_source on public.ads;
create trigger enforce_store_ad_bank_source
  before insert or update on public.ads
  for each row execute function public.enforce_store_ad_bank_source();

notify pgrst, 'reload schema';
