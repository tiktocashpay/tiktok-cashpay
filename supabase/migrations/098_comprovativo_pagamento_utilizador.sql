-- 098: comprovativo no pagamento direto a utilizadores.
-- A loja passa a anexar o comprovativo mobile; o ficheiro fica privado e é
-- eliminado após 3 dias, mantendo apenas o registo histórico.

alter table public.store_financial_obligations
  add column if not exists payment_proof_path text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'user-payment-proofs', 'user-payment-proofs', false, 5242880,
  array['application/pdf', 'image/jpeg', 'image/png']
)
on conflict (id) do nothing;

drop policy if exists user_payment_proofs_insert_store on storage.objects;
create policy user_payment_proofs_insert_store on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'user-payment-proofs'
    and public.is_store_member(((storage.foldername(name))[1])::uuid, auth.uid())
  );

drop policy if exists user_payment_proofs_select_store on storage.objects;
create policy user_payment_proofs_select_store on storage.objects
  for select to authenticated
  using (
    bucket_id = 'user-payment-proofs'
    and (
      public.is_store_member(((storage.foldername(name))[1])::uuid, auth.uid())
      or public.is_staff(auth.uid())
    )
  );

create or replace function public.store_mark_user_payment_paid(
  p_obligation_id uuid,
  p_reference text,
  p_proof_path text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_obligation public.store_financial_obligations;
  v_proof_path text := trim(coalesce(p_proof_path, ''));
begin
  select * into v_obligation
  from public.store_financial_obligations
  where id = p_obligation_id
  for update;

  if v_obligation.id is null then
    raise exception 'Pagamento não encontrado.' using errcode = 'P0001';
  end if;
  if v_obligation.kind <> 'user_payout' then
    raise exception 'Esta obrigação não é um pagamento a utilizador.' using errcode = 'P0001';
  end if;
  if not public.is_store_member(v_obligation.store_id, auth.uid()) then
    raise exception 'Sem permissão para esta loja.' using errcode = '42501';
  end if;
  if v_obligation.status = 'paid' then
    return;
  end if;
  if v_obligation.status not in ('pending', 'approved') then
    raise exception 'Este pagamento já não pode ser marcado como pago.' using errcode = 'P0001';
  end if;
  if length(trim(coalesce(p_reference, ''))) < 3 then
    raise exception 'Indique a referência do pagamento.' using errcode = 'P0001';
  end if;
  if v_proof_path = '' then
    raise exception 'Anexe o comprovativo do pagamento.' using errcode = 'P0001';
  end if;
  if split_part(v_proof_path, '/', 1) <> v_obligation.store_id::text then
    raise exception 'O comprovativo não pertence a esta loja.' using errcode = 'P0001';
  end if;
  if not exists (
    select 1 from storage.objects o
    where o.bucket_id = 'user-payment-proofs' and o.name = v_proof_path
  ) then
    raise exception 'O comprovativo não foi encontrado no armazenamento.' using errcode = 'P0001';
  end if;

  update public.store_financial_obligations
  set status = 'paid',
      paid_at = now(),
      payment_reference = trim(p_reference),
      payment_proof_path = v_proof_path
  where id = p_obligation_id;

  perform public.write_audit(
    'finance.user_payment_paid',
    'store_financial_obligations',
    p_obligation_id,
    trim(p_reference),
    jsonb_build_object('status', v_obligation.status),
    jsonb_build_object('status', 'paid', 'payment_reference', trim(p_reference),
      'payment_proof_path', v_proof_path)
  );
end;
$$;

grant execute on function public.store_mark_user_payment_paid(uuid, text, text) to authenticated;

-- A assinatura antiga não permitia comprovativo; fica bloqueada.
create or replace function public.store_mark_user_payment_paid(
  p_obligation_id uuid,
  p_reference text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  raise exception 'Anexe o comprovativo do pagamento.' using errcode = 'P0001';
end;
$$;

grant execute on function public.store_mark_user_payment_paid(uuid, text) to authenticated;

-- Corrige a limpeza para usar a autorização interna do Storage.
create or replace function public.purge_expired_proofs(p_days integer default 3)
returns jsonb
language plpgsql
security definer
set search_path = public, storage
as $$
declare
  v_cutoff timestamptz := now() - make_interval(days => greatest(coalesce(p_days, 3), 1));
  v_join integer := 0;
  v_participation integer := 0;
  v_declaration integer := 0;
  v_package integer := 0;
  v_external integer := 0;
  v_user_payment integer := 0;
begin
  -- A limpeza de ciclo de vida usa a mesma autorização interna do Storage.
  perform set_config('storage.allow_delete_query', 'true', true);

  delete from storage.objects o
  using public.store_join_payments p
  where o.bucket_id = 'join-proofs'
    and o.name = p.proof_path
    and p.proof_path is not null
    and p.proof_path not like 'purged:%'
    and p.created_at < v_cutoff;

  update public.store_join_payments p
  set proof_path = 'purged:' || p.proof_path
  where p.proof_path is not null
    and p.proof_path not like 'purged:%'
    and p.created_at < v_cutoff;
  get diagnostics v_join = row_count;

  delete from storage.objects o
  using public.participation_payments p
  where o.bucket_id = 'participation-proofs'
    and o.name = p.proof_path
    and p.proof_path not like 'purged:%'
    and p.created_at < v_cutoff;

  update public.participation_payments p
  set proof_path = 'purged:' || p.proof_path
  where p.proof_path not like 'purged:%'
    and p.created_at < v_cutoff;
  get diagnostics v_participation = row_count;

  delete from storage.objects o
  using public.declaration_payments p
  where o.bucket_id = 'declaration-proofs'
    and o.name = p.proof_path
    and p.proof_path not like 'purged:%'
    and p.created_at < v_cutoff;

  update public.declaration_payments p
  set proof_path = 'purged:' || p.proof_path
  where p.proof_path not like 'purged:%'
    and p.created_at < v_cutoff;
  get diagnostics v_declaration = row_count;

  delete from storage.objects o
  using public.package_purchases p
  where o.bucket_id = 'package-proofs'
    and o.name = p.proof_path
    and p.proof_path is not null
    and p.proof_path not like 'purged:%'
    and p.created_at < v_cutoff;

  update public.package_purchases p
  set proof_path = 'purged:' || p.proof_path
  where p.proof_path is not null
    and p.proof_path not like 'purged:%'
    and p.created_at < v_cutoff;
  get diagnostics v_package = row_count;

  delete from storage.objects o
  using public.external_ad_requests p
  where o.bucket_id = 'external-ad-proofs'
    and o.name = p.proof_path
    and p.proof_path is not null
    and p.proof_path not like 'purged:%'
    and p.created_at < v_cutoff;

  update public.external_ad_requests p
  set proof_path = 'purged:' || p.proof_path
  where p.proof_path is not null
    and p.proof_path not like 'purged:%'
    and p.created_at < v_cutoff;
  get diagnostics v_external = row_count;


  delete from storage.objects o
  using public.store_financial_obligations p
  where o.bucket_id = 'user-payment-proofs'
    and o.name = p.payment_proof_path
    and p.payment_proof_path is not null
    and p.payment_proof_path not like 'purged:%'
    and p.paid_at < v_cutoff;

  update public.store_financial_obligations p
  set payment_proof_path = 'purged:' || p.payment_proof_path
  where p.payment_proof_path is not null
    and p.payment_proof_path not like 'purged:%'
    and p.paid_at < v_cutoff;
  get diagnostics v_user_payment = row_count;

  return jsonb_build_object(
    'cutoff', v_cutoff,
    'join', v_join,
    'participation', v_participation,
    'declaration', v_declaration,
    'package', v_package,
    'external', v_external,
    'user_payment', v_user_payment
  );
end;
$$;


revoke all on function public.purge_expired_proofs(integer) from public;
grant execute on function public.purge_expired_proofs(integer) to service_role;

notify pgrst, 'reload schema';
