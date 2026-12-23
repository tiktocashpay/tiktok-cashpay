import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  ChevronDown,
  ExternalLink,
  Flag,
  Info,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Store as StoreIcon,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { AdSession } from '../types';
import { api } from '../lib/api';
import { formatMoney } from '../lib/format';
import { useToast } from '../lib/toast';
import { parseVideoUrl } from '../lib/validation';
import { getViewerRef } from '../lib/viewer';
import { VideoEmbed, VideoThumbnail } from './VideoEmbed';
import { Button } from './ui';

function StoreAvatar({ name }: { name: string }) {
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
  return (
    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/25 bg-[#fe2c55] text-sm font-extrabold text-white shadow-lg">
      {initials || 'P'}
    </span>
  );
}

function Action({
  label,
  ariaLabel,
  pressed,
  onClick,
  href,
  children,
}: {
  label: string;
  ariaLabel?: string;
  pressed?: boolean;
  onClick?: () => void;
  href?: string;
  children: ReactNode;
}) {
  const className =
    'flex w-14 flex-col items-center gap-1 text-[10px] font-semibold text-white/90 transition hover:text-[#25f4ee] active:scale-95';
  if (href) {
    return (
      <Link to={href} className={className} aria-label={ariaLabel ?? label}>
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-black/55 backdrop-blur">{children}</span>
        <span>{label}</span>
      </Link>
    );
  }
  return (
    <button
      type="button"
      onClick={onClick}
      className={className}
      aria-label={ariaLabel ?? label}
      aria-pressed={pressed}
    >
      <span className="flex h-11 w-11 items-center justify-center rounded-full bg-black/55 backdrop-blur">{children}</span>
      <span>{label}</span>
    </button>
  );
}

function FeedSlide({
  session,
  active,
  preload,
  muted,
  paused,
  onProgress,
  onEnded,
  onToggleMute,
  onTogglePause,
  onReport,
  onSkip,
}: {
  session: AdSession;
  active: boolean;
  preload: boolean;
  muted: boolean;
  paused: boolean;
  onProgress: (seconds: number) => void;
  onEnded: () => void;
  onToggleMute: () => void;
  onTogglePause: () => void;
  onReport: () => void;
  onSkip: () => void;
}) {
  const { ad } = session;
  const parsed = parseVideoUrl(ad.video_url);
  const advertiser = ad.external_company_name ?? ad.store_name;
  const paid = session.feed_type === 'paid';
  const canPause = parsed?.provider === 'file' || parsed?.provider === 'tiktok';
  const unplayable = !parsed;

  return (
    <article className="relative h-[100dvh] w-full snap-start overflow-hidden bg-[#050507] text-white">
      <div className="absolute inset-0">
        {(active || preload) && !unplayable ? (
          <>
            <VideoEmbed
              url={ad.video_url}
              title={ad.title}
              aspect="fill"
              autoPlay
              active={active}
              preload={preload}
              muted={muted}
              paused={active && paused && canPause}
              controls={false}
              onProgress={onProgress}
              onEnded={onEnded}
              className="h-full w-full"
            />
            {active && parsed?.provider === 'tiktok' && (
              <button
                type="button"
                onClick={onTogglePause}
                aria-label={paused ? 'Reproduzir vídeo' : 'Pausar vídeo'}
                className="absolute inset-0 z-[1] cursor-default"
              />
            )}
          </>
        ) : unplayable ? (
          <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-[#050507] px-8 text-center">
            <p className="text-lg font-bold">Vídeo indisponível</p>
            <p className="max-w-sm text-sm text-slate-300">
              Este link não pode ser reproduzido no feed. A visualização não conta como concluída.
            </p>
          </div>
        ) : (
          <div className="h-full w-full opacity-70">
            <VideoThumbnail url={ad.video_url} alt={ad.title} />
          </div>
        )}
      </div>

      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/75 via-transparent to-black/95" />

      <div className="absolute left-3 flex items-center gap-2 rounded-full bg-black/55 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-white/90 backdrop-blur" style={{ top: 'max(0.75rem, env(safe-area-inset-top))' }}>
        <span className="h-1.5 w-1.5 rounded-full bg-[#fe2c55]" />
        TikTok CashPay
        <span className="text-white/50">·</span>
        {paid ? 'Feed pago' : 'Publicidade'}
        <span className="text-white/50">·</span>
        <span className="text-[#25f4ee]">{ad.category}</span>
      </div>
      {paid && (
        <div className="absolute right-3 rounded-full bg-emerald-500/90 px-3 py-1.5 text-[11px] font-extrabold text-white shadow-lg backdrop-blur" style={{ top: 'max(0.75rem, env(safe-area-inset-top))' }}>
          +{formatMoney(session.paid_reward_amount ?? 0, session.paid_reward_currency ?? 'AOA')}
          {session.remaining_today != null && <span className="ml-1 font-semibold text-white/80">· {session.remaining_today} hoje</span>}
        </div>
      )}

      <div className="absolute inset-x-0 bottom-0 z-10 flex items-end justify-between gap-3 px-4 pb-24 sm:px-6 lg:px-10">
        <div className="min-w-0 max-w-xl space-y-2 pb-1">
          <div className="flex items-center gap-2.5">
            <StoreAvatar name={advertiser} />
            <div className="min-w-0">
              <Link to={`/loja/${ad.store_slug}`} className="block truncate text-sm font-bold text-white hover:text-[#25f4ee]">
                {advertiser}
              </Link>
              <p className="text-[11px] text-white/70">{ad.is_external ? 'Anunciante externo' : 'Loja TikTok CashPay'}</p>
            </div>
          </div>
          <h1 className="line-clamp-2 text-xl font-extrabold leading-tight text-white sm:text-2xl">{ad.title}</h1>
          <p className="line-clamp-2 max-w-lg text-sm leading-relaxed text-white/80">{ad.description}</p>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-white/85">
              {ad.is_external ? 'Publicidade externa' : formatMoney(ad.price, ad.currency)}
            </span>
            <Link to={`/anuncio/${ad.id}`} className="text-[11px] font-semibold text-[#25f4ee] hover:underline">
              Ver detalhe
            </Link>
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={onSkip}
              className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-[11px] font-semibold text-white/90 backdrop-blur transition hover:bg-white/20"
            >
              <ChevronDown className="h-3.5 w-3.5" /> Próximo
            </button>
            <Link
              to={`/loja/${ad.store_slug}`}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#fe2c55] px-3 py-1.5 text-[11px] font-bold text-white transition hover:bg-[#ff3d63]"
            >
              <StoreIcon className="h-3.5 w-3.5" /> Visitar loja
            </Link>
          </div>
        </div>

        <div className="flex shrink-0 flex-col items-center gap-3 pb-1">
          <Action label="Loja" href={`/loja/${ad.store_slug}`}>
            <StoreIcon className="h-5 w-5" />
          </Action>
          <Action label="Detalhe" href={`/anuncio/${ad.id}`}>
            <Info className="h-5 w-5" />
          </Action>
          {canPause && (
            <Action label={paused ? 'Reproduzir' : 'Pausar'} onClick={onTogglePause}>
              {paused ? <Play className="h-5 w-5" /> : <Pause className="h-5 w-5" />}
            </Action>
          )}
          <Action
            label={muted ? 'Som' : 'Mudo'}
            ariaLabel={muted ? 'Ativar som do vídeo' : 'Desativar som do vídeo'}
            pressed={!muted}
            onClick={onToggleMute}
          >
            {muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
          </Action>
          <Action label="Reportar" onClick={onReport}>
            <Flag className="h-5 w-5" />
          </Action>
          <Link
            to={`/anuncio/${ad.id}`}
            aria-label="Abrir anúncio"
            className="mt-1 flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-white/10 text-white/80 backdrop-blur hover:text-[#25f4ee]"
          >
            <ExternalLink className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </article>
  );
}

export function AdFeed() {
  const { push } = useToast();
  const [sessions, setSessions] = useState<AdSession[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [end, setEnd] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [muted, setMuted] = useState(true);
  const [paused, setPaused] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const sessionsRef = useRef<AdSession[]>([]);
  const activeRef = useRef(0);
  const loadingRef = useRef(false);
  const endRef = useRef(false);
  const seenRef = useRef(new Set<string>());
  const watchedRef = useRef(new Map<string, number>());
  const finishedRef = useRef(new Set<string>());
  const paidModeRef = useRef(false);

  const recordTerminal = useCallback((session: AdSession | undefined, event: 'complete' | 'abandon' | 'complaint') => {
    if (!session || finishedRef.current.has(session.ad.id)) return;
    finishedRef.current.add(session.ad.id);
    const seconds = watchedRef.current.get(session.ad.id) ?? 0;
    void api.recordAdEvent(session.ad.id, event, seconds, getViewerRef(), session.token).catch(() => undefined);
  }, []);

  const loadNext = useCallback(async () => {
    if (loadingRef.current || endRef.current) return;
    loadingRef.current = true;
    setLoading(true);
    setLoadError('');
    try {
      let session: AdSession | null = null;
      if (paidModeRef.current && typeof api.nextPaidAd === 'function') {
        session = await api.nextPaidAd(getViewerRef());
        if (!session) session = await api.nextAd(getViewerRef());
      } else {
        session = await api.nextAd(getViewerRef());
      }
      if (!session || seenRef.current.has(session.ad.id)) {
        endRef.current = true;
        setEnd(true);
        return;
      }
      seenRef.current.add(session.ad.id);
      setSessions((previous) => {
        const next = [...previous, session];
        sessionsRef.current = next;
        return next;
      });
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Não foi possível carregar o próximo anúncio.');
    } finally {
      loadingRef.current = false;
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void api.linkViewerRef(getViewerRef()).catch(() => undefined);
    void (async () => {
      try {
        if (typeof api.myViewerPackage === 'function') {
          const state = await api.myViewerPackage();
          if (active && state?.active && state.feed_enabled) {
            paidModeRef.current = true;
          }
        }
      } catch {
        // Sem sessão ou sem pacote, o feed grátis continua disponível.
      }
      if (active) await loadNext();
    })();
    return () => {
      active = false;
    };
  }, [loadNext]);

  useEffect(() => {
    if (!sessions.length || end || loadError) return;
    if (activeIndex >= sessions.length - 1) void loadNext();
  }, [activeIndex, end, loadError, loadNext, sessions.length]);

  useEffect(() => {
    const previous = activeRef.current;
    activeRef.current = activeIndex;
    if (previous === activeIndex) return;
    const previousSession = sessionsRef.current[previous];
    recordTerminal(previousSession, 'abandon');
    setPaused(false);
  }, [activeIndex, recordTerminal]);

  useEffect(() => {
    return () => {
      recordTerminal(sessionsRef.current[activeRef.current], 'abandon');
    };
  }, [recordTerminal]);

  function handleScroll() {
    const container = containerRef.current;
    if (!container) return;
    const height = container.clientHeight;
    if (!height) return;
    const next = Math.round(container.scrollTop / height);
    if (next >= 0 && next <= sessionsRef.current.length) {
      setActiveIndex((current) => (current === next ? current : next));
    }
  }

  function scrollToIndex(index: number) {
    const container = containerRef.current;
    if (!container) return;
    const next = Math.max(0, Math.min(index, sessionsRef.current.length - 1));
    container.scrollTo({ top: next * container.clientHeight, behavior: 'smooth' });
  }

  async function goNext() {
    const current = sessionsRef.current[activeRef.current];
    recordTerminal(current, 'abandon');
    const nextIndex = activeRef.current + 1;
    if (nextIndex < sessionsRef.current.length) {
      scrollToIndex(nextIndex);
      return;
    }
    await loadNext();
    if (sessionsRef.current.length > nextIndex) scrollToIndex(nextIndex);
  }

  async function handleEnded() {
    const current = sessionsRef.current[activeRef.current];
    recordTerminal(current, 'complete');
    setPaused(false);
    const nextIndex = activeRef.current + 1;
    window.setTimeout(() => {
      if (nextIndex < sessionsRef.current.length) scrollToIndex(nextIndex);
      else void loadNext().then(() => {
        if (sessionsRef.current.length > nextIndex) scrollToIndex(nextIndex);
      });
    }, 350);
  }

  function handleReport() {
    const current = sessionsRef.current[activeRef.current];
    recordTerminal(current, 'complaint');
    push('Reclamação registada para revisão.', 'success');
    void goNext();
  }

  if (loading && !sessions.length) {
    return (
      <div className="flex h-[100dvh] w-full items-center justify-center bg-[#050507] text-white">
        <div className="flex flex-col items-center gap-4">
          <span className="flex h-16 w-16 items-center justify-center rounded-full border border-[#25f4ee]/40 bg-[#25f4ee]/10 text-[#25f4ee]">
            <Loader2 className="h-7 w-7 animate-spin" />
          </span>
          <p className="text-sm font-semibold tracking-wide text-white/80">A preparar o feed TikTok CashPay…</p>
        </div>
      </div>
    );
  }

  if (!sessions.length) {
    return (
      <div className="flex h-[100dvh] w-full items-center justify-center bg-[#050507] px-5 text-white">
        <div className="max-w-md text-center">
          <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#25f4ee]">Feed TikTok CashPay</p>
          <h1 className="mt-3 text-2xl font-extrabold">Ainda não há anúncios pagos elegíveis</h1>
          <p className="mt-2 text-sm leading-relaxed text-white/70">
            {loadError || 'O feed só distribui anúncios pagos: pacotes confirmados e campanhas externas com pagamento confirmado. Volte mais tarde ou explore o Marketplace.'}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Button variant="secondary" onClick={() => void loadNext()}>
              <RotateCcw className="h-4 w-4" /> Tentar novamente
            </Button>
            <Link to="/mercado">
              <Button className="bg-[#fe2c55] text-white hover:bg-[#ff3d63]">Explorar Marketplace</Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      onScroll={handleScroll}
      aria-label="Feed de anúncios"
      className="h-[100dvh] w-full snap-y snap-mandatory overflow-y-auto overscroll-y-contain bg-[#050507]"
      style={{ scrollbarWidth: 'none' }}
    >
      {sessions.map((session, index) => (
        <FeedSlide
          key={session.ad.id}
          session={session}
          active={index === activeIndex}
          preload={index === activeIndex + 1}
          muted={muted}
          paused={paused}
          onProgress={(seconds) => watchedRef.current.set(session.ad.id, seconds)}
          onEnded={handleEnded}
          onToggleMute={() => setMuted((value) => !value)}
          onTogglePause={() => setPaused((value) => !value)}
          onReport={handleReport}
          onSkip={() => void goNext()}
        />
      ))}
      {end && (
        <div className="flex h-[100dvh] w-full snap-start flex-col items-center justify-center gap-4 bg-[#050507] px-6 text-center text-white">
          <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#25f4ee]">Fim do feed</p>
          <h2 className="text-2xl font-extrabold">Já viu os anúncios elegíveis deste momento.</h2>
          <p className="max-w-sm text-sm text-white/70">
            Novos anúncios podem entrar na distribuição quando os limites forem renovados.
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <Link to="/app/atividade">
              <Button variant="secondary">Ver atividade</Button>
            </Link>
            <Link to="/mercado">
              <Button className="bg-[#fe2c55] text-white hover:bg-[#ff3d63]">Marketplace</Button>
            </Link>
          </div>
        </div>
      )}
      {!end && (loadingRef.current || loadError) && (
        <div className="pointer-events-none fixed bottom-28 left-1/2 z-20 -translate-x-1/2 rounded-full bg-black/80 px-3 py-1.5 text-[11px] text-white/80 backdrop-blur">
          {loadError ? (
            <button type="button" className="pointer-events-auto flex items-center gap-1.5" onClick={() => void loadNext()}>
              <RotateCcw className="h-3.5 w-3.5" /> Tentar carregar mais
            </button>
          ) : (
            <span className="flex items-center gap-1.5">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> A carregar…
            </span>
          )}
        </div>
      )}
    </div>
  );
}
