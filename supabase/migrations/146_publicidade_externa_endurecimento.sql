-- 146: um anúncio externo só pode ser aprovado depois de o gestor confirmar
-- o recebimento. O estado "declared" significa apenas que o anunciante diz ter
-- pago; não é prova de entrada de dinheiro. Também limita a criação pública de
-- pedidos por IP para reduzir spam de drafts.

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
  if v_request.payment_status <> 'confirmed' then
    raise exception 'O gestor tem de confirmar o recebimento antes da aprovação do anúncio.' using errcode = 'P0001';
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

create or replace function public.trg_rate_limit_external_request()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    perform public._rate_limit_hit('external_request_ip', public._request_ip(), 20, 3600);
  end if;
  return new;
end;
$$;

revoke all on function public.trg_rate_limit_external_request() from public, anon, authenticated;

drop trigger if exists trg_rate_limit_external_request on public.external_ad_requests;
create trigger trg_rate_limit_external_request
  before insert on public.external_ad_requests
  for each row execute function public.trg_rate_limit_external_request();

comment on function public.admin_review_external_ad(uuid, text, text) is
  'Aprova/rejeita anúncio externo; a aprovação exige pagamento confirmado pelo gestor.';

notify pgrst, 'reload schema';
