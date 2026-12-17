-- TikTok CashPay — 044 — Gestão de publicidade externa: funções
-- Portal público, painel do gestor, painel administrativo, prazos e suspensões.

-- Helpers -------------------------------------------------------------------

create or replace function public.external_manager_eligible(p_store_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.stores s
    join public.subscription_plans p on p.code = s.plan_code
    where s.id = p_store_id
      and s.status = 'active'
      and (s.subscription_expires_at is null or s.subscription_expires_at > now())
      and p.is_active
      and p.external_ad_limit > 0
  );
$$;

create or replace function public.external_active_suspension(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.user_suspensions
    where user_id = p_user_id
      and status = 'active'
      and starts_at <= now()
      and ends_at > now()
  );
$$;

create or replace function public.external_request_token_valid(p_request_id uuid, p_token uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.external_ad_requests
    where id = p_request_id
      and public_token = p_token
      and status = 'draft'
  );
$$;

create or replace function public.can_view_external_proof(p_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_request_id uuid;
begin
  begin
    v_request_id := split_part(p_name, '/', 1)::uuid;
  exception when others then
    return false;
  end;

  return exists (
    select 1
    from public.external_ad_requests r
    where r.id = v_request_id
      and (
        public.is_staff(auth.uid())
        or public.is_store_member(r.manager_store_id, auth.uid())
      )
  );
end;
$$;

create or replace function public.sync_external_request_from_ad()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.is_external
     and new.external_request_id is not null
     and new.status is distinct from old.status then
    update public.external_ad_requests
    set ad_status = case
          when new.status in ('active', 'approved') then 'approved'
          when new.status = 'rejected' then 'rejected'
          else ad_status
        end,
        admin_reviewed_at = case
          when new.status in ('active', 'approved', 'rejected') then now()
          else admin_reviewed_at
        end,
        admin_reviewed_by = case
          when new.status in ('active', 'approved', 'rejected') then auth.uid()
          else admin_reviewed_by
        end,
        admin_rejection_reason = case
          when new.status = 'rejected' then new.rejection_reason
          else admin_rejection_reason
        end
    where id = new.external_request_id;
  end if;
  return new;
end;
$$;

drop trigger if exists sync_external_request_from_ad on public.ads;
create trigger sync_external_request_from_ad
  after update of status on public.ads
  for each row execute function public.sync_external_request_from_ad();

-- Anúncios externos não consomem o limite de anúncios próprios da loja -------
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
    select ad_limit, status into v_limit, v_store_status from public.stores where id = new.store_id;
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

-- Moderação reutilizada -----------------------------------------------------

create or replace function public.admin_review_ad(p_ad_id uuid, p_decision text, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ad public.ads;
  v_status public.ad_status;
  v_name text;
begin
  if not public.can_moderate(auth.uid()) then
    raise exception 'Sem permissão de moderação.' using errcode = '42501';
  end if;
  if p_decision not in ('approved', 'rejected', 'changes_requested') then
    raise exception 'Decisão inválida.' using errcode = 'P0001';
  end if;
  if length(trim(coalesce(p_reason, ''))) < 3 then
    raise exception 'Indique o motivo da decisão.' using errcode = 'P0001';
  end if;

  select * into v_ad from public.ads where id = p_ad_id for update;
  if v_ad.id is null then
    raise exception 'Anúncio não encontrado.' using errcode = 'P0001';
  end if;
  if v_ad.status not in ('submitted', 'under_review') then
    raise exception 'O anúncio não está em revisão.' using errcode = 'P0001';
  end if;
  if v_ad.is_external and p_decision = 'changes_requested' then
    raise exception 'Anúncios externos só podem ser aprovados ou rejeitados.' using errcode = 'P0001';
  end if;
  if v_ad.is_external and p_decision = 'approved' and not exists (
    select 1
    from public.external_ad_requests r
    join storage.objects o on o.bucket_id = 'external-ad-proofs' and o.name = r.proof_path
    where r.ad_id = v_ad.id
      and r.payment_status in ('declared', 'confirmed')
      and r.proof_path is not null
  ) then
    raise exception 'Pagamento ou comprovativo externo em falta.' using errcode = 'P0001';
  end if;

  v_status := case p_decision
    when 'approved' then
      case when v_ad.is_external then 'active'::public.ad_status else 'approved'::public.ad_status end
    when 'rejected' then 'rejected'::public.ad_status
    else 'draft'::public.ad_status
  end;

  update public.ads
  set status = v_status,
      rejection_reason = case when p_decision = 'approved' then null else trim(p_reason) end,
      approved_at = case when p_decision = 'approved' then now() else approved_at end
  where id = p_ad_id;

  select full_name into v_name from public.profiles where id = auth.uid();

  insert into public.ad_reviews (ad_id, reviewer_id, reviewer_name, decision, reason)
  values (p_ad_id, auth.uid(), coalesce(v_name, 'moderação'), p_decision, trim(p_reason));

  perform public.write_audit('ad.' || p_decision, 'ads', p_ad_id, trim(p_reason),
    jsonb_build_object('status', v_ad.status), jsonb_build_object('status', v_status));
end;
$$;

grant execute on function public.admin_review_ad(uuid, text, text) to authenticated;

-- Portal público ------------------------------------------------------------

create or replace function public.public_external_manager(p_slug text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_store public.stores;
  v_plan public.subscription_plans;
  v_settings public.external_ad_manager_settings;
  v_owner_name text;
  v_methods jsonb;
begin
  select * into v_store
  from public.stores
  where slug = trim(coalesce(p_slug, ''))
    and status = 'active'
  limit 1;

  if v_store.id is null then
    return jsonb_build_object('available', false, 'reason', 'Link inválido ou loja inativa.');
  end if;
  if not public.external_manager_eligible(v_store.id) then
    return jsonb_build_object('available', false, 'reason', 'O gestor ainda não tem um plano elegível.');
  end if;

  select * into v_plan from public.subscription_plans where code = v_store.plan_code;
  select * into v_settings from public.external_ad_manager_settings where store_id = v_store.id;
  select full_name into v_owner_name from public.profiles where id = v_store.owner_id;

  if v_settings.store_id is null or not v_settings.is_active or v_settings.price_amount <= 0 then
    return jsonb_build_object('available', false, 'reason', 'O gestor ainda não ativou o portal de publicidade.');
  end if;
  if public.external_active_suspension(v_store.owner_id) then
    return jsonb_build_object('available', false, 'reason', 'O gestor está temporariamente suspenso.');
  end if;
  if not exists (
    select 1
    from public.external_payout_methods m
    where m.store_id = v_store.id
      and m.is_active
      and (m.method <> 'redotpay' or v_plan.external_redotpay)
  ) then
    return jsonb_build_object('available', false, 'reason', 'O gestor ainda não configurou um método de recebimento.');
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', m.id,
    'method', m.method,
    'label', m.label,
    'account_holder', m.account_holder,
    'account_number', m.account_number,
    'bank_name', m.bank_name,
    'country', m.country,
    'currency', m.currency,
    'details', m.details,
    'is_default', m.is_default
  ) order by m.is_default desc, m.created_at), '[]'::jsonb)
  into v_methods
  from public.external_payout_methods m
  where m.store_id = v_store.id
    and m.is_active
    and (m.method <> 'redotpay' or v_plan.external_redotpay);

  return jsonb_build_object(
    'available', true,
    'manager', jsonb_build_object(
      'store_id', v_store.id,
      'store_name', v_store.name,
      'store_slug', v_store.slug,
      'owner_name', v_owner_name,
      'country', v_store.country,
      'plan_code', v_plan.code,
      'plan_name', v_plan.name,
      'limit', v_plan.external_ad_limit,
      'redotpay', v_plan.external_redotpay
    ),
    'settings', jsonb_build_object(
      'store_id', v_settings.store_id,
      'headline', v_settings.headline,
      'description', v_settings.description,
      'benefits', v_settings.benefits,
      'price_amount', v_settings.price_amount,
      'currency', v_settings.currency,
      'payment_instructions', v_settings.payment_instructions,
      'is_active', v_settings.is_active
    ),
    'methods', v_methods
  );
