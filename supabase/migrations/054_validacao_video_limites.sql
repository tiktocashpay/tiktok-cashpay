-- 054: validação de URL de vídeo, serialização de limites e histórico.
-- A validação do frontend aceita YouTube, Vimeo e ficheiros MP4/WebM/OGV.
-- O SQL aplica a mesma regra a anúncios e pedidos externos.

create or replace function public.is_supported_video_url(p_url text)
returns boolean
language plpgsql
immutable
as $$
declare
  v_url text := trim(coalesce(p_url, ''));
  v_rest text;
  v_host text;
  v_path text;
begin
  if v_url !~* '^https?://' then
    return false;
  end if;

  v_rest := regexp_replace(v_url, '^https?://', '', 'i');
  v_host := lower(split_part(v_rest, '/', 1));
  v_host := split_part(v_host, ':', 1);
  v_path := case
    when position('/' in v_rest) > 0 then substring(v_rest from position('/' in v_rest))
    else ''
  end;

  if v_host in ('youtube.com', 'www.youtube.com', 'm.youtube.com') then
    return v_url ~* '[?&]v=[A-Za-z0-9_-]{6,}'
      or v_path ~* '^/(embed|shorts|live)/[A-Za-z0-9_-]{6,}';
  end if;
  if v_host in ('youtu.be', 'www.youtu.be') then
    return v_path ~* '^/[A-Za-z0-9_-]{6,}';
  end if;
  if v_host in ('vimeo.com', 'www.vimeo.com', 'player.vimeo.com') then
    return v_path ~* '^/(video/)?[0-9]{6,}';
  end if;
  return v_path ~* '\.(mp4|webm|ogv)(\?[^[:space:]]*)?$';
end;
$$;

create or replace function public.validate_supported_video_url()
returns trigger
language plpgsql
as $$
begin
  if not public.is_supported_video_url(new.video_url) then
    raise exception 'Link de vídeo não suportado. Use YouTube, Vimeo ou MP4/WebM/OGV.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists validate_supported_video_url on public.ads;
create trigger validate_supported_video_url
  before insert or update of video_url on public.ads
  for each row execute function public.validate_supported_video_url();

drop trigger if exists validate_supported_video_url on public.external_ad_requests;
create trigger validate_supported_video_url
  before insert or update of video_url on public.external_ad_requests
  for each row execute function public.validate_supported_video_url();

-- Serializa a verificação de quota por loja para evitar ativações concorrentes.

create or replace function public.enforce_ad_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_limit integer;
  v_store_status public.store_status;
  v_active integer;
begin
  if new.status = 'active' and coalesce(old.status, 'draft') <> 'active' then
    select ad_limit, status into v_limit, v_store_status from public.stores where id = new.store_id
      for update;
    if v_store_status is distinct from 'active' then
      raise exception 'A loja não está ativa.' using errcode = 'P0001';
    end if;
    if not coalesce(new.is_external, false)
       and coalesce(old.status, 'draft') not in ('approved', 'paused') then
      raise exception 'Só anúncios aprovados podem ser ativados.' using errcode = 'P0001';
    end if;
    if not coalesce(new.is_external, false) then
      select count(*) into v_active
      from public.ads
      where store_id = new.store_id
        and status = 'active'
        and id <> new.id
        and not coalesce(is_external, false);
      if v_active >= v_limit then
        raise exception 'Limite de % anúncios ativos atingido.', v_limit using errcode = 'P0001';
      end if;
    end if;
  end if;
  return new;
end;
$$;

