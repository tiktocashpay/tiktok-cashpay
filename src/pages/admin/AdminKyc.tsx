import { useEffect, useState } from 'react';
import { ExternalLink, FileSearch, ShieldCheck, ShieldX } from 'lucide-react';
import { api } from '../../lib/api';
import { useToast } from '../../lib/toast';
import type { AdminKycRequest } from '../../types';
import { Shell } from '../../components/Shell';
import { Alert, Badge, Button, Card, EmptyState, Modal, PageHeader, Spinner, TextArea } from '../../components/ui';

function formatDate(value: string | null): string {
  if (!value) return '—';
  return new Date(value).toLocaleString('pt-PT');
}

export function AdminKyc() {
  const { push } = useToast();
  const [rows, setRows] = useState<AdminKycRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<AdminKycRequest | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    setLoading(true);
    try {
      setRows(await api.adminKycQueue());
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível carregar a fila KYC.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function openDocument(row: AdminKycRequest) {
    if (!row.document_path) return;
    try {
      const url = await api.kycDocumentUrl(row.document_path);
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível abrir o documento.');
    }
  }

  async function openProfilePhoto(row: AdminKycRequest) {
    if (!row.profile_photo_path) return;
    try {
      const url = await api.kycProfilePhotoUrl(row.profile_photo_path);
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível abrir a fotografia.');
    }
  }

  async function decide(status: 'verified' | 'rejected') {
    if (!selected) return;
    if (reason.trim().length < 3) {
      setError('Indique o motivo da decisão (mínimo 3 caracteres).');
      return;
    }
    setBusy(true);
    try {
      await api.adminReviewKyc(selected.user_id, status, reason.trim());
      push(status === 'verified' ? 'KYC aprovado.' : 'KYC rejeitado.', 'success');
      setSelected(null);
      setReason('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível guardar a decisão.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Shell>
      <PageHeader
        eyebrow="Financeiro"
        title="Verificação de identidade (KYC)"
        description="Revisão manual de documentos antes de permitir levantamentos. O documento é acedido por link assinado temporário."
      />
      {error && <Alert tone="danger">{error}</Alert>}
      {loading ? (
        <Spinner label="A carregar pedidos…" />
      ) : rows.length === 0 ? (
        <EmptyState title="Sem pedidos KYC" description="Não há verificações pendentes ou rejeitadas." icon={<FileSearch className="h-6 w-6" />} />
      ) : (
        <div className="space-y-3">
          {rows.map((row) => (
            <Card key={row.user_id} className="p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold text-[#08080c]">{row.full_name || 'Sem nome'}</p>
                    <Badge
                      label={row.status === 'pending' ? 'Pendente' : 'Rejeitado'}
                      tone={row.status === 'pending' ? 'warning' : 'danger'}
                    />
                  </div>
                  <p className="mt-1 text-sm text-[#52525b]">{row.email} · {row.country} · {row.currency}</p>
                  <p className="mt-1 text-xs text-[#71717a]">
                    Documento: {row.document_type || '—'} · {row.document_number || '—'} · Submetido {formatDate(row.submitted_at)}
                  </p>
                  {row.tiktok_url && (
                    <a
                      className="mt-1 block text-xs font-semibold text-[#fe2c55] underline"
                      href={row.tiktok_url}
                      target="_blank"
                      rel="noreferrer noopener"
                    >
                      TikTok: {row.tiktok_url}
                    </a>
                  )}
                  {row.review_reason && <p className="mt-1 text-xs text-rose-700">Motivo anterior: {row.review_reason}</p>}
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="secondary" size="sm" onClick={() => void openDocument(row)} disabled={!row.document_path}>
                    <ExternalLink className="h-4 w-4" /> Documento
                  </Button>
                  <Button type="button" variant="secondary" size="sm" onClick={() => void openProfilePhoto(row)} disabled={!row.profile_photo_path}>
                    <ExternalLink className="h-4 w-4" /> Fotografia
                  </Button>
                  {row.status === 'pending' && (
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => {
                        setSelected(row);
                        setReason('');
                        setError('');
                      }}
                    >
                      Revisar
                    </Button>
                  )}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title="Revisão KYC"
        footer={
          <>
            <Button type="button" variant="ghost" onClick={() => setSelected(null)}>Cancelar</Button>
            <Button type="button" variant="secondary" loading={busy} onClick={() => void decide('rejected')}>
              <ShieldX className="h-4 w-4" /> Rejeitar
            </Button>
            <Button type="button" loading={busy} onClick={() => void decide('verified')}>
              <ShieldCheck className="h-4 w-4" /> Aprovar
            </Button>
          </>
        }
      >
        {selected && (
          <div className="space-y-3 text-sm">
            <p><strong>{selected.legal_full_name || selected.full_name}</strong> · {selected.email}</p>
            <p>Nascimento: {selected.date_of_birth || '—'} · País: {selected.country}</p>
            <p>Documento: {selected.document_type || '—'} · {selected.document_number || '—'}</p>
            {selected.tiktok_url && (
              <a className="block font-semibold text-[#fe2c55] underline" href={selected.tiktok_url} target="_blank" rel="noreferrer noopener">
                {selected.tiktok_url}
              </a>
            )}
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="secondary" size="sm" onClick={() => void openDocument(selected)}>
                <ExternalLink className="h-4 w-4" /> Abrir documento
              </Button>
              <Button type="button" variant="secondary" size="sm" onClick={() => void openProfilePhoto(selected)} disabled={!selected.profile_photo_path}>
                <ExternalLink className="h-4 w-4" /> Abrir fotografia
              </Button>
            </div>
            <label className="block text-sm font-medium text-[#3f3f46]" htmlFor="kyc-reason">
              Motivo / nota de auditoria
            </label>
            <TextArea id="kyc-reason" rows={3} value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Ex.: documento legível e titular corresponde à conta." />
          </div>
        )}
      </Modal>
    </Shell>
  );
}
