import { useEffect, useMemo, useState } from 'react';
import type { FinanceSummary, StoreFinancialObligation } from '../../types';
import { api } from '../../lib/api';
import { formatDate, formatMoney } from '../../lib/format';
import { useToast } from '../../lib/toast';
import { Shell } from '../../components/Shell';
import { Alert, Badge, Button, Card, Field, Modal, PageHeader, TableSkeleton, TextArea } from '../../components/ui';
import { AdminStorePaymentReports } from '../../components/AdminStorePaymentReports';

const KIND: Record<string, string> = {
  user_payout: 'Pagamento a utilizador',
  platform_fee: 'Taxa da plataforma',
  adjustment: 'Ajuste',
};

const STATUS: Record<string, { label: string; tone: 'neutral' | 'info' | 'success' | 'warning' | 'danger' }> = {
  pending: { label: 'Pendente', tone: 'warning' },
  approved: { label: 'Aprovada', tone: 'info' },
  paid: { label: 'Paga', tone: 'success' },
  cancelled: { label: 'Cancelada', tone: 'neutral' },
};

type Action = 'approved' | 'paid' | 'cancelled';

function totalsByCurrency(rows: StoreFinancialObligation[]) {
  const grouped = new Map<string, number>();
  for (const row of rows) {
    if (!['pending', 'approved'].includes(row.status)) continue;
    grouped.set(row.currency, (grouped.get(row.currency) ?? 0) + row.amount);
  }
  return [...grouped.entries()].map(([currency, amount]) => formatMoney(amount, currency)).join(' · ') || '—';
}

