-- 113: modelo único empresa -> cofres -> participantes/parceiros.
-- O anunciante paga à empresa; a receita é repartida em imposto,
-- participantes e lucro. A loja é parceira e recebe comissão no seu lucro.

alter table public.finance_settings
  add column if not exists company_model_enabled boolean not null default true,
  add column if not exists company_vault_tax_pct numeric(5, 2) not null default 20
    check (company_vault_tax_pct between 0 and 100),
  add column if not exists company_vault_participants_pct numeric(5, 2) not null default 60
    check (company_vault_participants_pct between 0 and 100),
  add column if not exists company_vault_profit_pct numeric(5, 2) not null default 20
    check (company_vault_profit_pct between 0 and 100),
  add column if not exists store_partner_commission_pct numeric(5, 2) not null default 10
    check (store_partner_commission_pct between 0 and 100),
  add column if not exists task_share_reward_usd numeric(14, 4) not null default 0.12
    check (task_share_reward_usd >= 0),
  add column if not exists task_publish_reward_usd numeric(14, 4) not null default 0.15
    check (task_publish_reward_usd >= 0),
  add column if not exists free_entry_enabled boolean not null default true,
  add column if not exists weekly_cycle_days integer not null default 7
    check (weekly_cycle_days between 1 and 31),
  add column if not exists monthly_cycle_days integer not null default 30
    check (monthly_cycle_days between 1 and 90),
  add column if not exists declaration_fee_stages jsonb not null default '[15,10,5]'::jsonb;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'finance_settings_company_vault_split_check'
  ) then
    alter table public.finance_settings
      add constraint finance_settings_company_vault_split_check
      check (round(company_vault_tax_pct + company_vault_participants_pct + company_vault_profit_pct, 2) = 100);
  end if;
end
$$;

alter table public.ads
  add column if not exists task_type text not null default 'view'
    check (task_type in ('view', 'share', 'publish')),
  add column if not exists task_reward_usd numeric(14, 4)
    check (task_reward_usd is null or task_reward_usd >= 0);

