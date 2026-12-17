-- 055: suporte a links canónicos do TikTok na validação de vídeo.
-- Apenas o link completo com /video/<id> é aceite; links curtos são rejeitados
-- porque o identificador não pode ser validado sem resolver o redirecionamento.

create or replace function public.is_supported_video_url(p_url text)
returns boolean
language plpgsql
immutable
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

  if v_host in ('youtube.com', 'www.youtube.com', 'm.youtube.com') then
    return v_url ~* '[?&]v=[A-Za-z0-9_-]{6,}'
      or v_path ~* '^/(embed|shorts|live)/[A-Za-z0-9_-]{6,}';
  end if;
  if v_host in ('youtu.be', 'www.youtu.be') then
    return v_path ~* '^/[A-Za-z0-9_-]{6,}';
  end if;
  if v_host in ('vimeo.com', 'www.vimeo.com', 'player.vimeo.com') then
    return v_path ~* '^/(video/)?[0-9]{6,}';
  end if;
  if v_host in ('tiktok.com', 'www.tiktok.com', 'm.tiktok.com') then
    return v_path ~* '^/@[^/]+/video/[0-9]{10,25}'
      or v_path ~* '^/v/[0-9]{10,25}\.html'
      or v_path ~* '^/(embed/v2|player/v1)/[0-9]{10,25}';
  end if;
  return v_path ~* '\.(mp4|webm|ogv)(\?[^[:space:]]*)?$';
end;
$$;

create or replace function public.validate_supported_video_url()
returns trigger
language plpgsql
as $$
begin
  if not public.is_supported_video_url(new.video_url) then
    raise exception 'Link de vídeo não suportado. Use YouTube, Vimeo, TikTok (link completo) ou MP4/WebM/OGV.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists validate_supported_video_url on public.ads;
create trigger validate_supported_video_url
  before insert or update of video_url on public.ads
  for each row execute function public.validate_supported_video_url();

drop trigger if exists validate_supported_video_url on public.external_ad_requests;
create trigger validate_supported_video_url
  before insert or update of video_url on public.external_ad_requests
  for each row execute function public.validate_supported_video_url();
