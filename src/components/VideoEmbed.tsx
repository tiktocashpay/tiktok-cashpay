import { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, Play } from 'lucide-react';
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
  if (parsed?.provider === 'tiktok') {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-[radial-gradient(circle_at_50%_25%,#1f2937_0%,#050507_70%)] px-6 text-center">
        <span className="text-[10px] font-bold uppercase tracking-[0.28em] text-[#25f4ee]">TikTok CashPay</span>
        <span className="text-xs font-semibold text-white/65">Banco de anúncios</span>
        <span className="sr-only">{alt}</span>
      </div>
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
  active?: boolean;
  preload?: boolean;
}

function iframeSrcFor(
  url: string,
  muted: boolean,
  loop: boolean,
  parsedProvider: string,
  parsedId: string,
  controls: boolean,
) {
  const next = new URL(url);
  next.searchParams.set('autoplay', '1');
  if (parsedProvider === 'youtube') {
    next.searchParams.set('mute', muted ? '1' : '0');
    next.searchParams.set('rel', '0');
    next.searchParams.set('playsinline', '1');
    next.searchParams.set('enablejsapi', '1');
    next.searchParams.set('modestbranding', '1');
    next.searchParams.set('iv_load_policy', '3');
    if (!controls) {
      next.searchParams.set('controls', '0');
      next.searchParams.set('disablekb', '1');
      next.searchParams.set('fs', '0');
    }
    if (loop) {
      next.searchParams.set('loop', '1');
      next.searchParams.set('playlist', parsedId);
    }
    if (typeof window !== 'undefined') next.searchParams.set('origin', window.location.origin);
  } else if (parsedProvider === 'vimeo') {
    next.searchParams.set('muted', muted ? '1' : '0');
    next.searchParams.set('title', '0');
    next.searchParams.set('byline', '0');
    next.searchParams.set('portrait', '0');
    next.searchParams.set('dnt', '1');
    if (!controls) next.searchParams.set('controls', '0');
    if (loop) next.searchParams.set('loop', '1');
  } else if (parsedProvider === 'tiktok') {
    next.searchParams.set('muted', muted ? '1' : '0');
    next.searchParams.set('loop', loop ? '1' : '0');
    next.searchParams.set('controls', controls ? '1' : '0');
    next.searchParams.set('progress_bar', controls ? '1' : '0');
    next.searchParams.set('play_button', controls ? '1' : '0');
    next.searchParams.set('volume_control', controls ? '1' : '0');
    next.searchParams.set('fullscreen_button', controls ? '1' : '0');
    next.searchParams.set('timestamp', controls ? '1' : '0');
    next.searchParams.set('music_info', '0');
    next.searchParams.set('description', '0');
    next.searchParams.set('rel', '0');
    next.searchParams.set('native_context_menu', controls ? '1' : '0');
    next.searchParams.set('closed_caption', '0');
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
  active = true,
  preload = false,
}: VideoEmbedProps) {
  const parsed = parseVideoUrl(url);
  const videoRef = useRef<HTMLVideoElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const startedAt = useRef(Date.now());
  const effectiveMuted = muted || (preload && !active);
  const [activated, setActivated] = useState(autoPlay || preload);
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);
  const [iframeSrc, setIframeSrc] = useState(() =>
    (autoPlay || preload) && parsed && parsed.provider !== 'file'
      ? iframeSrcFor(parsed.embedUrl, effectiveMuted, loop, parsed.provider, parsed.id, controls)
      : '',
  );

  const sendYouTubeCommand = useCallback((func: 'mute' | 'unMute' | 'playVideo' | 'seekTo', args: unknown[] = []) => {
    iframeRef.current?.contentWindow?.postMessage(
      JSON.stringify({ event: 'command', func, args }),
      '*',
    );
  }, []);

  const sendTikTokCommand = useCallback((type: 'play' | 'pause' | 'mute' | 'unMute' | 'seekTo', value: number | null = null) => {
    iframeRef.current?.contentWindow?.postMessage({ 'x-tiktok-player': true, type, value }, '*');
  }, []);

  useEffect(() => {
    if (autoPlay) setActivated(true);
    setFailed(false);
    setReady(false);
  }, [autoPlay, url]);

  useEffect(() => {
    setReady(false);
  }, [iframeSrc]);

  useEffect(() => {
    if (!activated || !parsed || parsed.provider === 'file') return;
    setIframeSrc(iframeSrcFor(parsed.embedUrl, effectiveMuted, loop, parsed.provider, parsed.id, controls));
  }, [activated, parsed?.provider, parsed?.id, parsed?.embedUrl, loop, controls]);

  useEffect(() => {
    if (!activated || !active || parsed?.provider === 'file' || parsed?.provider === 'tiktok') return;
    startedAt.current = Date.now();
    const timer = window.setInterval(() => {
      onProgress?.(Math.round((Date.now() - startedAt.current) / 1000));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activated, active, onProgress, parsed?.provider, url]);

  useEffect(() => {
    if (!activated || !parsed) return;
    if (parsed.provider === 'youtube') {
      sendYouTubeCommand(effectiveMuted ? 'mute' : 'unMute');
    } else if (parsed.provider === 'tiktok') {
      sendTikTokCommand(effectiveMuted ? 'mute' : 'unMute');
    } else if (parsed.provider === 'vimeo') {
      setIframeSrc(iframeSrcFor(parsed.embedUrl, effectiveMuted, loop, parsed.provider, parsed.id, controls));
    }
  }, [muted, active, preload, activated, parsed?.provider, parsed?.embedUrl, parsed?.id, loop, controls, sendYouTubeCommand, sendTikTokCommand]);

  useEffect(() => {
    if (!activated || !active) return;
    if (parsed?.provider === 'youtube') {
      sendYouTubeCommand('seekTo', [0, true]);
      sendYouTubeCommand('playVideo');
    } else if (parsed?.provider === 'tiktok') {
      sendTikTokCommand('seekTo', 0);
      sendTikTokCommand('play');
    }
  }, [active, activated, parsed?.provider, sendYouTubeCommand, sendTikTokCommand]);

  useEffect(() => {
    if (!activated || parsed?.provider !== 'tiktok' || !active) return;
    sendTikTokCommand(paused ? 'pause' : 'play');
  }, [paused, active, activated, parsed?.provider, sendTikTokCommand]);

  useEffect(() => {
    if (!activated || parsed?.provider !== 'tiktok') return;
    const onMessage = (event: MessageEvent) => {
      if (event.source !== iframeRef.current?.contentWindow) return;
      const data = event.data as { 'x-tiktok-player'?: boolean; type?: string; value?: unknown } | null;
      if (!data || data['x-tiktok-player'] !== true) return;
      if (data.type === 'onPlayerReady') {
        setReady(true);
        sendTikTokCommand(effectiveMuted ? 'mute' : 'unMute');
        if (active) {
          sendTikTokCommand('seekTo', 0);
          sendTikTokCommand(paused ? 'pause' : 'play');
        }
      } else if (data.type === 'onCurrentTime' && active) {
        const value = data.value as { currentTime?: unknown } | null;
        if (typeof value?.currentTime === 'number') onProgress?.(Math.round(value.currentTime));
      } else if (data.type === 'onStateChange' && active && data.value === 0) {
        onEnded?.();
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [activated, active, parsed?.provider, effectiveMuted, paused, onProgress, onEnded, sendTikTokCommand]);

  useEffect(() => {
    if (!activated || parsed?.provider !== 'tiktok' || ready) return;
    const timer = window.setTimeout(() => setReady(true), 8000);
    return () => window.clearTimeout(timer);
  }, [activated, parsed?.provider, iframeSrc, ready]);

  useEffect(() => {
    const element = videoRef.current;
    if (!element) return;
    element.muted = effectiveMuted;
    if (paused) {
      element.pause();
    } else if (autoPlay || preload) {
      void element.play().catch(() => undefined);
    }
  }, [autoPlay, preload, effectiveMuted, paused]);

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
        autoPlay={autoPlay || preload}
        muted={effectiveMuted}
        loop={loop}
        playsInline
        preload="metadata"
        onEnded={active ? onEnded : undefined}
        onError={() => setFailed(true)}
        onTimeUpdate={active ? (event) => onProgress?.(event.currentTarget.currentTime) : undefined}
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
    <div className={`relative overflow-hidden bg-black ${className}`}>
      <iframe
        ref={iframeRef}
        key={iframeSrc}
        className={`${aspectClass(aspect)} block w-full bg-black ${controls ? '' : 'pointer-events-none select-none'}`}
        src={iframeSrc}
        title={title}
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
        allowFullScreen={controls}
        tabIndex={controls ? 0 : -1}
        referrerPolicy="strict-origin-when-cross-origin"
        onLoad={() => {
          if (parsed.provider === 'youtube') sendYouTubeCommand(effectiveMuted ? 'mute' : 'unMute');
          if (parsed.provider !== 'tiktok') setReady(true);
        }}
      />
      {!ready && active && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[#050507] text-white">
          <span className="text-[10px] font-bold uppercase tracking-[0.28em] text-[#25f4ee]">TikTok CashPay</span>
          <Loader2 className="h-7 w-7 animate-spin text-[#fe2c55]" />
          <p className="text-xs font-semibold text-white/65">A carregar do banco de anúncios…</p>
        </div>
      )}
    </div>
  );
}
