import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Flag, Play, RotateCcw, SkipForward, Store } from 'lucide-react';
import type { Ad } from '../types';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { formatMoney } from '../lib/format';
import { parseVideoUrl } from '../lib/validation';
import { PublicLayout } from '../components/PublicLayout';
import { VideoEmbed } from '../components/VideoEmbed';
import { Badge, Button, Card, EmptyState } from '../components/ui';

function viewerRef() {
  const key = 'publyx.viewer';
  let value = localStorage.getItem(key);
  if (!value) {
    value =
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `viewer-${Math.random().toString(36).slice(2)}`;
    localStorage.setItem(key, value);
  }
  return value;
}

type Phase = 'idle' | 'loading' | 'playing' | 'done' | 'empty' | 'unplayable';

export function Audience() {
  const { user } = useAuth();
  const [phase, setPhase] = useState<Phase>('idle');
  const [ad, setAd] = useState<Ad | null>(null);
  const [message, setMessage] = useState('');
  const watched = useRef(0);
  const finished = useRef(false);
  const sessionToken = useRef('');

  useEffect(() => {
    if (user) void api.linkViewerRef(viewerRef()).catch(() => undefined);
  }, [user]);

  async function load() {
    setPhase('loading');
    setMessage('');
    try {
      const next = await api.nextAd(viewerRef());
      if (!next) {
        sessionToken.current = '';
        setPhase('empty');
        setMessage('Sem anúncios elegíveis neste momento. Volte mais tarde.');
        return;
      }
      sessionToken.current = next.token;
      if (!parseVideoUrl(next.ad.video_url)) {
        setAd(next.ad);
        setPhase('unplayable');
        setMessage(
          'Este link não suporta reprodução incorporada. A visualização não é contada como concluída.',
        );
        return;
      }
      watched.current = 0;
      finished.current = false;
      setAd(next.ad);
      setPhase('playing');
    } catch (err) {
      setPhase('empty');
      setMessage(err instanceof Error ? err.message : 'Não foi possível carregar um anúncio.');
    }
  }

  useEffect(() => {
    if (!ad) return;
    return () => {
      if (!finished.current && sessionToken.current) {
        void api
          .recordAdEvent(ad.id, 'abandon', watched.current, viewerRef(), sessionToken.current)
          .catch(() => undefined);
      }
    };
  }, [ad]);

  async function finish(kind: 'complete' | 'abandon' | 'complaint') {
    if (!ad) return;
    finished.current = true;
    try {
      await api.recordAdEvent(ad.id, kind, watched.current, viewerRef(), sessionToken.current);
    } catch {
      /* o evento é melhor esforço */
    }
    setAd(null);
    setPhase('done');
    setMessage(
      kind === 'complete'
        ? 'Conclusão registada. Obrigado.'
        : kind === 'complaint'
          ? 'Reclamação registada para revisão.'
          : 'Anúncio saltado.',
    );
  }

  return (
    <PublicLayout>
      <div className="container-page py-8">
        <div className="mx-auto max-w-3xl">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h1 className="text-2xl font-bold text-navy-900">Ver anúncios</h1>
              <p className="mt-1 text-sm text-slate-600">
                Sessão de audiência com controlo de frequência e métricas observáveis.
              </p>
            </div>
            <Badge label="Distribuição PUBLYX" tone="info" />
          </div>

          {phase === 'idle' && (
            <Card className="mt-6 p-6 text-center">
              <p className="mx-auto max-w-md text-sm leading-relaxed text-slate-600">
                Vai ver um anúncio aprovado e ativo de uma loja verificada. O tempo de visualização e os eventos
                (conclusão, abandono, reclamação) são registados de forma agregada.
              </p>
              <Button className="mt-5" onClick={load}>
                <Play className="h-4 w-4" /> Começar a ver
              </Button>
            </Card>
          )}

          {phase === 'loading' && (
            <Card className="mt-6 flex items-center justify-center gap-3 p-12 text-sm text-slate-600">
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-navy-700 border-t-transparent" />
              A escolher o próximo anúncio…
            </Card>
          )}

          {phase === 'empty' && (
            <div className="mt-6">
              <EmptyState
                title="Sem anúncio disponível"
                description={message}
                action={
                  <Button variant="secondary" onClick={load}>
                    <RotateCcw className="h-4 w-4" /> Tentar novamente
                  </Button>
                }
              />
            </div>
          )}

          {phase === 'unplayable' && (
            <div className="mt-6">
              <EmptyState
                title="Vídeo indisponível"
                description={message}
                action={
                  <Button variant="secondary" onClick={load}>
                    <RotateCcw className="h-4 w-4" /> Tentar outro anúncio
                  </Button>
                }
              />
            </div>
          )}

          {phase === 'done' && (
            <Card className="mt-6 p-6 text-center">
              <p className="text-sm font-medium text-navy-900">{message}</p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <Button onClick={load}>
                  <Play className="h-4 w-4" /> Ver outro anúncio
                </Button>
                {user && (
                  <Link to="/app/atividade">
                    <Button variant="secondary">Ver a minha atividade</Button>
                  </Link>
                )}
              </div>
            </Card>
          )}

          {phase === 'playing' && ad && (
            <div className="mt-6">
              <Card className="overflow-hidden">
                <div className="bg-black">
                  <VideoEmbed
                    url={ad.video_url}
                    title={ad.title}
                    onProgress={(seconds) => {
                      watched.current = seconds;
                    }}
                    onEnded={() => void finish('complete')}
                  />
                </div>
                <div className="p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-lg font-bold text-navy-900">{ad.title}</p>
                      <p className="mt-1 flex items-center gap-1 text-sm text-slate-600">
                        <Store className="h-4 w-4" /> {ad.external_company_name ?? ad.store_name} · {ad.category}
                      </p>
                    </div>
                    <p className="text-lg font-bold text-navy-900">
                      {ad.is_external ? 'Publicidade externa' : formatMoney(ad.price, ad.currency)}
                    </p>
                  </div>
                  <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-slate-600">{ad.description}</p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Button variant="secondary" onClick={() => void finish('abandon')}>
                      <SkipForward className="h-4 w-4" /> Saltar
                    </Button>
                    <Button variant="ghost" onClick={() => void finish('complaint')}>
                      <Flag className="h-4 w-4" /> Reportar
                    </Button>
                  </div>
                  <p className="mt-3 text-xs text-slate-500">
                    {parseVideoUrl(ad.video_url)?.provider === 'file'
                      ? 'A conclusão é registada quando o vídeo chega ao fim.'
                      : 'Este player externo não expõe o fim da reprodução; a conclusão não é registada automaticamente.'}
                  </p>
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
                    <Link to={`/anuncio/${ad.id}`} className="font-medium text-navy-800 hover:underline">
                      Ver detalhe da oferta
                    </Link>
                    <Link to={`/loja/${ad.store_slug}`} className="font-medium text-navy-800 hover:underline">
                      Visitar loja
                    </Link>
                  </div>
                </div>
              </Card>
              <p className="mt-3 text-center text-xs text-slate-500">
                Só anúncios aprovados e elegíveis entram nesta seleção. Links não reproduzíveis são excluídos.
              </p>
            </div>
          )}
        </div>
      </div>
    </PublicLayout>
  );
}
