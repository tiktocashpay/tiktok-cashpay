-- TikTok CashPay — 112 — Upload de vídeos MP4 para a home
-- O bucket é público para leitura; apenas administradores podem escrever.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'site-videos', 'site-videos', true, 52428800,
  array['video/mp4', 'video/webm', 'video/ogg']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists site_videos_storage_read on storage.objects;
create policy site_videos_storage_read on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'site-videos');

drop policy if exists site_videos_storage_insert on storage.objects;
create policy site_videos_storage_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'site-videos' and public.has_role(auth.uid(), 'admin'));

drop policy if exists site_videos_storage_update on storage.objects;
create policy site_videos_storage_update on storage.objects
  for update to authenticated
  using (bucket_id = 'site-videos' and public.has_role(auth.uid(), 'admin'))
  with check (bucket_id = 'site-videos' and public.has_role(auth.uid(), 'admin'));

drop policy if exists site_videos_storage_delete on storage.objects;
create policy site_videos_storage_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'site-videos' and public.has_role(auth.uid(), 'admin'));

notify pgrst, 'reload schema';
