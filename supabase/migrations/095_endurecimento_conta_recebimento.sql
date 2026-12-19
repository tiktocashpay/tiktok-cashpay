-- 095: valida a conta de recebimento da loja no servidor.
-- O formulário valida no browser, mas a RPC tem de aplicar as mesmas regras.
-- Uma nova versão também tem de limpar a revisão anterior.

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
  v_bank_name text := trim(coalesce(p_bank_name, ''));
  v_account_holder text := trim(coalesce(p_account_holder, ''));
  v_country text := trim(coalesce(p_country, ''));
  v_currency text := upper(trim(coalesce(p_currency, '')));
  v_account_number text := upper(regexp_replace(coalesce(p_account_number, ''), '[^A-Za-z0-9]', '', 'g'));
begin
  if not public.is_store_member(p_store_id, auth.uid()) then
    raise exception 'Sem permissão para esta loja.' using errcode = '42501';
  end if;
  if length(v_bank_name) < 3 or length(v_bank_name) > 120 then
    raise exception 'Indique um banco válido.' using errcode = 'P0001';
  end if;
  if length(v_account_holder) < 3 or length(v_account_holder) > 120 then
    raise exception 'Indique o titular da conta.' using errcode = 'P0001';
  end if;
  if length(v_country) < 2 then
    raise exception 'Indique o país da conta.' using errcode = 'P0001';
  end if;
  if v_currency !~ '^[A-Z]{3}$' or not exists (
    select 1 from public.currency_rates where currency = v_currency
  ) then
    raise exception 'Indique uma moeda suportada.' using errcode = 'P0001';
  end if;
  if length(v_account_number) < 8 or length(v_account_number) > 64 then
    raise exception 'Indique um IBAN ou número de conta válido.' using errcode = 'P0001';
  end if;

  select jsonb_build_object('status', status, 'account_number', account_number)
  into v_before from public.store_payout_accounts where store_id = p_store_id;

  insert into public.store_payout_accounts
    (store_id, bank_name, account_holder, country, currency, account_number, status)
  values
    (p_store_id, v_bank_name, v_account_holder, v_country, v_currency, v_account_number, 'submitted')
  on conflict (store_id) do update
    set bank_name = excluded.bank_name,
        account_holder = excluded.account_holder,
        country = excluded.country,
        currency = excluded.currency,
        account_number = excluded.account_number,
        status = 'submitted',
        review_reason = null,
        reviewed_by = null,
        reviewed_at = null
  returning * into v_account;

  perform public.write_audit('payout_account.submitted', 'store_payout_accounts', v_account.id, null, v_before,
    jsonb_build_object('status', 'submitted', 'bank_name', v_account.bank_name, 'currency', v_account.currency));
  return to_jsonb(v_account);
end;
$$;

grant execute on function public.store_submit_payout_account(uuid, text, text, text, text, text) to authenticated;

create or replace function public.admin_review_payout_account(p_id uuid, p_decision text, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.store_payout_accounts;
begin
  if not public.can_finance(auth.uid()) then
    raise exception 'Sem permissão financeira.' using errcode = '42501';
  end if;
  if p_decision not in ('verified', 'rejected') then
    raise exception 'Decisão inválida.' using errcode = 'P0001';
  end if;
  if length(trim(coalesce(p_reason, ''))) < 3 then
    raise exception 'Indique o motivo.' using errcode = 'P0001';
  end if;

  select * into v_row from public.store_payout_accounts where id = p_id for update;
  if v_row.id is null then
    raise exception 'Conta não encontrada.' using errcode = 'P0001';
  end if;
  if v_row.status not in ('submitted', 'under_review') then
    raise exception 'Esta conta já foi decidida. A loja tem de submeter uma nova versão.' using errcode = 'P0001';
  end if;
  if p_decision = 'verified' then
    if length(trim(v_row.bank_name)) < 3 or length(trim(v_row.account_holder)) < 3 then
      raise exception 'A conta não tem banco ou titular suficiente para ser verificada.' using errcode = 'P0001';
    end if;
    if length(trim(v_row.country)) < 2
       or v_row.currency !~ '^[A-Z]{3}$'
       or not exists (select 1 from public.currency_rates where currency = v_row.currency)
       or length(v_row.account_number) < 8 then
      raise exception 'A conta não tem dados válidos para ser verificada.' using errcode = 'P0001';
    end if;
  end if;

  update public.store_payout_accounts
  set status = p_decision::public.payout_status,
      review_reason = case when p_decision = 'rejected' then trim(p_reason) else null end,
      reviewed_by = auth.uid(),
      reviewed_at = now()
  where id = p_id;

  perform public.write_audit('payout_account.' || p_decision, 'store_payout_accounts', p_id, trim(p_reason),
    jsonb_build_object('status', v_row.status), jsonb_build_object('status', p_decision));
end;
$$;

grant execute on function public.admin_review_payout_account(uuid, text, text) to authenticated;

create or replace function public.public_store_payment_account(p_store_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'bank_name', a.bank_name,
    'account_holder', a.account_holder,
    'country', a.country,
    'currency', a.currency,
    'account_number', a.account_number
  )
  from public.store_payout_accounts a
  join public.stores s on s.id = a.store_id
  where a.store_id = p_store_id
    and a.status = 'verified'
    and s.status = 'active'
  limit 1;
$$;

revoke all on function public.public_store_payment_account(uuid) from public;
grant execute on function public.public_store_payment_account(uuid) to anon, authenticated;

notify pgrst, 'reload schema';
