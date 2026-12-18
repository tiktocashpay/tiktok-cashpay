import { useCallback, useEffect, useRef, useState } from 'react';
import { Play } from 'lucide-react';
import { parseVideoUrl } from '../lib/validation';

type Aspect = 'video' | 'vertical' | 'fill';

function aspectClass(aspect: Aspect) {
  if (aspect === 'vertical') return 'aspect-[9/16]';
  if (aspect === 'fill') return 'h-full w-full';
  return 'aspect-video';
}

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
    <div className="flex h-full w-full items-center justify-center bg-black text-[#25f4ee]">
      <Play className="h-8 w-8" aria-hidden />
      <span className="sr-only">{alt}</span>
    </div>
  );
}

function Poster({
  url,
  title,
  onPlay,
  aspect,
}: {
  url: string;
  title: string;
  onPlay: () => void;
  aspect: Aspect;
}) {
  const parsed = parseVideoUrl(url);
  const thumbnail = parsed?.provider === 'youtube' ? `https://i.ytimg.com/vi/${parsed.id}/hqdefault.jpg` : null;
  return (
    <button
      type="button"
      onClick={onPlay}
      className={`group relative flex w-full overflow-hidden bg-black ${aspectClass(aspect)}`}
      aria-label={`Reproduzir ${title}`}
    >
      {thumbnail && <img src={thumbnail} alt="" className="h-full w-full object-cover opacity-80" loading="lazy" />}
      <span className="absolute inset-0 flex items-center justify-center">
        <span className="flex h-16 w-16 items-center justify-center rounded-full bg-[#fe2c55] text-white shadow-lg transition group-hover:scale-105">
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
  autoPlay?: boolean;
  muted?: boolean;
  loop?: boolean;
  paused?: boolean;
  aspect?: Aspect;
  className?: string;
  controls?: boolean;
}

function iframeSrcFor(url: string, muted: boolean, loop: boolean, parsedProvider: string, parsedId: string) {
  const next = new URL(url);
  next.searchParams.set('autoplay', '1');
  if (parsedProvider === 'youtube') {
    next.searchParams.set('mute', muted ? '1' : '0');
    next.searchParams.set('rel', '0');
    next.searchParams.set('playsinline', '1');
    next.searchParams.set('enablejsapi', '1');
    if (loop) {
      next.searchParams.set('loop', '1');
      next.searchParams.set('playlist', parsedId);
    }
    if (typeof window !== 'undefined') next.searchParams.set('origin', window.location.origin);
  } else if (parsedProvider === 'vimeo') {
    next.searchParams.set('muted', muted ? '1' : '0');
    if (loop) next.searchParams.set('loop', '1');
  } else if (parsedProvider === 'tiktok') {
    next.searchParams.set('muted', muted ? '1' : '0');
  }
  return next.toString();
}

export function VideoEmbed({
  url,
  title,
  onProgress,
  onEnded,
  autoPlay = false,
  muted = false,
  loop = false,
  paused = false,
  aspect = 'video',
  className = '',
  controls = true,
}: VideoEmbedProps) {
  const parsed = parseVideoUrl(url);
  const videoRef = useRef<HTMLVideoElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const startedAt = useRef(Date.now());
  const mutedAtStart = useRef(muted);
  const [activated, setActivated] = useState(autoPlay);
  const [failed, setFailed] = useState(false);
  const [iframeSrc, setIframeSrc] = useState(() =>
    activated && parsed && parsed.provider !== 'file'
      ? iframeSrcFor(parsed.embedUrl, muted, loop, parsed.provider, parsed.id)
      : '',
  );

  useEffect(() => {
    mutedAtStart.current = muted;
  }, [muted]);

  useEffect(() => {
    if (autoPlay) setActivated(true);
    setFailed(false);
  }, [autoPlay, url]);

  useEffect(() => {
    if (!activated || !parsed || parsed.provider === 'file') return;
    setIframeSrc(iframeSrcFor(parsed.embedUrl, mutedAtStart.current, loop, parsed.provider, parsed.id));
  }, [activated, parsed?.provider, parsed?.id, parsed?.embedUrl, loop]);

  useEffect(() => {
    if (!activated || parsed?.provider === 'file') return;
    startedAt.current = Date.now();
    const timer = window.setInterval(() => {
      onProgress?.(Math.round((Date.now() - startedAt.current) / 1000));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activated, onProgress, parsed?.provider, url]);

  useEffect(() => {
    if (!activated || !parsed || parsed.provider === 'file' || parsed.provider === 'youtube') return;
    setIframeSrc(iframeSrcFor(parsed.embedUrl, muted, loop, parsed.provider, parsed.id));
  }, [muted, activated, parsed?.provider, parsed?.id, parsed?.embedUrl, loop]);

  const sendYouTubeCommand = useCallback((func: 'mute' | 'unMute') => {
    iframeRef.current?.contentWindow?.postMessage(
      JSON.stringify({ event: 'command', func, args: [] }),
      '*',
    );
  }, []);

  useEffect(() => {
    if (!activated || parsed?.provider !== 'youtube') return;
    sendYouTubeCommand(muted ? 'mute' : 'unMute');
  }, [activated, muted, parsed?.provider, sendYouTubeCommand]);

  useEffect(() => {
    const element = videoRef.current;
    if (!element) return;
    element.muted = muted;
    if (paused) {
      element.pause();
    } else if (autoPlay) {
      void element.play().catch(() => undefined);
    }
  }, [autoPlay, muted, paused]);

  if (!parsed) {
    return (
      <div className={`flex w-full flex-col items-center justify-center gap-2 bg-black p-6 text-center text-sm text-slate-300 ${aspectClass(aspect)} ${className}`}>
        <p className="font-semibold text-white">Vídeo não reproduzível</p>
        <p>Este link não suporta incorporação. A loja deve substituir o link antes da distribuição.</p>
      </div>
    );
  }

  if (parsed.provider === 'file') {
    if (failed) {
      return (
        <div className={`flex w-full flex-col items-center justify-center gap-2 bg-black p-6 text-center text-sm text-slate-300 ${aspectClass(aspect)} ${className}`}>
          <p className="font-semibold text-white">Vídeo indisponível</p>
          <p>O ficheiro não carregou. A visualização não conta como concluída.</p>
        </div>
      );
    }
    return (
      <video
        ref={videoRef}
        className={`${aspectClass(aspect)} w-full bg-black object-contain ${className}`}
        src={parsed.embedUrl}
        controls={controls}
        autoPlay={autoPlay}
        muted={muted}
        loop={loop}
        playsInline
        preload="metadata"
        onEnded={onEnded}
        onError={() => setFailed(true)}
        onTimeUpdate={(event) => onProgress?.(event.currentTarget.currentTime)}
        aria-label={title}
      />
    );
  }

  if (!activated) {
    return (
      <div className={className}>
        <Poster url={url} title={title} onPlay={() => setActivated(true)} aspect={aspect} />
      </div>
    );
  }

  return (
    <iframe
      ref={iframeRef}
      key={iframeSrc}
      className={`${aspectClass(aspect)} w-full bg-black ${className}`}
      src={iframeSrc}
      title={title}
      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
      allowFullScreen
      referrerPolicy="strict-origin-when-cross-origin"
      onLoad={() => {
        if (parsed.provider === 'youtube') sendYouTubeCommand(muted ? 'mute' : 'unMute');
      }}
    />
  );
}
