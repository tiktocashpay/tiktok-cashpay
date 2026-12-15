import { useEffect, useRef, useState } from 'react';
import { Play } from 'lucide-react';
import { parseVideoUrl } from '../lib/validation';

export function VideoThumbnail({ url, alt }: { url: string; alt: string }) {
  const parsed = parseVideoUrl(url);
  if (parsed?.provider === 'youtube') {
    return (
      <img
        src={`https://i.ytimg.com/vi/${parsed.id}/hqdefault.jpg`}
        alt={alt}
        loading="lazy"
        className="h-full w-full object-cover"
      />
    );
  }
  return (
    <div className="flex h-full w-full items-center justify-center bg-navy-900 text-lime-500">
      <Play className="h-8 w-8" aria-hidden />
      <span className="sr-only">{alt}</span>
    </div>
  );
}

function Poster({ url, title, onPlay }: { url: string; title: string; onPlay: () => void }) {
  const parsed = parseVideoUrl(url);
  const thumbnail = parsed?.provider === 'youtube' ? `https://i.ytimg.com/vi/${parsed.id}/hqdefault.jpg` : null;
  return (
    <button
      type="button"
      onClick={onPlay}
      className="group relative flex aspect-video w-full overflow-hidden bg-navy-950"
      aria-label={`Reproduzir ${title}`}
    >
      {thumbnail && <img src={thumbnail} alt="" className="h-full w-full object-cover opacity-80" loading="lazy" />}
      <span className="absolute inset-0 flex items-center justify-center">
        <span className="flex h-16 w-16 items-center justify-center rounded-full bg-lime-500 text-navy-950 shadow-lg transition group-hover:scale-105">
          <Play className="ml-1 h-7 w-7" aria-hidden />
        </span>
      </span>
    </button>
  );
}

interface VideoEmbedProps {
  url: string;
  title: string;
  onProgress?: (seconds: number) => void;
  onEnded?: () => void;
}

export function VideoEmbed({ url, title, onProgress, onEnded }: VideoEmbedProps) {
  const parsed = parseVideoUrl(url);
  const startedAt = useRef(Date.now());
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!playing) return;
    startedAt.current = Date.now();
    const timer = window.setInterval(() => {
      onProgress?.(Math.round((Date.now() - startedAt.current) / 1000));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [playing, url, onProgress]);

  if (!parsed) {
    return (
      <div className="flex aspect-video w-full flex-col items-center justify-center gap-2 bg-navy-950 p-6 text-center text-sm text-slate-300">
        <p className="font-semibold text-white">Vídeo não reproduzível</p>
        <p>Este link não suporta incorporação. A loja deve substituir o link antes da distribuição.</p>
      </div>
    );
  }

  if (parsed.provider === 'file') {
    return (
      <video
        className="aspect-video w-full bg-black"
        src={parsed.embedUrl}
        controls
        playsInline
        onEnded={onEnded}
        aria-label={title}
      />
    );
  }

  if (!playing) {
    return <Poster url={url} title={title} onPlay={() => setPlaying(true)} />;
  }

  const origin = typeof window === 'undefined' ? '' : encodeURIComponent(window.location.origin);
  return (
    <iframe
      key={parsed.embedUrl}
      className="aspect-video w-full bg-black"
      src={`${parsed.embedUrl}?autoplay=1&rel=0&playsinline=1&origin=${origin}`}
      title={title}
      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
      allowFullScreen
      referrerPolicy="origin"
    />
  );
}
