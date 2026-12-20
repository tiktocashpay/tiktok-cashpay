import { parseVideoUrl } from './validation';

export function youtubeId(url: string): string | null {
  const parsed = parseVideoUrl(url);
  return parsed?.provider === 'youtube' ? parsed.id : null;
}

export function youtubeThumbnail(url: string): string | null {
  const id = youtubeId(url);
  return id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : null;
}

export function youtubeEmbedUrl(url: string, autoplay: boolean): string | null {
  const id = youtubeId(url);
  if (!id) return null;
  const params = new URLSearchParams({
    rel: '0',
    modestbranding: '1',
    playsinline: '1',
    autoplay: autoplay ? '1' : '0',
  });
  if (autoplay) params.set('mute', '1');
  return `https://www.youtube-nocookie.com/embed/${id}?${params.toString()}`;
}
