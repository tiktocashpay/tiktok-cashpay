import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FileText, Package } from 'lucide-react';
import type { PackagePurchase, PackagePurchaseStatus } from '../../types';
import { api } from '../../lib/api';
import { formatDateTime, formatMoney } from '../../lib/format';
import { isProofPurged, proofStatusLabel } from '../../lib/proofs';
import { useToast } from '../../lib/toast';
import { Shell } from '../../components/Shell';
import { Badge, Button, Card, EmptyState, Spinner } from '../../components/ui';

const STATUS: Record<PackagePurchaseStatus, { label: string; tone: 'neutral' | 'info' | 'success' | 'warning' | 'danger' }> = {
  requested: { label: 'Pedido enviado', tone: 'info' },
  proof_submitted: { label: 'Em validação', tone: 'warning' },
  confirmed: { label: 'Confirmado', tone: 'success' },
  rejected: { label: 'Rejeitado', tone: 'danger' },
  cancelled: { label: 'Cancelado', tone: 'neutral' },
  expired: { label: 'Expirado', tone: 'neutral' },
};

export function MyPurchases() {
  const { push } = useToast();
  const [rows, setRows] = useState<PackagePurchase[] | null>(null);

  useEffect(() => {
    api
      .myPackagePurchases()
      .then(setRows)
      .catch(() => setRows([]));
  }, []);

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

  if (rows === null) {
    return (
      <Shell>
        <Spinner />
      </Shell>
    );
  }

  return (
    <Shell>
      <h1 className="text-2xl font-bold text-navy-900">Compras</h1>
      <p className="mt-1 max-w-2xl text-sm text-slate-600">
        Pacotes comprados às lojas. O pagamento é validado pela loja antes de as visualizações ficarem ativas.
      </p>

      {rows.length === 0 ? (
        <div className="mt-6">
          <EmptyState
            icon={<Package className="h-6 w-6" />}
            title="Ainda não comprou pacotes"
            description="Explore as lojas e escolha um pacote de anúncios para começar."
            action={
              <Link to="/lojas">
                <Button>Ver lojas</Button>
              </Link>
            }
          />
        </div>
      ) : (
        <div className="mt-6 space-y-3">
          {rows.map((row) => {
            const status = STATUS[row.status];
            return (
              <Card key={row.id} className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold text-navy-900">{row.package_name}</p>
                    <p className="mt-1 text-sm text-slate-500">
                      {row.store_name} · {formatDateTime(row.created_at)}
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
                    <dt className="text-slate-500">Visualizações</dt>
                    <dd className="mt-1 font-semibold text-navy-900">
                      {row.views_remaining} / {row.views_total}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Duração</dt>
                    <dd className="mt-1 font-semibold text-navy-900">{row.duration_days} dias</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Referência</dt>
                    <dd className="mt-1 font-mono text-xs text-navy-900">{row.reference || '—'}</dd>
                  </div>
                </dl>

                {row.status === 'confirmed' && row.expires_at && (
                  <p className="mt-3 text-xs text-slate-500">Ativo até {formatDateTime(row.expires_at)}.</p>
                )}
                {row.status === 'rejected' && row.review_reason && (
                  <p className="mt-3 text-sm text-rose-700">Motivo: {row.review_reason}</p>
                )}

                <div className="mt-4 flex flex-wrap gap-2">
                  {row.proof_path && !isProofPurged(row.proof_path) ? (
                    <Button variant="secondary" size="sm" onClick={() => void openProof(row)}>
                      <FileText className="h-3.5 w-3.5" /> Comprovativo
                    </Button>
                  ) : row.proof_path ? (
                    <span className="text-xs font-medium text-slate-500">{proofStatusLabel(row.proof_path)}</span>
                  ) : null}
                  <Link to={`/loja/${row.store_slug}`}>
                    <Button variant="ghost" size="sm">
                      Ver loja
                    </Button>
                  </Link>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </Shell>
  );
}