end;
$$;

grant execute on function public.public_external_manager(text) to anon, authenticated;

-- Configuração e métodos do gestor -----------------------------------------

create or replace function public.save_external_manager_settings(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_store_id uuid := nullif(p_payload ->> 'store_id', '')::uuid;
  v_headline text := trim(coalesce(p_payload ->> 'headline', ''));
  v_description text := trim(coalesce(p_payload ->> 'description', ''));
  v_benefits jsonb := coalesce(p_payload -> 'benefits', '[]'::jsonb);
  v_price numeric := coalesce((p_payload ->> 'price_amount')::numeric, 0);
  v_currency text := upper(trim(coalesce(p_payload ->> 'currency', 'USD')));
  v_instructions text := trim(coalesce(p_payload ->> 'payment_instructions', ''));
  v_active boolean := coalesce((p_payload ->> 'is_active')::boolean, false);
  v_row public.external_ad_manager_settings;
begin
  if auth.uid() is null then
    raise exception 'Sessão necessária.' using errcode = '42501';
  end if;
  if v_store_id is null or not public.is_store_member(v_store_id, auth.uid()) then
    raise exception 'Sem permissão para esta loja.' using errcode = '42501';
  end if;
  if not public.external_manager_eligible(v_store_id) then
    raise exception 'O plano da loja não inclui gestão de publicidade externa.' using errcode = '42501';
  end if;
  if public.external_active_suspension(auth.uid()) then
    raise exception 'A conta está suspensa para publicidade externa.' using errcode = '42501';
  end if;
  if length(v_headline) < 3 then
    raise exception 'Indique um título com pelo menos 3 caracteres.' using errcode = 'P0001';
  end if;
  if v_active and length(v_description) < 10 then
    raise exception 'Descreva a oferta com pelo menos 10 caracteres.' using errcode = 'P0001';
  end if;
  if v_active and v_price <= 0 then
    raise exception 'Defina um preço superior a zero.' using errcode = 'P0001';
  end if;
  if length(v_currency) <> 3 then
    raise exception 'Moeda inválida.' using errcode = 'P0001';
  end if;
  if jsonb_typeof(v_benefits) <> 'array' then
    raise exception 'Os benefícios devem ser uma lista.' using errcode = 'P0001';
  end if;

  insert into public.external_ad_manager_settings
    (store_id, headline, description, benefits, price_amount, currency, payment_instructions, is_active)
  values
    (v_store_id, v_headline, v_description, v_benefits, v_price, v_currency, v_instructions, v_active)
  on conflict (store_id) do update set
    headline = excluded.headline,
    description = excluded.description,
    benefits = excluded.benefits,
    price_amount = excluded.price_amount,
    currency = excluded.currency,
    payment_instructions = excluded.payment_instructions,
    is_active = excluded.is_active,
    updated_at = now()
  returning * into v_row;

  perform public.write_audit(
    'external_ad.settings_saved', 'external_ad_manager_settings', v_store_id,
    v_headline, null, to_jsonb(v_row)
  );
  return to_jsonb(v_row);
end;
$$;

grant execute on function public.save_external_manager_settings(jsonb) to authenticated;

create or replace function public.save_external_payout_method(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid := nullif(p_payload ->> 'id', '')::uuid;
  v_store_id uuid := nullif(p_payload ->> 'store_id', '')::uuid;
  v_method text := lower(trim(coalesce(p_payload ->> 'method', '')));
  v_label text := trim(coalesce(p_payload ->> 'label', ''));
  v_holder text := trim(coalesce(p_payload ->> 'account_holder', ''));
  v_account text := trim(coalesce(p_payload ->> 'account_number', ''));
  v_bank text := trim(coalesce(p_payload ->> 'bank_name', ''));
  v_country text := trim(coalesce(p_payload ->> 'country', ''));
  v_currency text := upper(trim(coalesce(p_payload ->> 'currency', 'USD')));
  v_details jsonb := coalesce(p_payload -> 'details', '{}'::jsonb);
  v_default boolean := coalesce((p_payload ->> 'is_default')::boolean, false);
  v_plan public.subscription_plans;
  v_row public.external_payout_methods;
begin
  if auth.uid() is null then
    raise exception 'Sessão necessária.' using errcode = '42501';
  end if;
  if v_store_id is null or not public.is_store_member(v_store_id, auth.uid()) then
    raise exception 'Sem permissão para esta loja.' using errcode = '42501';
  end if;
  if not public.external_manager_eligible(v_store_id) then
    raise exception 'O plano da loja não inclui publicidade externa.' using errcode = '42501';
  end if;
  if public.external_active_suspension(auth.uid()) then
    raise exception 'A conta está suspensa para publicidade externa.' using errcode = '42501';
  end if;
  if v_method not in ('bank_transfer', 'paypal', 'redotpay', 'visa') then
    raise exception 'Método de recebimento inválido.' using errcode = 'P0001';
  end if;

  select p.* into v_plan
  from public.stores s
  join public.subscription_plans p on p.code = s.plan_code
  where s.id = v_store_id;

  if v_method = 'redotpay' and not coalesce(v_plan.external_redotpay, false) then
    raise exception 'RedotPay está disponível apenas no último plano.' using errcode = '42501';
  end if;
  if v_method = 'bank_transfer' and (v_holder = '' or v_bank = '' or v_account = '') then
    raise exception 'Preencha titular, banco e conta bancária.' using errcode = 'P0001';
  end if;
  if v_method = 'paypal' and v_account !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Indique um email PayPal válido.' using errcode = 'P0001';
  end if;
  if v_method = 'redotpay' and v_account = '' then
    raise exception 'Indique o identificador RedotPay.' using errcode = 'P0001';
  end if;
  if v_method = 'visa' and (v_holder = '' or v_account = '') then
    raise exception 'Indique o titular e o identificador Visa Direct.' using errcode = 'P0001';
  end if;
  if length(v_currency) <> 3 then
    raise exception 'Moeda inválida.' using errcode = 'P0001';
  end if;
  if v_label = '' then
    v_label := case v_method
      when 'bank_transfer' then 'Transferência bancária'
      when 'paypal' then 'PayPal'
      when 'redotpay' then 'RedotPay'
      else 'Visa Direct'
    end;
  end if;

  if v_default then
    update public.external_payout_methods
    set is_default = false
    where store_id = v_store_id and is_default;
  end if;

  if v_id is null then
    insert into public.external_payout_methods
      (store_id, method, label, account_holder, account_number, bank_name, country, currency, details, is_default)
    values
      (v_store_id, v_method, v_label, v_holder, v_account, v_bank, v_country, v_currency, v_details, v_default)
    returning * into v_row;
  else
    update public.external_payout_methods
    set method = v_method,
        label = v_label,
        account_holder = v_holder,
        account_number = v_account,
        bank_name = v_bank,
        country = v_country,
        currency = v_currency,
        details = v_details,
        is_default = v_default,
        is_active = true,
        updated_at = now()
    where id = v_id and store_id = v_store_id
    returning * into v_row;
    if v_row.id is null then
      raise exception 'Método de recebimento não encontrado.' using errcode = 'P0001';
    end if;
  end if;

  perform public.write_audit(
    'external_ad.payout_method_saved', 'external_payout_methods', v_row.id,
    v_row.label, null, to_jsonb(v_row)
  );
  return to_jsonb(v_row);
end;
$$;

grant execute on function public.save_external_payout_method(jsonb) to authenticated;

create or replace function public.delete_external_payout_method(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.external_payout_methods;
begin
  select * into v_row from public.external_payout_methods where id = p_id;
  if v_row.id is null then
    raise exception 'Método não encontrado.' using errcode = 'P0001';
  end if;
  if not public.is_store_member(v_row.store_id, auth.uid()) then
    raise exception 'Sem permissão para esta loja.' using errcode = '42501';
  end if;
  delete from public.external_payout_methods where id = p_id;
  perform public.write_audit(
    'external_ad.payout_method_deleted', 'external_payout_methods', p_id,
    v_row.label, to_jsonb(v_row), null
  );
end;
$$;

grant execute on function public.delete_external_payout_method(uuid) to authenticated;

-- Pedido público ------------------------------------------------------------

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
  limit 1;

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
  if trim(coalesce(p_video_url, '')) !~* '^https?://' then
    raise exception 'Indique um link de vídeo ou anúncio válido.' using errcode = 'P0001';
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

create or replace function public.submit_external_ad_payment(
  p_request_id uuid,
  p_public_token uuid,
  p_method_id uuid,
  p_reference text,
  p_paid_on date,
  p_proof_path text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_request public.external_ad_requests;
  v_store public.stores;
  v_plan public.subscription_plans;
  v_method public.external_payout_methods;
  v_platform public.platform_settings;
  v_used integer;
  v_ad_id uuid;
begin
  select * into v_request
  from public.external_ad_requests
  where id = p_request_id and public_token = p_public_token
  for update;

  if v_request.id is null or v_request.status <> 'draft' then
    raise exception 'Pedido não encontrado ou já submetido.' using errcode = 'P0001';
  end if;

  select * into v_store from public.stores where id = v_request.manager_store_id for update;
  if not public.external_manager_eligible(v_store.id) then
    raise exception 'O gestor já não tem um plano elegível.' using errcode = 'P0001';
  end if;
  if public.external_active_suspension(v_store.owner_id) then
    raise exception 'O gestor está temporariamente suspenso.' using errcode = 'P0001';
  end if;

  select * into v_plan from public.subscription_plans where code = v_store.plan_code;
  select * into v_method
  from public.external_payout_methods
  where id = p_method_id and store_id = v_store.id and is_active;

  if v_method.id is null then
    raise exception 'Método de pagamento inválido.' using errcode = 'P0001';
  end if;
  if v_method.method = 'redotpay' and not coalesce(v_plan.external_redotpay, false) then
    raise exception 'RedotPay indisponível para este plano.' using errcode = 'P0001';
  end if;
  if length(trim(coalesce(p_reference, ''))) < 3 then
    raise exception 'Indique a referência do pagamento.' using errcode = 'P0001';
  end if;
  if p_paid_on is null or p_paid_on > current_date then
    raise exception 'Indique uma data de pagamento válida.' using errcode = 'P0001';
  end if;
  select count(*) into v_used
  from public.external_ad_requests
  where manager_store_id = v_store.id
    and status = 'submitted'
    and ad_status <> 'rejected'
    and id <> v_request.id;
  if v_used >= v_plan.external_ad_limit then
    raise exception 'O limite de anúncios externos deste plano foi atingido.' using errcode = 'P0001';
  end if;
  if trim(coalesce(p_proof_path, '')) not like v_request.id::text || '/' || v_request.public_token::text || '/%' then
    raise exception 'Comprovativo inválido.' using errcode = 'P0001';
  end if;

  if not exists (
    select 1
    from storage.objects o
    where o.bucket_id = 'external-ad-proofs'
      and o.name = trim(p_proof_path)
  ) then
    raise exception 'O comprovativo não foi encontrado no armazenamento.' using errcode = 'P0001';
  end if;

  insert into public.ads
    (store_id, title, description, video_url, category, price, currency, status,
     submitted_at, is_external, external_company_name, external_request_id)
  values
    (v_store.id, left(v_request.company_name, 120),
     coalesce(nullif(v_request.products_description, ''), nullif(v_request.company_description, ''), 'Publicidade externa'),
     v_request.video_url, 'Publicidade externa', 0, v_request.currency, 'submitted',
     now(), true, v_request.company_name, v_request.id)
  returning id into v_ad_id;

  select * into v_platform from public.platform_settings where id = 1;

  update public.external_ad_requests
  set status = 'submitted',
      payment_status = 'declared',
      payment_method_id = v_method.id,
      payment_reference = trim(p_reference),
      paid_on = p_paid_on,
      proof_path = trim(p_proof_path),
      payment_declared_at = now(),
      payment_confirm_due_at = now() + make_interval(hours => coalesce(v_platform.external_payment_confirm_hours, 48)),
      review_due_at = now() + make_interval(hours => coalesce(v_platform.external_ad_review_hours, 24)),
      ad_id = v_ad_id
  where id = v_request.id;

  perform public.write_audit(
    'external_ad.payment_declared', 'external_ad_requests', v_request.id,
    v_request.company_name, null,
    jsonb_build_object('ad_id', v_ad_id, 'method', v_method.method, 'amount', v_request.amount, 'currency', v_request.currency)
  );

  return jsonb_build_object(
    'request_id', v_request.id,
    'code', v_request.code,
    'ad_id', v_ad_id,
    'status', 'submitted',
    'payment_status', 'declared'
  );
end;
$$;

grant execute on function public.submit_external_ad_payment(uuid, uuid, uuid, text, date, text)
  to anon, authenticated;

-- Painel do gestor -----------------------------------------------------------

create or replace function public.my_external_ads(p_store_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_store public.stores;
  v_plan public.subscription_plans;
  v_settings public.external_ad_manager_settings;
  v_used integer;
  v_requests jsonb;
  v_methods jsonb;
begin
  if auth.uid() is null then
    raise exception 'Sessão necessária.' using errcode = '42501';
  end if;
  if not public.is_store_member(p_store_id, auth.uid()) then
    raise exception 'Sem permissão para esta loja.' using errcode = '42501';
  end if;

  select * into v_store from public.stores where id = p_store_id;
  select * into v_plan from public.subscription_plans where code = v_store.plan_code;
  select * into v_settings from public.external_ad_manager_settings where store_id = p_store_id;

  if not public.external_manager_eligible(p_store_id) then
    return jsonb_build_object(
      'available', false,
      'reason', 'Este plano não inclui gestão de publicidade externa.',
      'store', to_jsonb(v_store),
      'plan', to_jsonb(v_plan)
    );
  end if;

  select count(*) into v_used
  from public.external_ad_requests
  where manager_store_id = p_store_id
    and status = 'submitted'
    and ad_status <> 'rejected';

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', r.id,
    'code', r.code,
    'company_name', r.company_name,
    'contact_name', r.contact_name,
    'contact_email', r.contact_email,
    'contact_phone', r.contact_phone,
    'video_url', r.video_url,
    'company_description', r.company_description,
    'products_description', r.products_description,
    'benefits', r.benefits,
    'location', r.location,
    'extra_info', r.extra_info,
    'amount', r.amount,
    'currency', r.currency,
    'status', r.status,
    'payment_status', r.payment_status,
    'ad_status', r.ad_status,
    'payment_reference', r.payment_reference,
    'paid_on', r.paid_on,
    'proof_path', r.proof_path,
    'payment_declared_at', r.payment_declared_at,
    'payment_confirm_due_at', r.payment_confirm_due_at,
    'review_due_at', r.review_due_at,
    'manager_confirmed_at', r.manager_confirmed_at,
    'manager_rejected_at', r.manager_rejected_at,
    'manager_rejection_reason', r.manager_rejection_reason,
    'admin_rejection_reason', r.admin_rejection_reason,
    'ad_id', r.ad_id,
    'created_at', r.created_at,
    'overdue_payment', (r.payment_status = 'declared' and r.payment_confirm_due_at < now()),
    'overdue_review', (r.ad_status = 'pending' and r.payment_status <> 'rejected' and r.review_due_at < now()),
    'metrics', jsonb_build_object(
      'impressions', coalesce(am.impressions, 0),
      'starts', coalesce(am.starts, 0),
      'completions', coalesce(am.completions, 0),
      'abandonments', coalesce(am.abandonments, 0),
      'complaints', coalesce(am.complaints, 0),
      'avg_watched_seconds', coalesce(am.avg_watched_seconds, 0)
    )
  ) order by r.created_at desc), '[]'::jsonb)
  into v_requests
  from public.external_ad_requests r
  left join public.ad_metrics am on am.ad_id = r.ad_id
  where r.manager_store_id = p_store_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', m.id,
    'method', m.method,
    'label', m.label,
    'account_holder', m.account_holder,
    'account_number', m.account_number,
    'bank_name', m.bank_name,
    'country', m.country,
    'currency', m.currency,
    'details', m.details,
    'is_default', m.is_default
  ) order by m.is_default desc, m.created_at), '[]'::jsonb)
  into v_methods
  from public.external_payout_methods m
  where m.store_id = p_store_id
    and m.is_active
    and (m.method <> 'redotpay' or coalesce(v_plan.external_redotpay, false));

  return jsonb_build_object(
    'available', true,
    'store', to_jsonb(v_store),
    'plan', to_jsonb(v_plan),
    'settings', case when v_settings.store_id is null then null else to_jsonb(v_settings) end,
    'methods', v_methods,
    'requests', v_requests,
    'usage', jsonb_build_object('used', v_used, 'limit', v_plan.external_ad_limit),
    'suspended', public.external_active_suspension(v_store.owner_id),
    'link_path', '/publicidade/' || v_store.slug
  );