create or replace function public.create_external_ad_request(
  p_slug text,
  p_company_name text,
  p_contact_name text,
  p_contact_email text,
  p_contact_phone text,
  p_video_url text,
  p_company_description text,
  p_products_description text,
  p_benefits text,
  p_location text,
  p_extra_info text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_store public.stores;
  v_plan public.subscription_plans;
  v_settings public.external_ad_manager_settings;
  v_used integer;
  v_open_drafts integer;
  v_email_drafts integer;
  v_request public.external_ad_requests;
begin
  select * into v_store
  from public.stores
  where slug = trim(coalesce(p_slug, '')) and status = 'active'
  limit 1
  for update;

  if v_store.id is null then
    raise exception 'Link de publicidade inválido.' using errcode = 'P0001';
  end if;
  if not public.external_manager_eligible(v_store.id) then
    raise exception 'O gestor não tem um plano elegível.' using errcode = 'P0001';
  end if;
  if public.external_active_suspension(v_store.owner_id) then
    raise exception 'O gestor está temporariamente suspenso.' using errcode = 'P0001';
  end if;

  select * into v_plan from public.subscription_plans where code = v_store.plan_code;
  select * into v_settings from public.external_ad_manager_settings where store_id = v_store.id;
  if v_settings.store_id is null or not v_settings.is_active or v_settings.price_amount <= 0 then
    raise exception 'O portal de publicidade não está disponível.' using errcode = 'P0001';
  end if;
  if not exists (
    select 1
    from public.external_payout_methods m
    where m.store_id = v_store.id
      and m.is_active
      and (m.method <> 'redotpay' or v_plan.external_redotpay)
  ) then
    raise exception 'O gestor ainda não configurou um método de recebimento.' using errcode = 'P0001';
  end if;

  select count(*) into v_used
  from public.external_ad_requests
  where manager_store_id = v_store.id
    and status = 'submitted'
    and ad_status <> 'rejected';

  if v_used >= v_plan.external_ad_limit then
    raise exception 'O limite de anúncios externos deste plano foi atingido.' using errcode = 'P0001';
  end if;

  select count(*) into v_open_drafts
  from public.external_ad_requests
  where manager_store_id = v_store.id
    and status = 'draft'
    and created_at > now() - interval '24 hours';
  if v_open_drafts >= greatest(v_plan.external_ad_limit * 2, 10) then
    raise exception 'O portal tem demasiados pedidos em aberto. Tente mais tarde.' using errcode = 'P0001';
  end if;

  select count(*) into v_email_drafts
  from public.external_ad_requests
  where manager_store_id = v_store.id
    and status = 'draft'
    and lower(contact_email) = lower(trim(p_contact_email))
    and created_at > now() - interval '24 hours';
  if v_email_drafts >= 3 then
    raise exception 'Já existem demasiados pedidos em aberto para este email. Tente mais tarde.' using errcode = 'P0001';
  end if;

  if length(trim(coalesce(p_company_name, ''))) < 2 then
    raise exception 'Indique o nome da empresa.' using errcode = 'P0001';
  end if;
  if length(trim(coalesce(p_contact_name, ''))) < 2 then
    raise exception 'Indique o nome do contacto.' using errcode = 'P0001';
  end if;
  if trim(coalesce(p_contact_email, '')) !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Indique um email de contacto válido.' using errcode = 'P0001';
  end if;
  if not public.is_supported_video_url(p_video_url) then
    raise exception 'Indique um link de vídeo ou anúncio válido (YouTube, Vimeo ou MP4/WebM/OGV).' using errcode = 'P0001';
  end if;
  if length(trim(coalesce(p_company_description, ''))) < 10 then
    raise exception 'Descreva a empresa com pelo menos 10 caracteres.' using errcode = 'P0001';
  end if;
  if length(trim(coalesce(p_products_description, ''))) < 10 then
    raise exception 'Descreva os produtos ou serviços.' using errcode = 'P0001';
  end if;
  if length(trim(coalesce(p_benefits, ''))) < 5 then
    raise exception 'Indique os benefícios da publicidade.' using errcode = 'P0001';
  end if;
  if length(trim(coalesce(p_location, ''))) < 2 then
    raise exception 'Indique a localização da empresa.' using errcode = 'P0001';
  end if;

  insert into public.external_ad_requests
    (manager_store_id, manager_id, company_name, contact_name, contact_email, contact_phone,
     video_url, company_description, products_description, benefits, location, extra_info,
     amount, currency, status, payment_status, ad_status)
  values
    (v_store.id, v_store.owner_id, trim(p_company_name), trim(p_contact_name), lower(trim(p_contact_email)),
     trim(coalesce(p_contact_phone, '')), trim(p_video_url), trim(p_company_description),
     trim(p_products_description), trim(p_benefits), trim(p_location), trim(coalesce(p_extra_info, '')),
     v_settings.price_amount, v_settings.currency, 'draft', 'pending', 'pending')
  returning * into v_request;

  perform public.write_audit(
    'external_ad.requested', 'external_ad_requests', v_request.id,
    v_request.company_name, null,
    jsonb_build_object('code', v_request.code, 'amount', v_request.amount, 'currency', v_request.currency)
  );

  return jsonb_build_object(
    'request_id', v_request.id,
    'public_token', v_request.public_token,
    'code', v_request.code,
    'amount', v_request.amount,
    'currency', v_request.currency,
    'manager_name', v_store.name
  );
end;
$$;


grant execute on function public.create_external_ad_request(text, text, text, text, text, text, text, text, text, text, text)
  to anon, authenticated;
