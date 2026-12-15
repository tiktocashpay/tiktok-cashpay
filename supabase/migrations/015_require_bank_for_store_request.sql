-- Sem conta bancária ativa não há destino para a transferência de adesão.
create or replace function public.create_store_request(p_name text, p_description text, p_country text)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_user uuid := auth.uid();
  v_slug text;
  v_store public.stores;
begin
  if v_user is null then
    raise exception 'Sessão necessária.' using errcode = '42501';
  end if;
  if length(trim(coalesce(p_name, ''))) < 3 then
    raise exception 'Indique o nome da loja (mínimo 3 caracteres).' using errcode = 'P0001';
  end if;
  if length(trim(coalesce(p_description, ''))) < 20 then
    raise exception 'Descreva a loja com pelo menos 20 caracteres.' using errcode = 'P0001';
  end if;
  if coalesce(p_country, '') = '' then
    raise exception 'Selecione o país.' using errcode = 'P0001';
  end if;
  if not exists (
    select 1 from public.platform_bank_accounts
    where status = 'active' and country = p_country
  ) then
    raise exception 'Ainda não há conta bancária ativa para este país. A equipa tem de configurar os dados antes da adesão.'
      using errcode = 'P0001';
  end if;

  v_slug := trim(both '-' from regexp_replace(
    lower(translate(trim(p_name), 'áàâãäéèêëíìîïóòôõöúùûüçÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇ', 'aaaaaeeeeiiiiooooouuuucAAAAAEEEEIIIIOOOOOUUUUC')),
    '[^a-z0-9]+', '-', 'g'));

  if exists (select 1 from public.stores where slug = v_slug) then
    raise exception 'Já existe uma loja com este nome. Escolha outro.' using errcode = '23505';
  end if;
  if exists (select 1 from public.stores where owner_id = v_user and status <> 'closed') then
    raise exception 'Já tem uma loja em processo.' using errcode = 'P0001';
  end if;

  insert into public.stores (owner_id, name, slug, description, country, status, ad_limit)
  values (v_user, trim(p_name), v_slug, trim(p_description), p_country, 'payment_pending', 3)
  returning * into v_store;

  insert into public.store_join_payments (store_id, requested_by, amount_usd, currency, status)
  values (v_store.id, v_user, 25, 'USD', 'initiated');

  perform public.write_audit(
    'store.requested', 'stores', v_store.id, null, null,
    jsonb_build_object('status', v_store.status, 'name', v_store.name)
  );

  return public._store_json(v_store.id);
end;
$function$;
