-- Verifica o bucket de vídeos da home e as políticas de escrita.
do $$
begin
  if not exists (select 1 from storage.buckets where id = 'site-videos') then
    raise exception 'Bucket site-videos não existe.';
  end if;
  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'site_videos_storage_insert'
  ) then
    raise exception 'Política de upload de vídeos não existe.';
  end if;
end $$;