end;
$$;

grant execute on function public.my_external_ads(uuid) to authenticated;

create or replace function public.manager_review_external_payment(
  p_request_id uuid,
  p_decision text,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_request public.external_ad_requests;
begin
  if auth.uid() is null then
    raise exception 'Sessão necessária.' using errcode = '42501';
  end if;
  if p_decision not in ('confirmed', 'rejected') then
    raise exception 'Decisão inválida.' using errcode = 'P0001';
  end if;

  select * into v_request from public.external_ad_requests where id = p_request_id for update;
  if v_request.id is null then
    raise exception 'Pedido não encontrado.' using errcode = 'P0001';
  end if;
  if not public.is_store_member(v_request.manager_store_id, auth.uid()) then
    raise exception 'Sem permissão para este pedido.' using errcode = '42501';
  end if;
  if v_request.payment_status <> 'declared' then
    raise exception 'O pagamento não está pendente de confirmação.' using errcode = 'P0001';
  end if;
  if p_decision = 'confirmed' and (
    v_request.proof_path is null or not exists (
      select 1
      from storage.objects o
      where o.bucket_id = 'external-ad-proofs'
        and o.name = v_request.proof_path
    )
  ) then
    raise exception 'O comprovativo não foi encontrado no armazenamento.' using errcode = 'P0001';
  end if;
  if p_decision = 'rejected' and length(trim(coalesce(p_reason, ''))) < 3 then
    raise exception 'Indique o motivo da rejeição.' using errcode = 'P0001';
  end if;

  if p_decision = 'confirmed' then
    update public.external_ad_requests
    set payment_status = 'confirmed',
        manager_confirmed_at = now(),
        manager_rejection_reason = null
    where id = p_request_id;
  else
    update public.external_ad_requests
    set payment_status = 'rejected',
        ad_status = 'rejected',
        manager_rejected_at = now(),
        manager_rejection_reason = trim(p_reason)
    where id = p_request_id;

    if v_request.ad_id is not null then
      update public.ads
      set status = 'paused',
          rejection_reason = 'Pagamento externo rejeitado pelo gestor: ' || trim(p_reason)
      where id = v_request.ad_id;
    end if;
  end if;

  perform public.write_audit(
    'external_ad.payment_' || p_decision, 'external_ad_requests', p_request_id,
    trim(coalesce(p_reason, 'Pagamento externo confirmado.')),
    jsonb_build_object('payment_status', v_request.payment_status),
    jsonb_build_object('payment_status', p_decision)
  );
end;
$$;

grant execute on function public.manager_review_external_payment(uuid, text, text) to authenticated;

-- Painel administrativo -----------------------------------------------------

create or replace function public.admin_external_ads()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_settings jsonb;
  v_plans jsonb;
  v_requests jsonb;
  v_suspensions jsonb;
  v_store_overdue integer;
begin
  if not public.is_staff(auth.uid()) then
    raise exception 'Acesso restrito à administração.' using errcode = '42501';
  end if;

  select jsonb_build_object(
    'store_request_hours', store_request_hours,
    'external_ad_review_hours', external_ad_review_hours,
    'external_payment_confirm_hours', external_payment_confirm_hours,
    'external_payment_suspension_days', external_payment_suspension_days
  ) into v_settings
  from public.platform_settings where id = 1;

  select coalesce(jsonb_agg(jsonb_build_object(
    'code', p.code,
    'name', p.name,
    'price_usd', p.price_usd,
    'is_active', p.is_active,
    'external_ad_limit', p.external_ad_limit,
    'external_redotpay', p.external_redotpay
  ) order by p.price_usd), '[]'::jsonb)
  into v_plans
  from public.subscription_plans p;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', r.id,
    'code', r.code,
    'company_name', r.company_name,
    'contact_name', r.contact_name,
    'contact_email', r.contact_email,
    'contact_phone', r.contact_phone,
    'video_url', r.video_url,
    'company_description', r.company_description,
    'products_description', r.products_description,
    'benefits', r.benefits,
    'location', r.location,
    'extra_info', r.extra_info,
    'amount', r.amount,
    'currency', r.currency,
    'status', r.status,
    'payment_status', r.payment_status,
    'ad_status', r.ad_status,
    'payment_reference', r.payment_reference,
    'paid_on', r.paid_on,
    'proof_path', r.proof_path,
    'payment_declared_at', r.payment_declared_at,
    'payment_confirm_due_at', r.payment_confirm_due_at,
    'review_due_at', r.review_due_at,
    'manager_confirmed_at', r.manager_confirmed_at,
    'manager_rejected_at', r.manager_rejected_at,
    'manager_rejection_reason', r.manager_rejection_reason,
    'admin_reviewed_at', r.admin_reviewed_at,
    'admin_rejection_reason', r.admin_rejection_reason,
    'ad_id', r.ad_id,
    'created_at', r.created_at,
    'overdue_payment', (r.payment_status = 'declared' and r.payment_confirm_due_at < now()),
    'overdue_review', (r.ad_status = 'pending' and r.payment_status <> 'rejected' and r.review_due_at < now()),
    'manager', jsonb_build_object(
      'store_id', s.id,
      'store_name', s.name,
      'store_slug', s.slug,
      'owner_id', p.id,
      'owner_name', p.full_name,
      'owner_email', p.email,
      'owner_phone', p.phone,
      'country', s.country,
      'plan_code', s.plan_code
    ),
    'payment_method', case when m.id is null then null else jsonb_build_object(
      'method', m.method,
      'label', m.label,
      'account_holder', m.account_holder,
      'account_number', m.account_number,
      'bank_name', m.bank_name,
      'currency', m.currency
    ) end,
    'metrics', jsonb_build_object(
      'impressions', coalesce(am.impressions, 0),
      'starts', coalesce(am.starts, 0),
      'completions', coalesce(am.completions, 0),
      'abandonments', coalesce(am.abandonments, 0),
      'complaints', coalesce(am.complaints, 0),
      'avg_watched_seconds', coalesce(am.avg_watched_seconds, 0)
    )
  ) order by r.created_at desc), '[]'::jsonb)
  into v_requests
  from public.external_ad_requests r
  join public.stores s on s.id = r.manager_store_id
  join public.profiles p on p.id = r.manager_id
  left join public.external_payout_methods m on m.id = r.payment_method_id
  left join public.ad_metrics am on am.ad_id = r.ad_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', x.id,
    'user_id', x.user_id,
    'user_name', p.full_name,
    'user_email', p.email,
    'reason', x.reason,
    'starts_at', x.starts_at,
    'ends_at', x.ends_at,
    'status', x.status
  ) order by x.created_at desc), '[]'::jsonb)
  into v_suspensions
  from public.user_suspensions x
  join public.profiles p on p.id = x.user_id;

  select count(*) into v_store_overdue
  from public.store_join_payments
  where status in ('proof_submitted', 'under_review')
    and review_due_at < now();

  return jsonb_build_object(
    'settings', v_settings,
    'plans', v_plans,
    'requests', v_requests,
    'suspensions', v_suspensions,
    'store_requests_overdue', v_store_overdue
  );
