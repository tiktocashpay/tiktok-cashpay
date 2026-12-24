import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, FileText, X } from 'lucide-react';
import type { PackagePurchase, PackagePurchaseStatus } from '../../types';
import { api } from '../../lib/api';
import { formatDateTime, formatMoney } from '../../lib/format';
import { useMyStore } from '../../lib/useMyStore';
import { isProofPurged, proofStatusLabel } from '../../lib/proofs';
import { useToast } from '../../lib/toast';
import { Shell } from '../../components/Shell';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Modal,
  Spinner,
  TextArea,
} from '../../components/ui';

const STATUS: Record<PackagePurchaseStatus, { label: string; tone: 'neutral' | 'info' | 'success' | 'warning' | 'danger' }> = {
  requested: { label: 'Pedido enviado', tone: 'info' },
  proof_submitted: { label: 'Em validação', tone: 'warning' },
  confirmed: { label: 'Confirmado', tone: 'success' },
  rejected: { label: 'Rejeitado', tone: 'danger' },
  cancelled: { label: 'Cancelado', tone: 'neutral' },
  expired: { label: 'Expirado', tone: 'neutral' },
};

export function StorePackagePurchases() {
  const { store, loading } = useMyStore();
  const { push } = useToast();
  const [rows, setRows] = useState<PackagePurchase[] | null>(null);
  const [selected, setSelected] = useState<PackagePurchase | null>(null);
  const [decision, setDecision] = useState<'confirmed' | 'rejected'>('confirmed');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function reload(storeId: string) {
    setRows(await api.storePackagePurchases(storeId));
  }

  useEffect(() => {
    if (!store) return;
    let active = true;
    api
      .storePackagePurchases(store.id)
      .then((data) => {
        if (active) setRows(data);
      })
      .catch(() => {
        if (active) setRows([]);
      });
    return () => {
      active = false;
    };
  }, [store]);

  function start(row: PackagePurchase, next: 'confirmed' | 'rejected') {
    setSelected(row);
    setDecision(next);
    setReason('');
    setError('');
  }

  async function submit() {
    if (!store || !selected) return;
    if (decision === 'rejected' && reason.trim().length < 3) {
      setError('Indique o motivo da rejeição.');
      return;
    }
    setSaving(true);
    try {
      await api.reviewPackagePurchase(selected.id, decision, reason.trim());
      push(decision === 'confirmed' ? 'Compra confirmada.' : 'Compra rejeitada.', 'success');
      setSelected(null);
      await reload(store.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível decidir.');
    } finally {
      setSaving(false);
    }
  }

  async function openProof(row: PackagePurchase) {
    if (!row.proof_path) return;
    if (isProofPurged(row.proof_path)) {
      push('Comprovativo eliminado após 3 dias por política de retenção. O histórico permanece disponível.', 'error');
      return;
    }
    try {
      const url = await api.packageProofUrl(row.proof_path);
      if (url) window.open(url, '_blank', 'noopener,noreferrer');
      else push('Comprovativo indisponível.', 'error');
    } catch (err) {
      push(err instanceof Error ? err.message : 'Não foi possível abrir o comprovativo.', 'error');
    }
  }

  if (loading) {
    return (
      <Shell>
        <Spinner />
      </Shell>
    );
  }

  if (!store) {
    return (
      <Shell>
        <EmptyState
          title="Sem loja"
          description="Crie a sua loja para receber compras de pacotes."
          action={
            <Link to="/app/criar-loja">
              <Button>Criar loja</Button>
            </Link>
          }
        />
      </Shell>
    );
  }

  if (rows === null) {
    return (
      <Shell>
        <Spinner />
      </Shell>
    );
  }

  return (
    <Shell>
      <h1 className="text-2xl font-bold text-navy-900">Compras de pacotes</h1>
      <p className="mt-1 max-w-2xl text-sm text-slate-600">
        Confirme os comprovativos recebidos. Ao confirmar, o valor entra na loja, é repartido 15/60/25 e as
        visualizações ficam ativas para o comprador.
      </p>

      {rows.length === 0 ? (
        <div className="mt-6">
          <EmptyState
            title="Sem compras"
            description="Quando um utilizador comprar um pacote da sua loja, a compra aparece aqui para validação."
          />
        </div>
      ) : (
        <div className="mt-6 space-y-3">
          {rows.map((row) => {
            const status = STATUS[row.status];
            const pending = ['requested', 'proof_submitted'].includes(row.status);
            return (
              <Card key={row.id} className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold text-navy-900">{row.package_name}</p>
                    <p className="mt-1 text-sm text-slate-500">
                      {row.buyer_name} · {formatDateTime(row.created_at)}
                    </p>
                    {row.ad_title && <p className="mt-1 text-xs font-medium text-slate-600">Anúncio: {row.ad_title}</p>}
                  </div>
                  <Badge label={status.label} tone={status.tone} />
                </div>
                <dl className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                  <div>
                    <dt className="text-slate-500">Valor</dt>
                    <dd className="mt-1 font-semibold text-navy-900">{formatMoney(row.amount, row.currency)}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Referência</dt>
                    <dd className="mt-1 font-mono text-xs text-navy-900">{row.reference || '—'}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Pago em</dt>
                    <dd className="mt-1 font-semibold text-navy-900">{row.paid_on ?? '—'}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Visualizações</dt>
                    <dd className="mt-1 font-semibold text-navy-900">{row.views_total}</dd>
                  </div>
                </dl>
                <div className="mt-4 flex flex-wrap gap-2">
                  {row.proof_path && !isProofPurged(row.proof_path) ? (
                    <Button variant="secondary" size="sm" onClick={() => void openProof(row)}>
                      <FileText className="h-3.5 w-3.5" /> Comprovativo
                    </Button>
                  ) : row.proof_path ? (
                    <span className="text-xs font-medium text-slate-500">{proofStatusLabel(row.proof_path)}</span>
                  ) : null}
                  {pending && (
                    <>
                      <Button size="sm" onClick={() => start(row, 'confirmed')}>
                        <Check className="h-3.5 w-3.5" /> Confirmar
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => start(row, 'rejected')}>
                        <X className="h-3.5 w-3.5" /> Rejeitar
                      </Button>
                    </>
                  )}
                </div>
                {row.review_reason && <p className="mt-3 text-sm text-rose-700">Motivo: {row.review_reason}</p>}
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={decision === 'confirmed' ? 'Confirmar compra' : 'Rejeitar compra'}
        footer={
          <>
            <Button variant="ghost" onClick={() => setSelected(null)}>
              Cancelar
            </Button>
            <Button variant={decision === 'rejected' ? 'danger' : 'primary'} loading={saving} onClick={() => void submit()}>
              {decision === 'confirmed' ? 'Confirmar' : 'Rejeitar'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {error && <p className="text-sm font-medium text-rose-700">{error}</p>}
          {selected && (
            <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-600">
              {selected.package_name} · {formatMoney(selected.amount, selected.currency)} · {selected.buyer_name}
            </p>
          )}
          <Field label="Motivo" htmlFor="purchase-reason" hint={decision === 'confirmed' ? 'Opcional.' : 'Obrigatório.'}>
            <TextArea
              id="purchase-reason"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder={decision === 'confirmed' ? 'Observação interna.' : 'Explique porque rejeitou.'}
            />
          </Field>
        </div>
      </Modal>
    </Shell>
  );
}
