-- 114: aceita os links YouTube que o formulário já reconhece.
-- Mantém a política do 090: apenas YouTube, TikTok completo e ficheiros diretos.

create or replace function public.is_supported_video_url(p_url text)
returns boolean
language plpgsql
immutable
set search_path = public, pg_temp
as $$
declare
  v_url text := trim(coalesce(p_url, ''));
  v_rest text;
  v_host text;
  v_path text;
begin
  if v_url !~* '^https?://' then
    return false;
  end if;

  v_rest := regexp_replace(v_url, '^https?://', '', 'i');
  v_host := lower(split_part(v_rest, '/', 1));
  v_host := split_part(v_host, ':', 1);
  v_path := case
    when position('/' in v_rest) > 0 then substring(v_rest from position('/' in v_rest))
    else ''
  end;

  if v_host in (
    'youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com',
    'youtube-nocookie.com', 'www.youtube-nocookie.com'
  ) then
    return v_url ~* '[?&]v=[A-Za-z0-9_-]{6,}'
      or v_path ~* '^/(embed|shorts|live|v)/[A-Za-z0-9_-]{6,}';
  end if;
  if v_host in ('youtu.be', 'www.youtu.be') then
    return v_path ~* '^/[A-Za-z0-9_-]{6,}';
  end if;
  if v_host in ('tiktok.com', 'www.tiktok.com', 'm.tiktok.com') then
    return v_path ~* '^/@[^/]+/video/[0-9]{10,25}'
      or v_path ~* '^/v/[0-9]{10,25}\.html'
      or v_path ~* '^/(embed/v2|player/v1)/[0-9]{10,25}';
  end if;
  return v_path ~* '\.(mp4|webm|ogv)(\?[^[:space:]]*)?$';
end;
$$;

notify pgrst, 'reload schema';
