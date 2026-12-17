import { useEffect, useRef, useState } from 'react';
import { Play } from 'lucide-react';
import type { SiteVideo } from '../types';
import { youtubeEmbedUrl, youtubeId, youtubeThumbnail } from '../lib/youtube';

export function YouTubeVideo({ video }: { video: SiteVideo }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(false);
  const id = youtubeId(video.youtube_url);
  const embedUrl = youtubeEmbedUrl(video.youtube_url, video.autoplay);
  const thumbnail = youtubeThumbnail(video.youtube_url);

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    if (typeof IntersectionObserver === 'undefined') {
      setActive(true);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setActive(true);
          observer.disconnect();
        }
      },
      { threshold: 0.35 },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  if (!id || !embedUrl) return null;

  return (
    <div ref={containerRef} className="relative aspect-video overflow-hidden bg-black">
      {active ? (
        <iframe
          src={embedUrl}
          title={video.title || 'Vídeo TikTok CashPay'}
          className="absolute inset-0 h-full w-full"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
        />
      ) : (
        <button
          type="button"
          onClick={() => setActive(true)}
          className="group absolute inset-0 h-full w-full"
          aria-label="Reproduzir vídeo"
        >
          {thumbnail && <img src={thumbnail} alt="" className="h-full w-full object-cover opacity-80" />}
          <span className="absolute inset-0 flex items-center justify-center bg-black/20 transition group-hover:bg-black/35">
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-lime-400 text-[#08111f] shadow-xl">
              <Play className="ml-1 h-7 w-7 fill-current" />
            </span>
          </span>
        </button>
      )}
    </div>
  );
}