create table if not exists public.ad_task_submissions (
  id uuid primary key default gen_random_uuid(),
  ad_id uuid not null references public.ads (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  task_type text not null check (task_type in ('share', 'publish')),
  proof_path text not null,
  note text not null default '',
  reward_usd numeric(14, 4) not null default 0 check (reward_usd >= 0),
  status text not null default 'submitted' check (status in ('submitted', 'approved', 'rejected')),
  review_reason text,
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists ad_task_submissions_status_idx
  on public.ad_task_submissions (status, created_at desc);
create index if not exists ad_task_submissions_user_idx
  on public.ad_task_submissions (user_id, created_at desc);

alter table public.ad_task_submissions enable row level security;

drop policy if exists ad_task_submissions_select_own on public.ad_task_submissions;
create policy ad_task_submissions_select_own on public.ad_task_submissions
  for select to authenticated
  using (user_id = auth.uid() or public.can_finance(auth.uid()));

revoke insert, update, delete on public.ad_task_submissions from anon, authenticated;
grant select on public.ad_task_submissions to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'task-proofs', 'task-proofs', false, 5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists task_proofs_read on storage.objects;
create policy task_proofs_read on storage.objects
  for select to authenticated
  using (bucket_id = 'task-proofs' and (owner = auth.uid() or public.can_finance(auth.uid())));

drop policy if exists task_proofs_insert on storage.objects;
create policy task_proofs_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'task-proofs' and (storage.foldername(name))[1] = auth.uid()::text);

-- Contas da empresa por moeda ------------------------------------------------

insert into public.financial_accounts (code, name, kind, currency)
select v.code, v.name, v.kind, c.currency
from (values
  ('company_clearing', 'Entrada de anunciantes', 'clearing'),
  ('company_tax', 'Cofre de imposto', 'vault'),
  ('company_participants', 'Cofre de participantes', 'vault'),
  ('company_profit', 'Cofre de lucro', 'vault')
) as v(code, name, kind)
cross join (select distinct currency from public.financial_accounts) as c(currency)
on conflict (code, currency) do nothing;

create or replace function public._company_account_id(p_code text, p_currency text)
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select id from public.financial_accounts
  where code = p_code and currency = p_currency and is_active
  limit 1;
$$;

revoke all on function public._company_account_id(text, text) from public;

create or replace function public._company_vault_balance(p_code text, p_currency text)
returns numeric
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(sum(case when e.direction = 'credit' then e.amount else -e.amount end), 0)
  from public.financial_ledger_entries e
  join public.financial_accounts a on a.id = e.account_id
  where a.code = p_code and a.currency = p_currency;
$$;

revoke all on function public._company_vault_balance(text, text) from public;

create or replace function public._post_company_split(
  p_amount numeric,
  p_currency text,
  p_reference_type text,
  p_reference_id uuid,
  p_description text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_settings public.finance_settings;
  v_tax numeric;
  v_participants numeric;
  v_profit numeric;
begin
  if p_amount is null or p_amount <= 0 then
    raise exception 'Valor inválido para repartir.' using errcode = 'P0001';
  end if;
  select * into v_settings from public.finance_settings where id = 1;
  v_tax := round(p_amount * v_settings.company_vault_tax_pct / 100, 2);
  v_participants := round(p_amount * v_settings.company_vault_participants_pct / 100, 2);
  v_profit := round(p_amount - v_tax - v_participants, 2);

  if v_tax > 0 then
    perform public._post_financial_transaction(
      'company_revenue', p_reference_type, p_reference_id,
      p_description || ' · imposto', p_currency,
      p_reference_type || ':' || p_reference_id::text || ':company_tax',
      'company_clearing', 'company_tax', v_tax
    );
  end if;
  if v_participants > 0 then
    perform public._post_financial_transaction(
      'company_revenue', p_reference_type, p_reference_id,
      p_description || ' · participantes', p_currency,
      p_reference_type || ':' || p_reference_id::text || ':company_participants',
      'company_clearing', 'company_participants', v_participants
    );
  end if;
  if v_profit > 0 then
    perform public._post_financial_transaction(
      'company_revenue', p_reference_type, p_reference_id,
      p_description || ' · lucro', p_currency,
      p_reference_type || ':' || p_reference_id::text || ':company_profit',
      'company_clearing', 'company_profit', v_profit
    );
  end if;
end;
$$;

revoke all on function public._post_company_split(numeric, text, text, uuid, text) from public;

create or replace function public._pay_company_participant(
  p_amount numeric,
  p_currency text,
  p_reference_type text,
  p_reference_id uuid,
  p_description text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_balance numeric;
begin
  if p_amount is null or p_amount <= 0 then
    return;
  end if;
  v_balance := public._company_vault_balance('company_participants', p_currency);
  if v_balance < p_amount then
    raise exception 'Cofre de participantes insuficiente (%. %).', v_balance, p_currency using errcode = 'P0001';
  end if;
  perform public._post_financial_transaction(
    'user_earning', p_reference_type, p_reference_id,
    p_description, p_currency,
    p_reference_type || ':' || p_reference_id::text || ':participant_payment',
    'company_participants', 'user_wallet_liability', p_amount
  );
end;
$$;

revoke all on function public._pay_company_participant(numeric, text, text, uuid, text) from public;

create or replace function public.public_company_bank_account(p_country text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select to_jsonb(b)
  from (
    select id, country, bank_name, account_holder, currency, account_number, instructions, updated_at
    from public.platform_bank_accounts
    where status = 'active'
      and (p_country is null or country = p_country)
    order by is_preferred desc, created_at asc
    limit 1
  ) b;
$$;

revoke all on function public.public_company_bank_account(text) from public;
grant execute on function public.public_company_bank_account(text) to anon, authenticated;

create or replace function public.company_vault_summary()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'kind', v.kind,
    'currency', v.currency,
    'balance', v.balance
  ) order by v.currency, v.kind), '[]'::jsonb)
  from (
    select case a.code
             when 'company_tax' then 'tax'
             when 'company_participants' then 'participants'
             else 'profit'
           end as kind,
           a.currency,
           coalesce(sum(case when e.direction = 'credit' then e.amount else -e.amount end), 0) as balance
    from public.financial_accounts a
    left join public.financial_ledger_entries e on e.account_id = a.id
    where a.code in ('company_tax', 'company_participants', 'company_profit')
    group by a.code, a.currency
  ) v;
$$;

revoke all on function public.company_vault_summary() from public, anon;
grant execute on function public.company_vault_summary() to authenticated;

create or replace function public.admin_company_model_settings()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'company_model_enabled', fs.company_model_enabled,
    'company_vault_tax_pct', fs.company_vault_tax_pct,
    'company_vault_participants_pct', fs.company_vault_participants_pct,
    'company_vault_profit_pct', fs.company_vault_profit_pct,
    'store_partner_commission_pct', fs.store_partner_commission_pct,
    'task_share_reward_usd', fs.task_share_reward_usd,
    'task_publish_reward_usd', fs.task_publish_reward_usd,
    'free_entry_enabled', fs.free_entry_enabled,
    'weekly_cycle_days', fs.weekly_cycle_days,
    'monthly_cycle_days', fs.monthly_cycle_days,
    'declaration_fee_stages', fs.declaration_fee_stages,
    'updated_at', fs.updated_at
  )
  from public.finance_settings fs
  where fs.id = 1;
$$;

revoke all on function public.admin_company_model_settings() from public, anon;
grant execute on function public.admin_company_model_settings() to authenticated;