export function AdminObligations() {
  const { push } = useToast();
  const [summary, setSummary] = useState<FinanceSummary | null>(null);
  const [selected, setSelected] = useState<StoreFinancialObligation | null>(null);
  const [action, setAction] = useState<Action>('approved');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function reload() {
    setSummary(await api.adminFinanceSummary());
  }

  useEffect(() => {
    reload().catch(() => setSummary(null));
  }, []);

  const pendingRows = useMemo(
    () => summary?.obligations.filter((row) => ['pending', 'approved'].includes(row.status)) ?? [],
    [summary],
  );

  function open(row: StoreFinancialObligation, next: Action) {
    setSelected(row);
    setAction(next);
    setReason('');
    setError('');
  }

  function renderObligationActions(row: StoreFinancialObligation) {
    return (
      <div className="flex flex-col gap-1">
        {row.status === 'pending' && (
          <Button size="sm" onClick={() => open(row, 'approved')}>
            Aprovar
          </Button>
        )}
        {row.status === 'approved' && (
          <Button size="sm" onClick={() => open(row, 'paid')}>
            Marcar paga
          </Button>
        )}
        {['pending', 'approved'].includes(row.status) && (
          <Button size="sm" variant="secondary" onClick={() => open(row, 'cancelled')}>
            Cancelar
          </Button>
        )}
        {['paid', 'cancelled'].includes(row.status) && (
          <span className="text-xs text-slate-500">—</span>
        )}
      </div>
    );
  }

  async function confirm() {
    if (!selected) return;
    setError('');
    setSaving(true);
    try {
      await api.setStoreObligationStatus(selected.id, action, reason);
      push(action === 'paid' ? 'Obrigação marcada como paga.' : 'Obrigação atualizada.', 'success');
      setSelected(null);
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Operação não concluída.');
    } finally {
      setSaving(false);
    }
  }

  if (summary === null) {
    return (
      <Shell>
        <TableSkeleton columns={7} rows={5} />
      </Shell>
    );
  }

  return (
    <Shell>
      <PageHeader
        eyebrow="Financeiro"
        title="Obrigações e relatórios"
        description="Aprovação e baixa das taxas da plataforma, valores devidos pelas lojas e relatórios de pagamentos aos utilizadores."
      />

      <div className="mt-4">
        <Alert tone="info">Pendente por moeda: {totalsByCurrency(pendingRows)}</Alert>
      </div>

      <Card className="mt-5 overflow-hidden">
        <div className="hidden md:block table-wrap">
          <table className="w-full min-w-[960px]">
            <thead className="bg-slate-50">
              <tr>
                <th className="th">Loja</th>
                <th className="th">Tipo</th>
                <th className="th">Descrição</th>
                <th className="th">Vencimento</th>
                <th className="th">Estado</th>
                <th className="th">Valor</th>
                <th className="th">Ações</th>
              </tr>
            </thead>
            <tbody>
              {summary.obligations.map((row) => {
                const status = STATUS[row.status] ?? { label: row.status, tone: 'neutral' as const };
                return (
                  <tr key={row.id}>
                    <td className="td font-medium text-navy-900">{row.store_name}</td>
                    <td className="td text-sm text-slate-600">{KIND[row.kind] ?? row.kind}</td>
                    <td className="td max-w-[320px] whitespace-normal text-sm text-slate-600">{row.description}</td>
                    <td className="td text-xs text-slate-500">{formatDate(row.due_date)}</td>
                    <td className="td min-w-[150px] whitespace-normal">
                      <Badge label={status.label} tone={status.tone} />
                      {row.payment_reference && (
                        <p className="mt-1 break-all text-[11px] text-slate-500">{row.payment_reference}</p>
                      )}
                    </td>
                    <td className="td font-semibold text-navy-900">{formatMoney(row.amount, row.currency)}</td>
                    <td className="td">{renderObligationActions(row)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="divide-y divide-slate-100 md:hidden">
          {summary.obligations.map((row) => {
            const status = STATUS[row.status] ?? { label: row.status, tone: 'neutral' as const };
            return (
              <div key={row.id} className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-navy-900">{row.store_name}</p>
                    <p className="mt-0.5 text-xs text-slate-500">{KIND[row.kind] ?? row.kind}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold text-navy-900">{formatMoney(row.amount, row.currency)}</p>
                    <div className="mt-1 flex justify-end">
                      <Badge label={status.label} tone={status.tone} />
                    </div>
                  </div>
                </div>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{row.description}</p>
                <div className="mt-3 flex items-center justify-between gap-3 text-xs">
                  <span className="text-slate-500">Vence {formatDate(row.due_date)}</span>
                  {row.payment_reference && (
                    <span className="break-all text-right text-slate-500">{row.payment_reference}</span>
                  )}
                </div>
                <div className="mt-3 border-t border-slate-100 pt-3">{renderObligationActions(row)}</div>
              </div>
            );
          })}
        </div>
        {summary.obligations.length === 0 && (
          <p className="px-5 py-6 text-sm text-slate-500">Sem obrigações registadas.</p>
        )}
      </Card>

      <Modal
        open={selected !== null}
        onClose={() => setSelected(null)}
        title={
          action === 'paid'
            ? 'Marcar obrigação como paga'
            : action === 'approved'
              ? 'Aprovar obrigação'
              : 'Cancelar obrigação'
        }
        footer={
          <>
            <Button variant="ghost" onClick={() => setSelected(null)}>
              Cancelar
            </Button>
            <Button onClick={confirm} loading={saving} variant={action === 'cancelled' ? 'danger' : 'primary'}>
              Confirmar
            </Button>
          </>
        }
      >
        {selected && (
          <div className="space-y-4 text-sm">
            <div className="rounded-lg bg-slate-50 p-3">
              <p className="font-semibold text-navy-900">{selected.store_name}</p>
              <p className="mt-1 text-xs text-slate-600">{selected.description}</p>
              <p className="mt-1 font-semibold text-navy-900">
                {formatMoney(selected.amount, selected.currency)}
              </p>
            </div>
            {error && <Alert tone="danger">{error}</Alert>}
            <Field
              label={action === 'paid' ? 'Referência do pagamento / observação' : 'Motivo'}
              htmlFor="obligation-reason"
            >
              <TextArea
                id="obligation-reason"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                placeholder={action === 'paid' ? 'Ex.: transferência TRX-123 confirmada.' : 'Explique a decisão.'}
              />
            </Field>
          </div>
        )}
      </Modal>
      <AdminStorePaymentReports />
    </Shell>
  );
}
