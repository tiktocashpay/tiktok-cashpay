-- 142: fecha a validação dos comprovativos de participação/declaração e
-- restringe os resumos financeiros a contas com permissão financeira.
--
-- A compra através de loja já validava o caminho; a compra direta e a
-- declaração não. Os triggers aplicam a mesma regra a qualquer caminho de
-- escrita, incluindo chamadas diretas às RPCs.

create unique index if not exists participation_payments_proof_path_key
  on public.participation_payments (proof_path)
  where proof_path is not null
    and proof_path <> ''
    and proof_path not like 'purged:%';

create unique index if not exists declaration_payments_proof_path_key
  on public.declaration_payments (proof_path)
  where proof_path is not null
    and proof_path <> ''
    and proof_path not like 'purged:%';

create or replace function public._validate_participation_payment_proof()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_path text := trim(coalesce(new.proof_path, ''));
begin
  if tg_op = 'UPDATE' and v_path like 'purged:%' then
    return new;
  end if;
  if v_path = '' then
    raise exception 'Anexe o comprovativo.' using errcode = 'P0001';
  end if;
  if split_part(v_path, '/', 1) <> new.user_id::text then
    raise exception 'O comprovativo não pertence ao utilizador.' using errcode = 'P0001';
  end if;
  if not exists (
    select 1 from storage.objects o
    where o.bucket_id = 'participation-proofs' and o.name = v_path
  ) then
    raise exception 'O comprovativo não foi encontrado no armazenamento.' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.participation_payments p
    where p.proof_path = v_path
      and p.id <> new.id
      and p.proof_path not like 'purged:%'
  ) then
    raise exception 'Este comprovativo já foi utilizado.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

revoke all on function public._validate_participation_payment_proof() from public, anon, authenticated;

drop trigger if exists validate_participation_payment_proof on public.participation_payments;
create trigger validate_participation_payment_proof
  before insert or update of proof_path on public.participation_payments
  for each row execute function public._validate_participation_payment_proof();

create or replace function public._validate_declaration_payment_proof()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_path text := trim(coalesce(new.proof_path, ''));
begin
  if tg_op = 'UPDATE' and v_path like 'purged:%' then
    return new;
  end if;
  if v_path = '' then
    raise exception 'Anexe o comprovativo.' using errcode = 'P0001';
  end if;
  if split_part(v_path, '/', 1) <> new.user_id::text then
    raise exception 'O comprovativo não pertence ao utilizador.' using errcode = 'P0001';
  end if;
  if not exists (
    select 1 from storage.objects o
    where o.bucket_id = 'declaration-proofs' and o.name = v_path
  ) then
    raise exception 'O comprovativo não foi encontrado no armazenamento.' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.declaration_payments p
    where p.proof_path = v_path
      and p.id <> new.id
      and p.proof_path not like 'purged:%'
  ) then
    raise exception 'Este comprovativo já foi utilizado.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

revoke all on function public._validate_declaration_payment_proof() from public, anon, authenticated;

drop trigger if exists validate_declaration_payment_proof on public.declaration_payments;
create trigger validate_declaration_payment_proof
  before insert or update of proof_path on public.declaration_payments
  for each row execute function public._validate_declaration_payment_proof();

create or replace function public.company_vault_summary()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.can_finance(auth.uid()) then
    raise exception 'Sem permissão financeira.' using errcode = '42501';
  end if;

  return (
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
    ) v
  );
end;
$$;

revoke all on function public.company_vault_summary() from public, anon;
grant execute on function public.company_vault_summary() to authenticated;

create or replace function public.admin_company_model_settings()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.can_finance(auth.uid()) then
    raise exception 'Sem permissão financeira.' using errcode = '42501';
  end if;

  return (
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
    where fs.id = 1
  );
end;
$$;

revoke all on function public.admin_company_model_settings() from public, anon;
grant execute on function public.admin_company_model_settings() to authenticated;

notify pgrst, 'reload schema';
