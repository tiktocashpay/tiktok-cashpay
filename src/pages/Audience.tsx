import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Flag, Play, RotateCcw, SkipForward, Store, Upload } from 'lucide-react';
import type { Ad, AdTaskType } from '../types';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { formatMoney } from '../lib/format';
import { parseVideoUrl } from '../lib/validation';
import { getViewerRef } from '../lib/viewer';
import { PublicLayout } from '../components/PublicLayout';
import { VideoEmbed } from '../components/VideoEmbed';
import { Badge, Button, Card, EmptyState, Modal } from '../components/ui';

type Phase = 'idle' | 'loading' | 'preview' | 'playing' | 'done' | 'empty' | 'unplayable';

export function Audience() {
  const { user } = useAuth();
  const [phase, setPhase] = useState<Phase>('idle');
  const [ad, setAd] = useState<Ad | null>(null);
  const [message, setMessage] = useState('');
  const [taskType, setTaskType] = useState<AdTaskType>('view');
  const [rewardUsd, setRewardUsd] = useState(0);
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [proofNote, setProofNote] = useState('');
  const [proofBusy, setProofBusy] = useState(false);
  const [signupPrompt, setSignupPrompt] = useState(false);
  const anonViews = useRef(0);
  const promptShown = useRef(false);
  const watched = useRef(0);
  const finished = useRef(false);
  const sessionToken = useRef('');

  useEffect(() => {
    if (user) void api.linkViewerRef(getViewerRef()).catch(() => undefined);
  }, [user]);

  useEffect(() => {
    const stored = Number(window.sessionStorage.getItem('cashpay_anon_views') ?? '0');
    anonViews.current = Number.isFinite(stored) ? stored : 0;
  }, []);

  async function load() {
    setPhase('loading');
    setMessage('');
    try {
      const next = await api.nextAd(getViewerRef());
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
      setTaskType(next.task_type ?? next.ad.task_type ?? 'view');
      setRewardUsd(next.reward_usd ?? next.ad.task_reward_usd ?? 0);
      setProofFile(null);
      setProofNote('');
      setPhase('preview');
    } catch (err) {
      setPhase('empty');
      setMessage(err instanceof Error ? err.message : 'Não foi possível carregar um anúncio.');
    }
  }

  function startTask() {
    watched.current = 0;
    finished.current = false;
    setPhase('playing');
  }

  async function sendProof() {
    if (!ad || !proofFile) {
      setMessage('Anexe a prova antes de enviar.');
      return;
    }
    setProofBusy(true);
    try {
      await api.submitAdTaskProof(ad.id, taskType, proofFile.name, proofFile, proofNote);
      setMessage('Prova enviada. A equipa valida antes de pagar.');
      setProofFile(null);
      setProofNote('');
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Não foi possível enviar a prova.');
    } finally {
      setProofBusy(false);
    }
  }

  useEffect(() => {
    if (!ad) return;
    return () => {
      if (!finished.current && sessionToken.current) {
        void api
          .recordAdEvent(ad.id, 'abandon', watched.current, getViewerRef(), sessionToken.current)
          .catch(() => undefined);
      }
    };
  }, [ad]);

  async function finish(kind: 'complete' | 'abandon' | 'complaint') {
    if (!ad) return;
    finished.current = true;
    try {
      await api.recordAdEvent(ad.id, kind, watched.current, getViewerRef(), sessionToken.current);
    } catch {
      /* o evento é melhor esforço */
    }
    if (!user && kind === 'complete') {
      anonViews.current += 1;
      window.sessionStorage.setItem('cashpay_anon_views', String(anonViews.current));
      if (anonViews.current >= 3 && !promptShown.current) {
        promptShown.current = true;
        setSignupPrompt(true);
      }
    }
    if (taskType === 'view' || kind !== 'complete') {
      setAd(null);
    }
    setPhase('done');
    setMessage(
      kind === 'complete'
        ? taskType === 'view'
          ? 'Conclusão registada. Obrigado.'
          : 'Tarefa concluída. Envie a prova para validação.'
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
            <Badge label="Distribuição TikTok CashPay" tone="info" />
          </div>

          {phase === 'idle' && (
            <Card className="mt-6 p-6 text-center">
              <p className="mx-auto max-w-md text-sm leading-relaxed text-slate-600">
                Entrada gratuita. Veja, partilhe ou publique um anúncio aprovado. O valor da tarefa aparece antes de aceitar;
                partilha e publicação exigem prova. O pagamento sai do cofre de participantes da empresa.
              </p>
              <Button className="mt-5" onClick={load}>
                <Play className="h-4 w-4" /> Ver tarefa disponível
              </Button>
            </Card>
          )}

          {phase === 'loading' && (
            <Card className="mt-6 flex items-center justify-center gap-3 p-12 text-sm text-slate-600">
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-navy-700 border-t-transparent" />
              A escolher a próxima tarefa…
            </Card>
          )}

          {phase === 'preview' && ad && (
            <Card className="mt-6 p-6">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-navy-700">
                {taskType === 'view' ? 'Ver anúncio' : taskType === 'share' ? 'Partilhar com prova' : 'Publicar com prova'}
              </p>
              <h2 className="mt-2 text-lg font-bold text-navy-900">{ad.title}</h2>
              <p className="mt-1 text-sm text-slate-600">
                {ad.external_company_name ?? ad.store_name} · {ad.category}
              </p>
              <p className="mt-3 text-sm leading-relaxed text-slate-600">{ad.description}</p>
              <div className="mt-4 rounded-xl bg-slate-50 p-4">
                <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Valor da tarefa</p>
                <p className="mt-1 text-2xl font-bold text-navy-900">{formatMoney(rewardUsd, 'USD')}</p>
                <p className="mt-1 text-xs text-slate-500">
                  {taskType === 'view'
                    ? 'Pago depois da conclusão validada.'
                    : 'Pago depois de a equipa validar a prova.'}
                </p>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <Button onClick={startTask}>
                  <Play className="h-4 w-4" /> Aceitar e continuar
                </Button>
                <Button variant="secondary" onClick={load}>
                  <RotateCcw className="h-4 w-4" /> Outra tarefa
                </Button>
              </div>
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
              {ad && taskType !== 'view' && (
                <div className="mx-auto mt-5 max-w-md text-left">
                  <label className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
                    Prova da tarefa
                  </label>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    onChange={(event) => setProofFile(event.target.files?.[0] ?? null)}
                    className="mt-2 block w-full rounded-lg border border-slate-200 p-2 text-sm"
                  />
                  <textarea
                    value={proofNote}
                    onChange={(event) => setProofNote(event.target.value)}
                    placeholder="Nota para a equipa (opcional)"
                    className="mt-2 w-full rounded-lg border border-slate-200 p-2 text-sm"
                    rows={3}
                  />
                  <Button className="mt-3 w-full" onClick={() => void sendProof()} disabled={proofBusy}>
                    <Upload className="h-4 w-4" /> {proofBusy ? 'A enviar…' : 'Enviar prova'}
                  </Button>
                </div>
              )}
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <Button onClick={load}>
                  <Play className="h-4 w-4" /> Ver outra tarefa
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
                      <p className="mt-1 text-xs font-semibold uppercase tracking-[0.12em] text-navy-700">
                        {taskType === 'view' ? 'Ver' : taskType === 'share' ? 'Partilhar' : 'Publicar'} · {formatMoney(rewardUsd, 'USD')}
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

      <Modal
        open={signupPrompt}
        onClose={() => setSignupPrompt(false)}
        title="Queres ganhar com anúncios?"
        footer={
          <div className="flex flex-wrap gap-2">
            <Link to="/registar">
              <Button>Criar conta</Button>
            </Link>
            <Link to="/entrar">
              <Button variant="secondary">Entrar</Button>
            </Link>
            <Button variant="ghost" onClick={() => setSignupPrompt(false)}>
              Continuar a ver
            </Button>
          </div>
        }
      >
        <p className="text-sm leading-relaxed text-slate-600">
          Já viste três vídeos. Cria uma conta gratuita para acumular pontos, acompanhar o teu progresso e
          desbloquear o bónus de afiliados. Podes continuar a ver anúncios sem conta.
        </p>
      </Modal>
    </PublicLayout>
  );
}
