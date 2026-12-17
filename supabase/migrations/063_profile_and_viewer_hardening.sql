-- 063: corrige a atualização dos dados de recebimento do próprio perfil
-- e impede a reatribuição do identificador de audiência entre dispositivos.

grant update (iban, bank_name, iban_holder) on public.profiles to authenticated;

create or replace function public.link_viewer_ref(p_ref text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_ref text := btrim(coalesce(p_ref, ''));
begin
  if v_uid is null or length(v_ref) < 8 or length(v_ref) > 120 then
    return;
  end if;

  update public.profiles
    set viewer_ref = v_ref
    where id = v_uid
      and viewer_ref is null;
exception when unique_violation then
  null; -- o dispositivo já está ligado a outra conta; não reatribuir
end;
$$;

revoke all on function public.link_viewer_ref(text) from public;
grant execute on function public.link_viewer_ref(text) to authenticated;

notify pgrst, 'reload schema';