create or replace function public.admin_update_company_model_settings(
  p_enabled boolean,
  p_tax_pct numeric,
  p_participants_pct numeric,
  p_profit_pct numeric,
  p_partner_pct numeric,
  p_share_reward_usd numeric,
  p_publish_reward_usd numeric,
  p_free_entry boolean,
  p_weekly_days integer,
  p_monthly_days integer,
  p_fee_stages jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_before public.finance_settings;
  v_after public.finance_settings;
begin
  if not public.can_finance(auth.uid()) then
    raise exception 'Sem permissão financeira.' using errcode = '42501';
  end if;
  if p_tax_pct is null or p_participants_pct is null or p_profit_pct is null
     or p_tax_pct < 0 or p_participants_pct < 0 or p_profit_pct < 0
     or round(p_tax_pct + p_participants_pct + p_profit_pct, 2) <> 100 then
    raise exception 'Os cofres imposto, participantes e lucro têm de somar 100%%.' using errcode = 'P0001';
  end if;
  if p_partner_pct is null or p_partner_pct < 0 or p_partner_pct > 100 then
    raise exception 'Comissão de parceiro inválida.' using errcode = 'P0001';
  end if;
  if p_share_reward_usd is null or p_share_reward_usd < 0
     or p_publish_reward_usd is null or p_publish_reward_usd < 0 then
    raise exception 'Recompensas inválidas.' using errcode = 'P0001';
  end if;
  if p_weekly_days is null or p_weekly_days < 1 or p_weekly_days > 31
     or p_monthly_days is null or p_monthly_days < 1 or p_monthly_days > 90 then
    raise exception 'Ciclos inválidos.' using errcode = 'P0001';
  end if;
  if p_fee_stages is null or jsonb_typeof(p_fee_stages) <> 'array'
     or jsonb_array_length(p_fee_stages) = 0 then
    raise exception 'Indique as etapas da taxa de declaração.' using errcode = 'P0001';
  end if;

  select * into v_before from public.finance_settings where id = 1 for update;
  update public.finance_settings
  set company_model_enabled = coalesce(p_enabled, true),
      company_vault_tax_pct = p_tax_pct,
      company_vault_participants_pct = p_participants_pct,
      company_vault_profit_pct = p_profit_pct,
      store_partner_commission_pct = p_partner_pct,
      task_share_reward_usd = p_share_reward_usd,
      task_publish_reward_usd = p_publish_reward_usd,
      free_entry_enabled = coalesce(p_free_entry, true),
      weekly_cycle_days = p_weekly_days,
      monthly_cycle_days = p_monthly_days,
      declaration_fee_stages = p_fee_stages,
      updated_at = now()
  where id = 1
  returning * into v_after;

  perform public.write_audit(
    'finance.company_model_settings', 'finance_settings', null,
    'Modelo empresa/cofres atualizado', to_jsonb(v_before), to_jsonb(v_after)
  );
  return public.admin_company_model_settings();
end;
$$;

revoke all on function public.admin_update_company_model_settings(boolean, numeric, numeric, numeric, numeric, numeric, numeric, boolean, integer, integer, jsonb) from public, anon;
grant execute on function public.admin_update_company_model_settings(boolean, numeric, numeric, numeric, numeric, numeric, numeric, boolean, integer, integer, jsonb) to authenticated;

notify pgrst, 'reload schema';

-- A tarefa faz parte do anúncio devolvido ao participante.
create or replace function public._ad_json(p_ad_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select to_jsonb(v) || jsonb_build_object(
    'task_type', a.task_type,
    'task_reward_usd', a.task_reward_usd
  )
  from public.v_ads_full v
  join public.ads a on a.id = v.id
  where v.id = p_ad_id;
$$;

revoke execute on function public._ad_json(uuid) from anon, authenticated;

-- Compra de pacote: no modelo empresa, o comprovativo vai para a conta da empresa.
create or replace function public.purchase_package_v2(
  p_store_id uuid,
  p_package_id uuid,
  p_reference text,
  p_paid_on date,
  p_proof_path text,
  p_ad_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_store public.stores;
  v_package public.ad_packages;
  v_offer public.store_package_offers;
  v_account public.store_payout_accounts;
  v_company public.platform_bank_accounts;
  v_ad public.ads;
  v_purchase public.package_purchases;
  v_profile public.profiles;
  v_settings public.finance_settings;
  v_proof_path text := trim(coalesce(p_proof_path, ''));
  v_bank_name text;
  v_account_holder text;
  v_account_number text;
begin
  if v_user is null then
    raise exception 'Sessão necessária.' using errcode = '42501';
  end if;
  select * into v_settings from public.finance_settings where id = 1;
  select * into v_store from public.stores where id = p_store_id and status = 'active';
  if v_store.id is null then
    raise exception 'Loja indisponível.' using errcode = 'P0001';
  end if;
  if public.is_store_member(p_store_id, v_user) then
    raise exception 'Não pode comprar pacotes da sua própria loja.' using errcode = 'P0001';
  end if;
  select * into v_package from public.ad_packages where id = p_package_id and is_active;
  if v_package.id is null then
    raise exception 'Pacote indisponível.' using errcode = 'P0001';
  end if;
  select * into v_offer
  from public.store_package_offers
  where store_id = p_store_id and package_id = p_package_id and is_active;
  if v_offer.store_id is null then
    raise exception 'Esta loja não está a revender o pacote.' using errcode = 'P0001';
  end if;

  if coalesce(v_settings.company_model_enabled, true) then
    select * into v_company
    from public.platform_bank_accounts
    where status = 'active' and country = v_store.country
    order by is_preferred desc, created_at asc
    limit 1;
    if v_company.id is null then
      select * into v_company
      from public.platform_bank_accounts
      where status = 'active'
      order by is_preferred desc, created_at asc
      limit 1;
    end if;
    if v_company.id is null then
      raise exception 'A empresa ainda não tem conta de recebimento ativa.' using errcode = 'P0001';
    end if;
    v_bank_name := v_company.bank_name;
    v_account_holder := v_company.account_holder;
    v_account_number := v_company.account_number;
  else
    select * into v_account
    from public.store_payout_accounts
    where store_id = p_store_id and status = 'verified';
    if v_account.id is null then
      raise exception 'A loja ainda não tem conta de recebimento verificada.' using errcode = 'P0001';
    end if;
    v_bank_name := v_account.bank_name;
    v_account_holder := v_account.account_holder;
    v_account_number := v_account.account_number;
  end if;

  if p_ad_id is not null then
    select * into v_ad from public.ads where id = p_ad_id;
    if v_ad.id is null or not public.is_store_member(v_ad.store_id, v_user) then
      raise exception 'O anúncio escolhido não pertence à sua loja.' using errcode = 'P0001';
    end if;
  end if;
  if length(trim(coalesce(p_reference, ''))) < 4 then
    raise exception 'Indique a referência da transferência.' using errcode = 'P0001';
  end if;
  if p_paid_on is null or p_paid_on > current_date then
    raise exception 'Indique uma data de transferência válida.' using errcode = 'P0001';
  end if;
  if v_proof_path = '' then
    raise exception 'Anexe o comprovativo.' using errcode = 'P0001';
  end if;
  if split_part(v_proof_path, '/', 1) <> v_user::text then
    raise exception 'O comprovativo não pertence ao comprador.' using errcode = 'P0001';
  end if;
  if not exists (
    select 1 from storage.objects o
    where o.bucket_id = 'package-proofs' and o.name = v_proof_path
  ) then
    raise exception 'O comprovativo não foi encontrado no armazenamento.' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.package_purchases
    where buyer_id = v_user
      and package_id = p_package_id
      and status in ('requested', 'proof_submitted', 'confirmed')
      and created_at > now() - interval '30 days'
  ) then
    raise exception 'Já utilizou este pacote nos últimos 30 dias. Escolha outro pacote de anúncios disponível.' using errcode = 'P0001';
  end if;

  select * into v_profile from public.profiles where id = v_user;

  insert into public.package_purchases
    (buyer_id, store_id, package_id, ad_id, buyer_name, store_name, store_slug,
     package_name, package_code, amount, currency, status, reference, paid_on,
     proof_path, payment_bank_name, payment_account_holder, payment_account_number,
     views_total, views_daily, duration_days, commission_pct)
  values
    (v_user, p_store_id, p_package_id, p_ad_id, coalesce(v_profile.full_name, ''),
     v_store.name, v_store.slug, v_package.name, v_package.code,
     v_offer.resale_amount, v_offer.currency, 'proof_submitted',
     trim(p_reference), p_paid_on, v_proof_path, v_bank_name,
     v_account_holder, v_account_number, v_package.total_views,
     v_package.daily_views, v_package.duration_days, coalesce(v_offer.commission_pct, 0))
  returning * into v_purchase;

  perform public.write_audit(
    'package.purchase_submitted', 'package_purchases', v_purchase.id,
    trim(p_reference), null, to_jsonb(v_purchase)
  );
  return to_jsonb(v_purchase);
end;
$$;

grant execute on function public.purchase_package_v2(uuid, uuid, text, date, text, uuid) to authenticated;

create or replace function public.review_package_purchase(
  p_purchase_id uuid,
  p_decision text,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_purchase public.package_purchases;
  v_offer public.store_package_offers;
  v_owner public.profiles;
  v_settings public.finance_settings;
  v_earning numeric(14, 2);
  v_earning_usd numeric(14, 2);
  v_earning_id uuid;
  v_store_share numeric(14, 2);
  v_platform_share numeric(14, 2);
  v_tax numeric(14, 2);
  v_participants numeric(14, 2);
  v_profit numeric(14, 2);
  v_partner numeric(14, 2);
  v_revenue_id uuid;
  v_obligation_id uuid;
  v_before jsonb;
begin
  if p_decision not in ('confirmed', 'rejected') then
    raise exception 'Decisão inválida.' using errcode = 'P0001';
  end if;
  select * into v_purchase from public.package_purchases where id = p_purchase_id for update;
  if v_purchase.id is null then
    raise exception 'Compra não encontrada.' using errcode = 'P0001';
  end if;
  if not (public.is_store_member(v_purchase.store_id, auth.uid()) or public.can_finance(auth.uid())) then
    raise exception 'Sem permissão para validar esta compra.' using errcode = '42501';
  end if;
  if v_purchase.buyer_id = auth.uid() then
    raise exception 'Não pode validar a sua própria compra.' using errcode = 'P0001';
  end if;
  if v_purchase.status not in ('requested', 'proof_submitted') then
    raise exception 'Esta compra já foi decidida.' using errcode = 'P0001';
  end if;
  if p_decision = 'confirmed' then
    if v_purchase.status <> 'proof_submitted' then
      raise exception 'A compra ainda não tem comprovativo submetido.' using errcode = 'P0001';
    end if;
    if v_purchase.proof_path is null then
      raise exception 'O comprovativo não está disponível para validação.' using errcode = 'P0001';
    end if;
    if v_purchase.proof_path not like 'purged:%' and not exists (
      select 1 from storage.objects o
      where o.bucket_id = 'package-proofs' and o.name = v_purchase.proof_path
    ) then
      raise exception 'O comprovativo não foi encontrado no armazenamento.' using errcode = 'P0001';
    end if;
  end if;
  if p_decision = 'rejected' and length(trim(coalesce(p_reason, ''))) < 3 then
    raise exception 'Indique o motivo da rejeição.' using errcode = 'P0001';
  end if;

  v_before := to_jsonb(v_purchase);
  select * into v_settings from public.finance_settings where id = 1;

  update public.package_purchases
  set status = p_decision,
      review_reason = case when p_decision = 'rejected' then trim(p_reason) else null end,
      reviewed_by = auth.uid(),
      reviewed_at = now(),
      views_remaining = case when p_decision = 'confirmed' then views_total else views_remaining end,
      starts_at = case when p_decision = 'confirmed' then now() else starts_at end,
      expires_at = case
        when p_decision = 'confirmed' then now() + make_interval(days => duration_days)
        else expires_at
      end
  where id = p_purchase_id
  returning * into v_purchase;

  if p_decision = 'confirmed' and coalesce(v_settings.company_model_enabled, true) then
    v_tax := round(v_purchase.amount * v_settings.company_vault_tax_pct / 100, 2);
    v_participants := round(v_purchase.amount * v_settings.company_vault_participants_pct / 100, 2);
    v_profit := round(v_purchase.amount - v_tax - v_participants, 2);
    v_partner := least(v_profit, round(v_purchase.amount * v_settings.store_partner_commission_pct / 100, 2));
    v_profit := round(v_profit - v_partner, 2);

    if v_tax > 0 then
      perform public._post_financial_transaction(
        'company_revenue', 'package_purchases', v_purchase.id,
        'Pacote ' || v_purchase.package_name || ' · imposto', v_purchase.currency,
        'package_purchase:' || v_purchase.id::text || ':company_tax',
        'company_clearing', 'company_tax', v_tax
      );
    end if;
    if v_participants > 0 then
      perform public._post_financial_transaction(
        'company_revenue', 'package_purchases', v_purchase.id,
        'Pacote ' || v_purchase.package_name || ' · participantes', v_purchase.currency,
        'package_purchase:' || v_purchase.id::text || ':company_participants',
        'company_clearing', 'company_participants', v_participants
      );
    end if;
    if v_profit > 0 then
      perform public._post_financial_transaction(
        'company_revenue', 'package_purchases', v_purchase.id,
        'Pacote ' || v_purchase.package_name || ' · lucro', v_purchase.currency,
        'package_purchase:' || v_purchase.id::text || ':company_profit',
        'company_clearing', 'company_profit', v_profit
      );
    end if;
    if v_partner > 0 then
      perform public._post_store_vault_entry(
        v_purchase.store_id, 'profit', 'credit', v_partner, v_purchase.currency,
        'partner_commission', v_purchase.id,
        'Comissão de parceiro na venda do pacote ' || v_purchase.package_name,
        auth.uid()
      );
    end if;

    insert into public.company_revenues
      (company_name, amount, currency, amount_usd, reference, received_on, notes, created_by, source_type, source_id)
    values
      (v_purchase.store_name, v_purchase.amount, v_purchase.currency,
       round(public._amount_to_usd(v_purchase.amount, v_purchase.currency), 2),
       v_purchase.reference, current_date,
       'Receita de pacote repartida em imposto, participantes e lucro; comissão de parceiro creditada à loja.',
       auth.uid(), 'package_purchase', v_purchase.id)
    returning id into v_revenue_id;

    perform public.write_audit(
      'finance.package_company_split', 'company_revenues', v_revenue_id,
      'Repartição da receita do pacote', null,
      jsonb_build_object(
        'purchase_id', v_purchase.id,
        'store_id', v_purchase.store_id,
        'tax', v_tax,
        'participants', v_participants,
        'profit', v_profit,
        'partner_commission', v_partner,
        'currency', v_purchase.currency
      )
    );
  elsif p_decision = 'confirmed' then
    select * into v_offer
    from public.store_package_offers
    where store_id = v_purchase.store_id and package_id = v_purchase.package_id;

    select p.* into v_owner
    from public.profiles p
    join public.stores s on s.owner_id = p.id
    where s.id = v_purchase.store_id;

    v_earning := least(
      v_purchase.amount,
      round(v_purchase.amount * coalesce(v_purchase.commission_pct, v_offer.commission_pct, 0) / 100, 2)
    );
    v_store_share := v_earning;
    if v_earning > 0 and v_owner.id is not null then
      if v_purchase.currency <> v_owner.currency then
        v_earning_usd := public._amount_to_usd(v_earning, v_purchase.currency);
        v_earning := round(v_earning_usd * public._units_per_usd(v_owner.currency), 2);
      end if;

      insert into public.user_earnings
        (user_id, amount, currency, status, source_type, source_id, store_id,
         description, created_by, approved_by, approved_at)
      values
        (v_owner.id, v_earning, v_owner.currency, 'approved', 'package_sale',
         v_purchase.id, v_purchase.store_id,
         'Comissão da venda do pacote ' || v_purchase.package_name,
         auth.uid(), auth.uid(), now())
      returning id into v_earning_id;

      perform public._post_financial_transaction(
        'adjustment', 'user_earnings', v_earning_id,
        'Comissão de venda de pacote', v_owner.currency,
        'package_sale:' || v_earning_id::text || ':liability',
        'platform_expense', 'user_wallet_liability', v_earning
      );
    end if;

    v_platform_share := round(v_purchase.amount - coalesce(v_store_share, 0), 2);
    if v_platform_share > 0 then
      insert into public.company_revenues
        (company_name, amount, currency, amount_usd, reference, received_on, notes, created_by, source_type, source_id)
      values
        (v_purchase.store_name, v_platform_share, v_purchase.currency,
         round(public._amount_to_usd(v_platform_share, v_purchase.currency), 2),
         v_purchase.reference, current_date,
         'Receita da venda do pacote ' || v_purchase.package_name || '; obrigação criada para cobrança à loja.',
         auth.uid(), 'package_purchase', v_purchase.id)
      returning id into v_revenue_id;

      perform public._post_financial_transaction(
        'adjustment', 'company_revenues', v_revenue_id,
        'Receita de venda de pacote', v_purchase.currency,
        'package_revenue:' || v_revenue_id::text || ':profit',
        'platform_profit', 'platform_revenue', v_platform_share
      );

      insert into public.store_financial_obligations
        (store_id, kind, amount, currency, status, due_date, description, source_type, source_id, created_by)
      values
        (v_purchase.store_id, 'platform_fee', v_platform_share, v_purchase.currency, 'pending',
         current_date + coalesce((select store_obligation_due_days from public.finance_settings where id = 1), 7),
         'Comissão da plataforma na venda do pacote ' || v_purchase.package_name,
         'package_purchase', v_purchase.id, auth.uid())
      on conflict do nothing
      returning id into v_obligation_id;

      if v_obligation_id is not null then
        perform public.write_audit(
          'finance.package_revenue', 'company_revenues', v_revenue_id,
          'Receita de pacote', null,
          jsonb_build_object(
            'purchase_id', v_purchase.id,
            'store_id', v_purchase.store_id,
            'platform_share', v_platform_share,
            'currency', v_purchase.currency
          )
        );
      end if;
    end if;
  end if;

  perform public.write_audit(
    'package.purchase_' || p_decision, 'package_purchases', v_purchase.id,
    trim(coalesce(p_reason, '')), v_before, to_jsonb(v_purchase)
  );
  return to_jsonb(v_purchase);
end;
$$;

grant execute on function public.review_package_purchase(uuid, text, text) to authenticated;

create or replace function public._settle_completed_distribution(p_distribution_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_distribution public.ad_distributions;
  v_ad_title text;
  v_task_type text;
  v_task_reward_usd numeric;
  v_store public.stores;
  v_profile public.profiles;
  v_settings public.finance_settings;
  v_earning_id uuid;
  v_obligation_id uuid;
  v_reward_amount numeric;
  v_store_amount numeric;
  v_store_currency text;
begin
  select d.* into v_distribution
  from public.ad_distributions d
  where d.id = p_distribution_id;
  if v_distribution.id is null then
    return;
  end if;

  select a.title, a.task_type, a.task_reward_usd
    into v_ad_title, v_task_type, v_task_reward_usd
  from public.ads a
  where a.id = v_distribution.ad_id;

  if coalesce(v_task_type, 'view') <> 'view' then
    return;
  end if;

  select * into v_store
  from public.stores
  where id = v_distribution.store_id;
  if v_store.id is null then
    return;
  end if;

  select * into v_settings from public.finance_settings where id = 1;
  if not coalesce(v_settings.auto_reward_enabled, false) then
    return;
  end if;

  select * into v_profile
  from public.profiles
  where viewer_ref = v_distribution.viewer_ref
  limit 1;
  if v_profile.id is null then
    return;
  end if;

  v_reward_amount := round(
    coalesce(v_task_reward_usd, v_settings.reward_per_complete_usd)
      * public._units_per_usd(v_profile.currency),
    2
  );
  if v_reward_amount <= 0 then
    return;
  end if;

  insert into public.user_earnings
    (user_id, amount, currency, status, source_type, source_id, description, approved_at)
  values
    (v_profile.id, v_reward_amount, v_profile.currency, 'approved', 'distribution',
     p_distribution_id, 'Visualização concluída: ' || v_ad_title, now())
  on conflict do nothing
  returning id into v_earning_id;
  if v_earning_id is null then
    return;
  end if;

  if coalesce(v_settings.company_model_enabled, true) then
    perform public._pay_company_participant(
      v_reward_amount, v_profile.currency,
      'user_earnings', v_earning_id,
      'Visualização concluída: ' || v_ad_title
    );
  else
    perform public._post_financial_transaction(
      'user_earning', 'user_earnings', v_earning_id,
      'Visualização concluída: ' || v_ad_title, v_profile.currency,
      'distribution:' || p_distribution_id::text || ':earning',
      'platform_expense', 'user_wallet_liability', v_reward_amount
    );

    if not coalesce(v_store.is_house, false) and v_settings.store_charge_per_complete_usd > 0 then
      select currency into v_store_currency
      from public.store_payout_accounts
      where store_id = v_store.id;

      v_store_currency := coalesce(v_store_currency, 'AOA');
      v_store_amount := round(
        v_settings.store_charge_per_complete_usd * public._units_per_usd(v_store_currency),
        2
      );

      if v_store_amount > 0 then
        insert into public.store_financial_obligations
          (store_id, kind, amount, currency, status, due_date, description, source_type, source_id)
        values
          (v_store.id, 'user_payout', v_store_amount, v_store_currency, 'pending',
           current_date + v_settings.store_obligation_due_days,
           'Visualização remunerada: ' || v_ad_title,
           'ad_distribution', p_distribution_id)
        on conflict do nothing
        returning id into v_obligation_id;

        if v_obligation_id is not null then
          perform public.write_audit(
            'finance.obligation_auto_created', 'store_financial_obligations',
            v_obligation_id, 'Visualização remunerada', null,
            jsonb_build_object(
              'store_id', v_store.id,
              'distribution_id', p_distribution_id,
              'amount', v_store_amount,
              'currency', v_store_currency
            )
          );
        end if;
      end if;
    end if;
  end if;

  perform public.write_audit(
    'wallet.earning_auto_created', 'user_earnings', v_earning_id,
    'Visualização concluída', null,
    jsonb_build_object(
      'user_id', v_profile.id,
      'distribution_id', p_distribution_id,
      'amount', v_reward_amount,
      'currency', v_profile.currency
    )
  );
end;
$$;

revoke all on function public._settle_completed_distribution(uuid) from public;

create or replace function public.submit_ad_task_proof(
  p_ad_id uuid,
  p_task_type text,
  p_proof_path text,
  p_note text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_ad public.ads;
  v_settings public.finance_settings;
  v_reward numeric(14, 4);
  v_row public.ad_task_submissions;
  v_path text := trim(coalesce(p_proof_path, ''));
begin
  if v_user is null then
    raise exception 'Sessão necessária.' using errcode = '42501';
  end if;
  if p_task_type not in ('share', 'publish') then
    raise exception 'Tipo de tarefa inválido.' using errcode = 'P0001';
  end if;
  select * into v_ad from public.ads where id = p_ad_id and status = 'active';
  if v_ad.id is null then
    raise exception 'Anúncio indisponível.' using errcode = 'P0001';
  end if;
  if v_ad.task_type <> p_task_type then
    raise exception 'Este anúncio não pede essa tarefa.' using errcode = 'P0001';
  end if;
  if v_path = '' or split_part(v_path, '/', 1) <> v_user::text then
    raise exception 'A prova não pertence ao participante.' using errcode = 'P0001';
  end if;
  if not exists (
    select 1 from storage.objects o
    where o.bucket_id = 'task-proofs' and o.name = v_path
  ) then
    raise exception 'A prova não foi encontrada no armazenamento.' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.ad_task_submissions
    where ad_id = p_ad_id and user_id = v_user
      and status in ('submitted', 'approved')
  ) then
    raise exception 'Já existe uma submissão para esta tarefa.' using errcode = 'P0001';
  end if;

  select * into v_settings from public.finance_settings where id = 1;
  v_reward := coalesce(
    v_ad.task_reward_usd,
    case when p_task_type = 'share' then v_settings.task_share_reward_usd
         else v_settings.task_publish_reward_usd end
  );

  insert into public.ad_task_submissions
    (ad_id, user_id, task_type, proof_path, note, reward_usd)
  values
    (p_ad_id, v_user, p_task_type, v_path, trim(coalesce(p_note, '')), v_reward)
  returning * into v_row;

  perform public.write_audit(
    'task.proof_submitted', 'ad_task_submissions', v_row.id,
    trim(coalesce(p_note, '')), null, to_jsonb(v_row)
  );
  return to_jsonb(v_row);
end;
$$;

revoke all on function public.submit_ad_task_proof(uuid, text, text, text) from public, anon;
grant execute on function public.submit_ad_task_proof(uuid, text, text, text) to authenticated;

create or replace function public.admin_task_submissions()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', s.id,
    'ad_id', s.ad_id,
    'ad_title', a.title,
    'user_id', s.user_id,
    'user_name', p.full_name,
    'task_type', s.task_type,
    'proof_path', s.proof_path,
    'note', s.note,
    'reward_usd', s.reward_usd,
    'status', s.status,
    'review_reason', s.review_reason,
    'created_at', s.created_at,
    'reviewed_at', s.reviewed_at
  ) order by s.created_at desc), '[]'::jsonb)
  from public.ad_task_submissions s
  join public.ads a on a.id = s.ad_id
  join public.profiles p on p.id = s.user_id
  where public.can_finance(auth.uid());
$$;

revoke all on function public.admin_task_submissions() from public, anon;
grant execute on function public.admin_task_submissions() to authenticated;

create or replace function public.admin_review_ad_task_submission(
  p_submission_id uuid,
  p_decision text,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.ad_task_submissions;
  v_profile public.profiles;
  v_amount numeric(14, 2);
  v_earning_id uuid;
begin
  if not public.can_finance(auth.uid()) then
    raise exception 'Sem permissão financeira.' using errcode = '42501';
  end if;
  if p_decision not in ('approved', 'rejected') then
    raise exception 'Decisão inválida.' using errcode = 'P0001';
  end if;
  if p_decision = 'rejected' and length(trim(coalesce(p_reason, ''))) < 3 then
    raise exception 'Indique o motivo.' using errcode = 'P0001';
  end if;

  select * into v_row from public.ad_task_submissions where id = p_submission_id for update;
  if v_row.id is null then
    raise exception 'Submissão não encontrada.' using errcode = 'P0001';
  end if;
  if v_row.status <> 'submitted' then
    raise exception 'Submissão já decidida.' using errcode = 'P0001';
  end if;

  if p_decision = 'approved' then
    select * into v_profile from public.profiles where id = v_row.user_id;
    v_amount := round(v_row.reward_usd * public._units_per_usd(v_profile.currency), 2);
    insert into public.user_earnings
      (user_id, amount, currency, status, source_type, source_id, description, approved_by, approved_at)
    values
      (v_row.user_id, v_amount, v_profile.currency, 'approved', 'ad_task', v_row.id,
       'Tarefa ' || v_row.task_type || ' aprovada', auth.uid(), now())
    on conflict do nothing
    returning id into v_earning_id;

    if v_earning_id is null then
      raise exception 'Esta tarefa já foi paga.' using errcode = 'P0001';
    end if;

    perform public._pay_company_participant(
      v_amount, v_profile.currency, 'user_earnings', v_earning_id,
      'Tarefa ' || v_row.task_type || ' aprovada'
    );
  end if;

  update public.ad_task_submissions
  set status = p_decision,
      review_reason = case when p_decision = 'rejected' then trim(p_reason) else null end,
      reviewed_by = auth.uid(),
      reviewed_at = now()
  where id = p_submission_id
  returning * into v_row;

  perform public.write_audit(
    'task.proof_' || p_decision, 'ad_task_submissions', v_row.id,
    trim(coalesce(p_reason, '')), null, to_jsonb(v_row)
  );
  return to_jsonb(v_row);
end;
$$;

revoke all on function public.admin_review_ad_task_submission(uuid, text, text) from public, anon;
grant execute on function public.admin_review_ad_task_submission(uuid, text, text) to authenticated;

create or replace function public.public_platform_terms()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'auto_reward_enabled', fs.auto_reward_enabled,
    'reward_per_complete_usd', fs.reward_per_complete_usd,
    'store_charge_per_complete_usd', fs.store_charge_per_complete_usd,
    'withdrawal_limit_usd', fs.withdrawal_limit_usd,
    'withdrawal_fee_pct', fs.withdrawal_fee_pct,
    'withdrawal_sla_hours', fs.withdrawal_sla_hours,
    'min_watch_seconds', fs.min_watch_seconds,
    'kyc_verification_fee_usd', fs.kyc_verification_fee_usd,
    'terms_version', ps.terms_version,
    'privacy_version', ps.privacy_version,
    'kyc_required_for_withdrawal', true,
    'email_confirmation_required', ps.require_email_confirmation,
    'community_required', ps.community_required,
    'community_min_members', ps.community_min_members,
    'participation_enabled', fs.participation_enabled,
    'declaration_enabled', fs.declaration_enabled,
    'participation_requires_kyc', fs.participation_requires_kyc,
    'declaration_threshold_pct', fs.declaration_threshold_pct,
    'declaration_fee_pct', fs.declaration_fee_pct,
    'declaration_bonus_pct', fs.declaration_bonus_pct,
    'declaration_near_limit_pct', fs.declaration_near_limit_pct,
    'declaration_period_days', fs.declaration_period_days,
    'company_model_enabled', fs.company_model_enabled,
    'company_vault_tax_pct', fs.company_vault_tax_pct,
    'company_vault_participants_pct', fs.company_vault_participants_pct,
    'company_vault_profit_pct', fs.company_vault_profit_pct,
    'store_partner_commission_pct', fs.store_partner_commission_pct,
    'task_share_reward_usd', fs.task_share_reward_usd,
    'task_publish_reward_usd', fs.task_publish_reward_usd,
    'free_entry_enabled', fs.free_entry_enabled,
    'weekly_cycle_days', fs.weekly_cycle_days,
    'monthly_cycle_days', fs.monthly_cycle_days,
    'declaration_fee_stages', fs.declaration_fee_stages,
    'official_app_url', case when ps.official_app_enabled then nullif(ps.official_app_url, '') else null end,
    'official_app_version', ps.official_app_version,
    'official_app_enabled', ps.official_app_enabled,
    'official_app_updated_at', ps.official_app_updated_at
  )
  from public.finance_settings fs
  cross join public.platform_settings ps
  where fs.id = 1 and ps.id = 1;
$$;

revoke all on function public.public_platform_terms() from public;
grant execute on function public.public_platform_terms() to anon, authenticated;

notify pgrst, 'reload schema';
