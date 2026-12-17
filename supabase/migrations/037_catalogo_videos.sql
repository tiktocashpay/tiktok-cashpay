-- TikTok CashPay — 037 — Catálogo administrativo de vídeos
-- O catálogo da plataforma (site_videos) e os vídeos das lojas (ads.video_url)
-- continuam separados; esta função apenas reúne a leitura para administração.

create or replace function public.admin_video_catalog()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin(auth.uid()) then
    raise exception 'Sem permissão para consultar o catálogo de vídeos.' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'platform', coalesce((
      select jsonb_agg(to_jsonb(v) order by v.sort_order, v.created_at)
      from public.site_videos v
    ), '[]'::jsonb),
    'store', coalesce((
      select jsonb_agg(to_jsonb(v) order by v.created_at desc)
      from public.v_ads_full v
    ), '[]'::jsonb)
  );
end;
$$;

grant execute on function public.admin_video_catalog() to authenticated;
