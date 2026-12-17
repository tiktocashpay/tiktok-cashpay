-- TikTok CashPay — 003 — Operações de servidor (RPC)
-- Idempotentes, com validação de permissões e auditoria das ações sensíveis.

create or replace function public._store_json(p_store_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select to_jsonb(v) from public.v_admin_stores v where v.id = p_store_id;
$$;

create or replace function public._ad_json(p_ad_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select to_jsonb(v) from public.v_ads_full v where v.id = p_ad_id;
$$;

create or replace function public.write_audit(
  p_action text,
  p_entity text,
  p_entity_id uuid,
  p_reason text,
  p_before jsonb,
  p_after jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text;
begin
  select full_name into v_name from public.profiles where id = auth.uid();
  insert into public.audit_logs (actor_id, actor_name, action, entity, entity_id, reason, before, after)
  values (auth.uid(), coalesce(v_name, 'sistema'), p_action, p_entity, p_entity_id, p_reason, p_before, p_after);
end;
$$;

revoke execute on function public._store_json(uuid) from anon, authenticated;
revoke execute on function public._ad_json(uuid) from anon, authenticated;
revoke execute on function public.write_audit(text, text, uuid, text, jsonb, jsonb) from anon, authenticated;

-- Contas bancárias para o fluxo de adesão (público, sem dados sensíveis extra)

create or replace function public.public_join_bank_accounts(p_country text default null, p_currency text default null)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(to_jsonb(b) order by b.is_preferred desc, b.bank_name), '[]'::jsonb)
  from (
    select id, country, bank_name, account_holder, currency, account_number, instructions, is_preferred, status
    from public.platform_bank_accounts
    where status = 'active'
      and (p_country is null or country = p_country)
      and (p_currency is null or currency = p_currency)
  ) b;
$$;

grant execute on function public.public_join_bank_accounts(text, text) to anon, authenticated;

-- Pedido de loja -------------------------------------------------------------

create or replace function public.create_store_request(p_name text, p_description text, p_country text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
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
$$;

grant execute on function public.create_store_request(text, text, text) to authenticated;

create or replace function public.submit_join_proof(
  p_store_id uuid,
  p_reference text,
  p_paid_on date,
  p_proof_path text,
  p_bank_account_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_payment public.store_join_payments;
  v_before jsonb;
begin
  if not public.is_store_member(p_store_id, v_user) then
    raise exception 'Sem permissão para esta loja.' using errcode = '42501';
  end if;
  if length(trim(coalesce(p_reference, ''))) < 4 then
    raise exception 'Indique a referência da transferência.' using errcode = 'P0001';
  end if;
  if p_paid_on is null or p_paid_on > current_date then
    raise exception 'Indique uma data de transferência válida.' using errcode = 'P0001';
  end if;
  if coalesce(p_proof_path, '') = '' then
    raise exception 'Anexe o comprovativo.' using errcode = 'P0001';
  end if;

  select * into v_payment from public.store_join_payments where store_id = p_store_id for update;
  if v_payment.id is null then
    raise exception 'Pedido de adesão não encontrado.' using errcode = 'P0001';
  end if;
  if v_payment.status = 'confirmed' then
    raise exception 'O pagamento já está confirmado.' using errcode = 'P0001';
  end if;

  v_before := jsonb_build_object('status', v_payment.status, 'reference', v_payment.reference);

  update public.store_join_payments
  set reference = trim(p_reference),
      paid_on = p_paid_on,
      proof_path = p_proof_path,
      bank_account_id = p_bank_account_id,
      status = 'proof_submitted',
      review_reason = null
  where id = v_payment.id
  returning * into v_payment;

  update public.stores set status = 'under_review' where id = p_store_id and status in ('payment_pending', 'rejected');

  perform public.write_audit(
    'join_payment.proof_submitted', 'store_join_payments', v_payment.id, trim(p_reference), v_before,
    jsonb_build_object('status', v_payment.status, 'reference', v_payment.reference)
  );

  return to_jsonb(v_payment);
end;
$$;

grant execute on function public.submit_join_proof(uuid, text, date, text, uuid) to authenticated;

-- Loja: atualização, painel, anúncios, vendas, recebimentos ------------------

create or replace function public.store_update(p_store_id uuid, p_name text, p_description text, p_country text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_before jsonb;
begin
  if not public.is_store_member(p_store_id, auth.uid()) then
    raise exception 'Sem permissão para esta loja.' using errcode = '42501';
  end if;
  if length(trim(coalesce(p_name, ''))) < 3 then
    raise exception 'Indique o nome da loja.' using errcode = 'P0001';
  end if;

  select jsonb_build_object('name', name, 'description', description, 'country', country)
  into v_before from public.stores where id = p_store_id;

  update public.stores
  set name = trim(p_name), description = trim(p_description), country = p_country
  where id = p_store_id;

  perform public.write_audit('store.updated', 'stores', p_store_id, null, v_before,
    jsonb_build_object('name', p_name, 'description', p_description, 'country', p_country));

  return public._store_json(p_store_id);
end;
$$;

grant execute on function public.store_update(uuid, text, text, text) to authenticated;

create or replace function public.store_dashboard(p_store_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_store public.stores;
  v_result jsonb;
begin
  if not public.is_store_member(p_store_id, auth.uid()) then
    raise exception 'Sem permissão para esta loja.' using errcode = '42501';
  end if;
  select * into v_store from public.stores where id = p_store_id;
  if v_store.id is null then
    raise exception 'Loja não encontrada.' using errcode = 'P0001';
  end if;

  select jsonb_build_object(
    'store', public._store_json(p_store_id),
    'ads_active', (select count(*) from public.ads where store_id = p_store_id and status = 'active'),
    'ads_pending', (select count(*) from public.ads where store_id = p_store_id and status in ('submitted', 'under_review')),
    'sales_confirmed', (select count(*) from public.store_sales where store_id = p_store_id and status = 'confirmed'),
    'sales_total', (select coalesce(sum(amount), 0) from public.store_sales where store_id = p_store_id and status = 'confirmed'),
    'currency', (select coalesce(max(currency), 'AOA') from public.store_sales where store_id = p_store_id),
    'payout_status', (select status from public.store_payout_accounts where store_id = p_store_id)
  ) into v_result;

  return v_result;
end;
$$;

grant execute on function public.store_dashboard(uuid) to authenticated;

create or replace function public.store_ads(p_store_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_store_member(p_store_id, auth.uid()) then
    raise exception 'Sem permissão para esta loja.' using errcode = '42501';
  end if;
  return coalesce(
    (select jsonb_agg(to_jsonb(v) order by v.created_at desc) from public.v_ads_full v where v.store_id = p_store_id),
    '[]'::jsonb
  );
end;
$$;

grant execute on function public.store_ads(uuid) to authenticated;

create or replace function public.store_create_ad(
  p_store_id uuid,
  p_title text,
  p_description text,
  p_video_url text,
  p_category text,
  p_price numeric,
  p_currency text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_store public.stores;
  v_ad public.ads;
begin
  if not public.is_store_member(p_store_id, auth.uid()) then
    raise exception 'Sem permissão para esta loja.' using errcode = '42501';
  end if;
  select * into v_store from public.stores where id = p_store_id;
  if v_store.status <> 'active' then
    raise exception 'A loja precisa de estar ativa para criar anúncios.' using errcode = 'P0001';
  end if;
  if length(trim(coalesce(p_title, ''))) < 4 then
    raise exception 'Indique um título com pelo menos 4 caracteres.' using errcode = 'P0001';
  end if;
  if length(trim(coalesce(p_description, ''))) < 15 then
    raise exception 'Descreva a oferta com pelo menos 15 caracteres.' using errcode = 'P0001';
  end if;
  if p_video_url !~* '^https?://' then
    raise exception 'Link de vídeo inválido.' using errcode = 'P0001';
  end if;
  if coalesce(p_price, 0) < 0 then
    raise exception 'Preço inválido.' using errcode = 'P0001';
  end if;

  insert into public.ads (store_id, title, description, video_url, category, price, currency, status)
  values (p_store_id, trim(p_title), trim(p_description), trim(p_video_url), p_category, coalesce(p_price, 0), p_currency, 'draft')
  returning * into v_ad;

  perform public.write_audit('ad.created', 'ads', v_ad.id, null, null,
    jsonb_build_object('status', v_ad.status, 'title', v_ad.title));

  return public._ad_json(v_ad.id);
end;
$$;

grant execute on function public.store_create_ad(uuid, text, text, text, text, numeric, text) to authenticated;

create or replace function public.store_update_ad(
  p_ad_id uuid,
  p_title text,
  p_description text,
  p_video_url text,
  p_category text,
  p_price numeric,
  p_currency text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ad public.ads;
begin
  select * into v_ad from public.ads where id = p_ad_id;
  if v_ad.id is null then
    raise exception 'Anúncio não encontrado.' using errcode = 'P0001';
  end if;
  if not public.is_store_member(v_ad.store_id, auth.uid()) then
    raise exception 'Sem permissão para este anúncio.' using errcode = '42501';
  end if;
  if v_ad.status not in ('draft', 'rejected', 'paused', 'approved') then
    raise exception 'Pause ou aguarde a revisão antes de editar.' using errcode = 'P0001';
  end if;
  if p_video_url !~* '^https?://' then
    raise exception 'Link de vídeo inválido.' using errcode = 'P0001';
  end if;

  update public.ads
  set title = trim(p_title), description = trim(p_description), video_url = trim(p_video_url),
      category = p_category, price = coalesce(p_price, 0), currency = p_currency, rejection_reason = null
  where id = p_ad_id
  returning * into v_ad;

  perform public.write_audit('ad.updated', 'ads', p_ad_id, null, null, jsonb_build_object('status', v_ad.status));
  return public._ad_json(p_ad_id);
end;
$$;

grant execute on function public.store_update_ad(uuid, text, text, text, text, numeric, text) to authenticated;

create or replace function public.store_submit_ad(p_ad_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ad public.ads;
begin
  select * into v_ad from public.ads where id = p_ad_id for update;
  if v_ad.id is null then
    raise exception 'Anúncio não encontrado.' using errcode = 'P0001';
  end if;
  if not public.is_store_member(v_ad.store_id, auth.uid()) then
    raise exception 'Sem permissão para este anúncio.' using errcode = '42501';
  end if;
  if v_ad.status not in ('draft', 'rejected') then
    raise exception 'Este anúncio não pode ser submetido no estado atual.' using errcode = 'P0001';
  end if;

  update public.ads
  set status = 'submitted', submitted_at = now(), rejection_reason = null
  where id = p_ad_id;

  perform public.write_audit('ad.submitted', 'ads', p_ad_id, null, jsonb_build_object('status', v_ad.status),
    jsonb_build_object('status', 'submitted'));
  return public._ad_json(p_ad_id);
end;
$$;

grant execute on function public.store_submit_ad(uuid) to authenticated;

create or replace function public.store_set_ad_status(p_ad_id uuid, p_status text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ad public.ads;
  v_status public.ad_status;
begin
  select * into v_ad from public.ads where id = p_ad_id for update;
  if v_ad.id is null then
    raise exception 'Anúncio não encontrado.' using errcode = 'P0001';
  end if;
  if not public.is_store_member(v_ad.store_id, auth.uid()) then
    raise exception 'Sem permissão para este anúncio.' using errcode = '42501';
  end if;

  begin
    v_status := p_status::public.ad_status;
  exception when invalid_text_representation then
    raise exception 'Estado inválido.' using errcode = 'P0001';
  end;

  if v_status not in ('paused', 'active', 'archived', 'draft') then
    raise exception 'Transição não permitida.' using errcode = 'P0001';
  end if;
  if v_status = 'active' and v_ad.status not in ('approved', 'paused') then
    raise exception 'Só anúncios aprovados podem ser ativados.' using errcode = 'P0001';
  end if;
  if v_status = 'paused' and v_ad.status <> 'active' then
    raise exception 'Apenas anúncios ativos podem ser pausados.' using errcode = 'P0001';
  end if;
  if v_status = 'archived' and v_ad.status not in ('active', 'paused', 'rejected', 'approved', 'draft') then
    raise exception 'Transição não permitida.' using errcode = 'P0001';
  end if;

  update public.ads set status = v_status where id = p_ad_id;

  perform public.write_audit('ad.' || v_status, 'ads', p_ad_id, null,
    jsonb_build_object('status', v_ad.status), jsonb_build_object('status', v_status));
  return public._ad_json(p_ad_id);
end;
$$;

grant execute on function public.store_set_ad_status(uuid, text) to authenticated;

create or replace function public.store_create_sale(
  p_store_id uuid,
  p_ad_id uuid,
  p_buyer_name text,
  p_buyer_contact text,
  p_amount numeric,
  p_currency text,
  p_note text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sale public.store_sales;
begin
  if not public.is_store_member(p_store_id, auth.uid()) then
    raise exception 'Sem permissão para esta loja.' using errcode = '42501';
  end if;
  if length(trim(coalesce(p_buyer_name, ''))) < 2 then
    raise exception 'Indique o nome do cliente.' using errcode = 'P0001';
  end if;
  if coalesce(p_amount, 0) <= 0 then
    raise exception 'Indique um valor válido.' using errcode = 'P0001';
  end if;
  if p_ad_id is not null and not exists (select 1 from public.ads where id = p_ad_id and store_id = p_store_id) then
    raise exception 'O anúncio não pertence a esta loja.' using errcode = 'P0001';
  end if;

  insert into public.store_sales (store_id, ad_id, buyer_name, buyer_contact, amount, currency, status, note)
  values (p_store_id, p_ad_id, trim(p_buyer_name), coalesce(p_buyer_contact, ''), p_amount, p_currency, 'created', nullif(trim(coalesce(p_note, '')), ''))
  returning * into v_sale;

  perform public.write_audit('sale.created', 'store_sales', v_sale.id, null, null,
    jsonb_build_object('amount', v_sale.amount, 'currency', v_sale.currency));
  return to_jsonb(v_sale);
end;
$$;

grant execute on function public.store_create_sale(uuid, uuid, text, text, numeric, text, text) to authenticated;

create or replace function public.store_set_sale_status(p_sale_id uuid, p_status text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sale public.store_sales;
  v_status public.sale_status;
  v_before_status public.sale_status;
  v_allowed boolean;
begin
  select * into v_sale from public.store_sales where id = p_sale_id for update;
  if v_sale.id is null then
    raise exception 'Venda não encontrada.' using errcode = 'P0001';
  end if;
  if not public.is_store_member(v_sale.store_id, auth.uid()) then
    raise exception 'Sem permissão para esta venda.' using errcode = '42501';
  end if;

  begin
    v_status := p_status::public.sale_status;
  exception when invalid_text_representation then
    raise exception 'Estado inválido.' using errcode = 'P0001';
  end;

  v_allowed := case v_sale.status
    when 'created' then v_status in ('awaiting_payment', 'cancelled', 'disputed')
    when 'awaiting_payment' then v_status in ('payment_reported', 'cancelled', 'disputed')
    when 'payment_reported' then v_status in ('confirmed', 'disputed', 'cancelled')
    when 'confirmed' then v_status = 'disputed'
    when 'disputed' then v_status in ('confirmed', 'cancelled')
    else false
  end;

  if not v_allowed then
    raise exception 'Transição de estado inválida para esta venda.' using errcode = 'P0001';
  end if;

  v_before_status := v_sale.status;
  update public.store_sales set status = v_status where id = p_sale_id returning * into v_sale;
  perform public.write_audit('sale.status_updated', 'store_sales', p_sale_id, null,
    jsonb_build_object('status', v_before_status), jsonb_build_object('status', v_status));
  return to_jsonb(v_sale);
end;
$$;

grant execute on function public.store_set_sale_status(uuid, text) to authenticated;

create or replace function public.store_submit_payout_account(
  p_store_id uuid,
  p_bank_name text,
  p_account_holder text,
  p_country text,
  p_currency text,
  p_account_number text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_account public.store_payout_accounts;
  v_before jsonb;
begin
  if not public.is_store_member(p_store_id, auth.uid()) then
    raise exception 'Sem permissão para esta loja.' using errcode = '42501';
  end if;
  if length(regexp_replace(coalesce(p_account_number, ''), '\s', '', 'g')) < 8 then
    raise exception 'Indique um IBAN ou número de conta válido.' using errcode = 'P0001';
  end if;

  select jsonb_build_object('status', status, 'account_number', account_number)
  into v_before from public.store_payout_accounts where store_id = p_store_id;

  insert into public.store_payout_accounts
    (store_id, bank_name, account_holder, country, currency, account_number, status)
  values (p_store_id, trim(p_bank_name), trim(p_account_holder), p_country, p_currency, trim(p_account_number), 'submitted')
  on conflict (store_id) do update
    set bank_name = excluded.bank_name,
        account_holder = excluded.account_holder,
        country = excluded.country,
        currency = excluded.currency,
        account_number = excluded.account_number,
        status = 'submitted',
        review_reason = null
  returning * into v_account;

  perform public.write_audit('payout_account.submitted', 'store_payout_accounts', v_account.id, null, v_before,
    jsonb_build_object('status', 'submitted'));
  return to_jsonb(v_account);
end;
$$;

grant execute on function public.store_submit_payout_account(uuid, text, text, text, text, text) to authenticated;

create or replace function public.store_metrics(p_store_id uuid)
returns table (
  ad_id uuid,
  ad_title text,
  status public.ad_status,
  impressions bigint,
  starts bigint,
  completions bigint,
  abandonments bigint,
  complaints bigint,
  avg_watched_seconds numeric
)
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_store_member(p_store_id, auth.uid()) then
    raise exception 'Sem permissão para esta loja.' using errcode = '42501';
  end if;
  return query
  select a.id, a.title, a.status,
         coalesce(m.impressions, 0), coalesce(m.starts, 0), coalesce(m.completions, 0),
         coalesce(m.abandonments, 0), coalesce(m.complaints, 0), coalesce(m.avg_watched_seconds, 0)
  from public.ads a
  left join public.ad_metrics m on m.ad_id = a.id
  where a.store_id = p_store_id
  order by coalesce(m.impressions, 0) desc, a.created_at desc;
end;
$$;

grant execute on function public.store_metrics(uuid) to authenticated;

create or replace function public.store_ad_reviews(p_store_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_store_member(p_store_id, auth.uid()) then
    raise exception 'Sem permissão para esta loja.' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', r.id, 'ad_id', r.ad_id, 'ad_title', a.title,
      'reviewer_name', r.reviewer_name, 'decision', r.decision,
      'reason', r.reason, 'created_at', r.created_at
    ) order by r.created_at desc)
    from public.ad_reviews r
    join public.ads a on a.id = r.ad_id
    where a.store_id = p_store_id
  ), '[]'::jsonb);
end;
$$;

grant execute on function public.store_ad_reviews(uuid) to authenticated;