end;
$$;

grant execute on function public.admin_external_ads() to authenticated;

create or replace function public.admin_review_external_ad(
  p_request_id uuid,
  p_decision text,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_request public.external_ad_requests;
  v_ad public.ads;
  v_status public.ad_status;
  v_name text;
begin
  if not public.can_moderate(auth.uid()) then
    raise exception 'Sem permissão de moderação.' using errcode = '42501';
  end if;
  if p_decision not in ('approved', 'rejected') then
    raise exception 'Decisão inválida.' using errcode = 'P0001';
  end if;
  if length(trim(coalesce(p_reason, ''))) < 3 then
    raise exception 'Indique o motivo da decisão.' using errcode = 'P0001';
  end if;

  select * into v_request from public.external_ad_requests where id = p_request_id for update;
  if v_request.id is null or v_request.ad_id is null then
    raise exception 'Pedido ou anúncio não encontrado.' using errcode = 'P0001';
  end if;
  if v_request.payment_status = 'rejected' then
    raise exception 'O pagamento foi rejeitado pelo gestor.' using errcode = 'P0001';
  end if;
  if v_request.payment_status not in ('declared', 'confirmed') then
    raise exception 'O pagamento ainda não foi declarado.' using errcode = 'P0001';
  end if;
  if p_decision = 'approved' and (
    v_request.proof_path is null or not exists (
      select 1
      from storage.objects o
      where o.bucket_id = 'external-ad-proofs'
        and o.name = v_request.proof_path
    )
  ) then
    raise exception 'O comprovativo não foi encontrado no armazenamento.' using errcode = 'P0001';
  end if;

  select * into v_ad from public.ads where id = v_request.ad_id for update;
  if v_ad.id is null or v_ad.status not in ('submitted', 'under_review') then
    raise exception 'O anúncio não está em revisão.' using errcode = 'P0001';
  end if;

  v_status := case p_decision when 'approved' then 'active'::public.ad_status else 'rejected'::public.ad_status end;

  update public.ads
  set status = v_status,
      rejection_reason = case when p_decision = 'approved' then null else trim(p_reason) end,
      approved_at = case when p_decision = 'approved' then now() else approved_at end
  where id = v_ad.id;

  update public.external_ad_requests
  set ad_status = case when p_decision = 'approved' then 'approved' else 'rejected' end,
      admin_reviewed_by = auth.uid(),
      admin_reviewed_at = now(),
      admin_rejection_reason = case when p_decision = 'rejected' then trim(p_reason) else null end
  where id = p_request_id;

  select full_name into v_name from public.profiles where id = auth.uid();
  insert into public.ad_reviews (ad_id, reviewer_id, reviewer_name, decision, reason)
  values (v_ad.id, auth.uid(), coalesce(v_name, 'moderação'), p_decision, trim(p_reason));

  perform public.write_audit(
    'external_ad.' || p_decision, 'external_ad_requests', p_request_id,
    trim(p_reason), jsonb_build_object('ad_status', v_request.ad_status),
    jsonb_build_object('ad_status', case when p_decision = 'approved' then 'approved' else 'rejected' end)
  );
end;
$$;

grant execute on function public.admin_review_external_ad(uuid, text, text) to authenticated;

create or replace function public.admin_save_external_plan_limits(
  p_code text,
  p_limit integer,
  p_redotpay boolean
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.subscription_plans;
  v_before public.subscription_plans;
begin
  if not public.is_admin(auth.uid()) then
    raise exception 'Apenas administradores podem alterar limites.' using errcode = '42501';
  end if;
  if p_limit is null or p_limit < 0 or p_limit > 1000 then
    raise exception 'Limite inválido.' using errcode = 'P0001';
  end if;

  select * into v_before from public.subscription_plans where code = lower(trim(p_code));
  update public.subscription_plans
  set external_ad_limit = p_limit,
      external_redotpay = coalesce(p_redotpay, false),
      updated_at = now()
  where code = lower(trim(p_code))
  returning * into v_row;

  if v_row.code is null then
    raise exception 'Plano não encontrado.' using errcode = 'P0001';
  end if;

  perform public.write_audit(
    'external_ad.plan_limits', 'subscription_plans', null,
    v_row.code, to_jsonb(v_before),
    jsonb_build_object('external_ad_limit', v_row.external_ad_limit, 'external_redotpay', v_row.external_redotpay)
  );
  return to_jsonb(v_row);
end;
$$;

grant execute on function public.admin_save_external_plan_limits(text, integer, boolean) to authenticated;

create or replace function public.admin_validation_settings()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_staff(auth.uid()) then
    raise exception 'Acesso restrito à administração.' using errcode = '42501';
  end if;
  return (
    select jsonb_build_object(
      'store_request_hours', store_request_hours,
      'external_ad_review_hours', external_ad_review_hours,
      'external_payment_confirm_hours', external_payment_confirm_hours,
      'external_payment_suspension_days', external_payment_suspension_days
    )
    from public.platform_settings where id = 1
  );
end;
$$;

grant execute on function public.admin_validation_settings() to authenticated;

create or replace function public.admin_save_validation_settings(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.platform_settings;
  v_before public.platform_settings;
begin
  if not public.is_admin(auth.uid()) then
    raise exception 'Apenas administradores podem alterar prazos.' using errcode = '42501';
  end if;

  select * into v_before from public.platform_settings where id = 1;
  update public.platform_settings
  set store_request_hours = coalesce((p_payload ->> 'store_request_hours')::integer, store_request_hours),
      external_ad_review_hours = coalesce((p_payload ->> 'external_ad_review_hours')::integer, external_ad_review_hours),
      external_payment_confirm_hours = coalesce((p_payload ->> 'external_payment_confirm_hours')::integer, external_payment_confirm_hours),
      external_payment_suspension_days = coalesce((p_payload ->> 'external_payment_suspension_days')::integer, external_payment_suspension_days),
      updated_by = auth.uid(),
      updated_at = now()
  where id = 1
  returning * into v_row;

  if v_row.store_request_hours not between 1 and 720
     or v_row.external_ad_review_hours not between 1 and 720
     or v_row.external_payment_confirm_hours not between 1 and 720
     or v_row.external_payment_suspension_days not between 1 and 90 then
    raise exception 'Prazo inválido.' using errcode = 'P0001';
  end if;

  perform public.write_audit(
    'external_ad.validation_settings', 'platform_settings', null,
    'Prazos de validação atualizados', to_jsonb(v_before),
    jsonb_build_object(
      'store_request_hours', v_row.store_request_hours,
      'external_ad_review_hours', v_row.external_ad_review_hours,
      'external_payment_confirm_hours', v_row.external_payment_confirm_hours,
      'external_payment_suspension_days', v_row.external_payment_suspension_days
    )
  );

  return jsonb_build_object(
    'store_request_hours', v_row.store_request_hours,
    'external_ad_review_hours', v_row.external_ad_review_hours,
    'external_payment_confirm_hours', v_row.external_payment_confirm_hours,
    'external_payment_suspension_days', v_row.external_payment_suspension_days
  );
end;
$$;

grant execute on function public.admin_save_validation_settings(jsonb) to authenticated;

create or replace function public.admin_suspend_user(
  p_user_id uuid,
  p_days integer,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.user_suspensions;
begin
  if not public.is_admin(auth.uid()) then
    raise exception 'Apenas administradores podem suspender utilizadores.' using errcode = '42501';
  end if;
  if p_days is null or p_days < 1 or p_days > 90 then
    raise exception 'Duração inválida.' using errcode = 'P0001';
  end if;
  if length(trim(coalesce(p_reason, ''))) < 3 then
    raise exception 'Indique o motivo da suspensão.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.profiles where id = p_user_id) then
    raise exception 'Utilizador não encontrado.' using errcode = 'P0001';
  end if;

  insert into public.user_suspensions (user_id, reason, ends_at, created_by)
  values (p_user_id, trim(p_reason), now() + make_interval(days => p_days), auth.uid())
  returning * into v_row;

  perform public.write_audit(
    'external_ad.user_suspended', 'user_suspensions', v_row.id,
    trim(p_reason), null, to_jsonb(v_row)
  );
  return to_jsonb(v_row);
end;
$$;

grant execute on function public.admin_suspend_user(uuid, integer, text) to authenticated;

create or replace function public.admin_lift_suspension(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.user_suspensions;
  v_before public.user_suspensions;
begin
  if not public.is_admin(auth.uid()) then
    raise exception 'Apenas administradores podem levantar suspensões.' using errcode = '42501';
  end if;

  select * into v_before from public.user_suspensions where id = p_id and status = 'active' for update;
  if v_before.id is null then
    raise exception 'Suspensão não encontrada ou já levantada.' using errcode = 'P0001';
  end if;

  update public.user_suspensions
  set status = 'lifted',
      lifted_by = auth.uid(),
      lifted_at = now()
  where id = p_id
  returning * into v_row;

  perform public.write_audit(
    'external_ad.suspension_lifted', 'user_suspensions', p_id,
    'Suspensão levantada', to_jsonb(v_before), to_jsonb(v_row)
  );
end;
$$;

grant execute on function public.admin_lift_suspension(uuid) to authenticated;

-- Comprovativos -------------------------------------------------------------

drop policy if exists external_ad_proofs_insert on storage.objects;
create policy external_ad_proofs_insert on storage.objects
  for insert to anon, authenticated
  with check (
    bucket_id = 'external-ad-proofs'
    and public.external_request_token_valid(
      nullif(split_part(name, '/', 1), '')::uuid,
      nullif(split_part(name, '/', 2), '')::uuid
    )
  );

drop policy if exists external_ad_proofs_select on storage.objects;
create policy external_ad_proofs_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'external-ad-proofs'
    and public.can_view_external_proof(name)
  );

grant execute on function public.external_request_token_valid(uuid, uuid) to anon, authenticated;
grant execute on function public.can_view_external_proof(text) to authenticated;

-- Privilégios mínimos -------------------------------------------------------

revoke execute on function public.external_manager_eligible(uuid) from public, anon, authenticated;
revoke execute on function public.external_active_suspension(uuid) from public, anon, authenticated;
revoke execute on function public.external_request_token_valid(uuid, uuid) from public;
revoke execute on function public.can_view_external_proof(text) from public, anon;
revoke execute on function public.sync_external_request_from_ad() from public, anon, authenticated;
revoke execute on function public.admin_review_ad(uuid, text, text) from public, anon;
revoke execute on function public.public_external_manager(text) from public;
revoke execute on function public.create_external_ad_request(text, text, text, text, text, text, text, text, text, text, text) from public;
revoke execute on function public.submit_external_ad_payment(uuid, uuid, uuid, text, date, text) from public;
revoke execute on function public.my_external_ads(uuid) from public, anon;
revoke execute on function public.save_external_manager_settings(jsonb) from public, anon;
revoke execute on function public.save_external_payout_method(jsonb) from public, anon;
revoke execute on function public.delete_external_payout_method(uuid) from public, anon;
revoke execute on function public.manager_review_external_payment(uuid, text, text) from public, anon;
revoke execute on function public.admin_external_ads() from public, anon;
revoke execute on function public.admin_review_external_ad(uuid, text, text) from public, anon;
revoke execute on function public.admin_save_external_plan_limits(text, integer, boolean) from public, anon;
revoke execute on function public.admin_validation_settings() from public, anon;
revoke execute on function public.admin_save_validation_settings(jsonb) from public, anon;
revoke execute on function public.admin_suspend_user(uuid, integer, text) from public, anon;
revoke execute on function public.admin_lift_suspension(uuid) from public, anon;
