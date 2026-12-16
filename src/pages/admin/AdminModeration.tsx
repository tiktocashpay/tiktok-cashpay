import { useEffect, useState } from 'react';
import { ExternalLink, Play } from 'lucide-react';
import type { Ad } from '../../types';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { canModerate } from '../../lib/permissions';
import { formatDate, formatMoney } from '../../lib/format';
import { parseVideoUrl } from '../../lib/validation';
import { useToast } from '../../lib/toast';
import { Shell } from '../../components/Shell';
import { PageHeader, Alert, Badge, Button, Card, EmptyState, Field, Modal, Spinner, TextArea } from '../../components/ui';
import { VideoEmbed } from '../../components/VideoEmbed';

type Decision = 'approved' | 'rejected' | 'changes_requested';

export function AdminModeration() {
  const { push } = useToast();
  const { user } = useAuth();
  const canDecide = canModerate(user?.roles ?? []);
  const [queue, setQueue] = useState<Ad[] | null>(null);
  const [selected, setSelected] = useState<Ad | null>(null);
  const [decision, setDecision] = useState<Decision>('approved');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [previewId, setPreviewId] = useState<string | null>(null);

  async function reload() {
    setQueue(await api.adminModerationQueue());
  }

  useEffect(() => {
    reload().catch(() => setQueue([]));
  }, []);

  function open(ad: Ad, next: Decision) {
    if (!canDecide) return;
    setSelected(ad);
    setDecision(next);
    setReason('');
    setError('');
  }

  async function confirm() {
    if (!selected) return;
    setError('');
    setSaving(true);
    try {
      await api.reviewAd(selected.id, decision, reason);
      push('Decisão registada.', 'success');
      setSelected(null);
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Operação não concluída.');
    } finally {
      setSaving(false);
    }
  }

  if (queue === null) {
    return (
      <Shell>
        <Spinner />
      </Shell>
    );
  }

  return (
    <Shell>
      <PageHeader
        eyebrow="Operação"
        title="Moderação de anúncios"
        description="Verifique loja, link, título, descrição, categoria e direitos de utilização. Teste a reprodução incorporada quando possível."
      />

      {!canDecide && (
        <div className="mt-4">
          <Alert tone="info">
            Tem acesso de leitura. A decisão sobre os anúncios é reservada à administração e à moderação.
          </Alert>
        </div>
      )}

      {queue.length === 0 ? (
        <div className="mt-6">
          <EmptyState title="Fila vazia" description="Não há anúncios submetidos à espera de revisão." />
        </div>
      ) : (
        <div className="mt-6 space-y-4">
          {queue.map((ad) => {
            const parsed = parseVideoUrl(ad.video_url);
            return (
              <Card key={ad.id} className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold text-navy-900">{ad.title}</p>
                      <Badge label="Em revisão" tone="info" />
                      {ad.is_external && <Badge label="Externo" tone="info" />}
                      {parsed ? (
                        <Badge label={`${parsed.provider} reproduzível`} tone="success" />
                      ) : (
                        <Badge label="Link não suportado" tone="danger" />
                      )}
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      {ad.store_name} · {ad.category} ·{' '}
                      {ad.is_external ? 'Publicidade externa' : formatMoney(ad.price, ad.currency)} · submetido{' '}
                      {formatDate(ad.submitted_at)}
                    </p>
                    <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-600">{ad.description}</p>
                    <a
                      href={ad.video_url}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-navy-800 hover:underline"
                    >
                      <ExternalLink className="h-3.5 w-3.5" /> Abrir link original
                    </a>
                  </div>
                  <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap">
                    <Button
                      size="sm"
                      variant="secondary"
                      className="w-full sm:w-auto"
                      onClick={() => setPreviewId(previewId === ad.id ? null : ad.id)}
                    >
                      <Play className="h-3.5 w-3.5" /> {previewId === ad.id ? 'Fechar' : 'Pré-visualizar'}
                    </Button>
                    {canDecide && (
                      <>
                        <Button size="sm" className="w-full sm:w-auto" onClick={() => open(ad, 'approved')}>
                          Aprovar
                        </Button>
                        {!ad.is_external && (
                          <Button
                            size="sm"
                            variant="secondary"
                            className="w-full sm:w-auto"
                            onClick={() => open(ad, 'changes_requested')}
                          >
                            Pedir alteração
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="danger"
                          className="w-full sm:w-auto"
                          onClick={() => open(ad, 'rejected')}
                        >
                          Rejeitar
                        </Button>
                      </>
                    )}
                  </div>
                </div>
                {previewId === ad.id && (
                  <div className="mt-4 overflow-hidden rounded-lg border border-slate-200 bg-black">
                    <VideoEmbed url={ad.video_url} title={ad.title} />
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        open={selected !== null}
        onClose={() => setSelected(null)}
        title={
          decision === 'approved' ? 'Aprovar anúncio' : decision === 'rejected' ? 'Rejeitar anúncio' : 'Pedir alterações'
        }
        footer={
          <>
            <Button variant="ghost" onClick={() => setSelected(null)}>
              Cancelar
            </Button>
            <Button
              onClick={confirm}
              loading={saving}
              variant={decision === 'rejected' ? 'danger' : 'primary'}
            >
              Registar decisão
            </Button>
          </>
        }
      >
        {selected && (
          <div className="space-y-4">
            <div className="rounded-lg bg-slate-50 p-3 text-sm">
              <p className="font-semibold text-navy-900">{selected.title}</p>
              <p className="mt-1 text-xs text-slate-600">
                {selected.store_name} · {selected.category}
              </p>
            </div>
            {error && <p className="text-sm font-medium text-rose-700">{error}</p>}
            <Field label="Motivo (obrigatório)" htmlFor="mod-reason">
              <TextArea
                id="mod-reason"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                placeholder={
                  decision === 'approved'
                    ? 'Link reproduzível, conteúdo conforme e direitos declarados.'
                    : 'Descreva o problema a corrigir.'
                }
              />
            </Field>
            {decision === 'changes_requested' && (
              <Alert tone="info">O anúncio volta a rascunho com o motivo visível para a loja.</Alert>
            )}
          </div>
        )}
      </Modal>
    </Shell>
  );
}
