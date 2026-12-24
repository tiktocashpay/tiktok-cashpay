-- 148: não aceita um KYC com um caminho que não existe no bucket privado.
-- O prefixo do utilizador já era validado; faltava confirmar que o ficheiro
-- foi realmente carregado. O trigger cobre submissões diretas e atualizações.

create or replace function public.trg_validate_kyc_document()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.document_path is null or trim(new.document_path) = '' then
    raise exception 'O documento de KYC é obrigatório.' using errcode = 'P0001';
  end if;
  if not exists (
    select 1
    from storage.objects o
    where o.bucket_id = 'kyc-documents'
      and o.name = new.document_path
  ) then
    raise exception 'O documento de KYC não foi encontrado no armazenamento.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

revoke all on function public.trg_validate_kyc_document() from public, anon, authenticated;

drop trigger if exists trg_validate_kyc_document on public.kyc_verifications;
create trigger trg_validate_kyc_document
  before insert or update of document_path on public.kyc_verifications
  for each row execute function public.trg_validate_kyc_document();

comment on function public.trg_validate_kyc_document() is
  'Exige que document_path exista no bucket privado kyc-documents.';

notify pgrst, 'reload schema';
