-- 147: fecha permissões laterais e evita aceitação de versões antigas dos
-- termos. As contas de recebimento de loja passam a ser alteráveis apenas pelo
-- proprietário (ou admin), e os comprovativos deixam de estar acessíveis ao
-- papel genérico de suporte; usam can_finance, que exige MFA.

create or replace function public.accept_legal_terms(
  p_terms_version text default '2026-12-15',
  p_age_confirmed boolean default false
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_current text;
  v_version text := coalesce(nullif(trim(p_terms_version), ''), '2026-12-15');
begin
  if v_uid is null then
    raise exception 'Sessão necessária.' using errcode = '42501';
  end if;
  if not coalesce(p_age_confirmed, false) then
    raise exception 'É necessário confirmar que tem 18 anos ou mais.' using errcode = 'P0001';
  end if;

  select terms_version into v_current
  from public.platform_settings
  where id = 1;
  v_current := coalesce(nullif(trim(v_current), ''), '2026-12-15');
  if v_version <> v_current then
    raise exception 'A versão dos termos já não está atual. Recarregue a página e aceite a versão em vigor.'
      using errcode = 'P0001';
  end if;

  update public.profiles
  set terms_accepted_at = now(),
      terms_version = v_version,
      age_confirmed_at = coalesce(age_confirmed_at, now())
  where id = v_uid;

  perform public.write_audit(
    'legal.terms_accepted', 'profiles', v_uid, 'Termos e idade confirmados',
    null, jsonb_build_object('terms_version', v_version, 'age_confirmed', true)
  );
end;
$$;

revoke all on function public.accept_legal_terms(text, boolean) from public;
grant execute on function public.accept_legal_terms(text, boolean) to authenticated;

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
  if not exists (
    select 1 from public.stores
    where id = p_store_id and owner_id = auth.uid()
  ) and not public.is_admin(auth.uid()) then
    raise exception 'Apenas o proprietário da loja pode alterar a conta de recebimento.' using errcode = '42501';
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

revoke all on function public.admin_store_declarations(text) from public, anon;
revoke all on function public.admin_fund_store_clients(uuid, numeric, text, text) from public, anon;
revoke all on function public.admin_pay_store_declaration(uuid, text, date) from public, anon;

drop policy if exists package_proofs_select_buyer on storage.objects;
create policy package_proofs_select_buyer on storage.objects
for select to authenticated
using (
  bucket_id = 'package-proofs'
  and (
    (storage.foldername(name))[1] = auth.uid()::text
    or public.can_finance(auth.uid())
    or exists (
      select 1
      from public.package_purchases p
      where p.proof_path = objects.name
        and public.is_store_member(p.store_id, auth.uid())
    )
  )
);

drop policy if exists join_proofs_select_member on storage.objects;
create policy join_proofs_select_member on storage.objects
for select to authenticated
using (
  bucket_id = 'join-proofs'
  and (
    public.is_store_member((storage.foldername(name))[1]::uuid, auth.uid())
    or public.can_finance(auth.uid())
  )
);

drop policy if exists user_payment_proofs_select_store on storage.objects;
create policy user_payment_proofs_select_store on storage.objects
for select to authenticated
using (
  bucket_id = 'user-payment-proofs'
  and (
    public.is_store_member((storage.foldername(name))[1]::uuid, auth.uid())
    or public.can_finance(auth.uid())
  )
);

comment on function public.accept_legal_terms(text, boolean) is
  'Aceita apenas a versão de termos em vigor e regista a hora do aceite.';
comment on function public.store_submit_payout_account(uuid, text, text, text, text, text) is
  'Submete conta de recebimento; só o proprietário da loja ou um admin pode alterar.';

notify pgrst, 'reload schema';
