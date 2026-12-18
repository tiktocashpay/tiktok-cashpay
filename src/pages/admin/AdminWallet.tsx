import { useEffect, useState } from 'react';
import type { AdminWalletOverview, AdminWithdrawal, UserWithdrawal } from '../../types';
import { api } from '../../lib/api';
import { formatDateTime, formatMoney, formatUsd } from '../../lib/format';
import { useToast } from '../../lib/toast';
import { Shell } from '../../components/Shell';
import { Alert, Badge, Button, Card, Field, Modal, PageHeader, TableSkeleton, TextInput } from '../../components/ui';

const STATUS: Record<UserWithdrawal['status'], { label: string; tone: 'neutral' | 'info' | 'success' | 'warning' | 'danger' }> = {
  requested: { label: 'Pedido enviado', tone: 'info' },
  under_review: { label: 'Em análise', tone: 'warning' },
  approved: { label: 'Aprovado', tone: 'success' },
  paid: { label: 'Pago', tone: 'success' },
  rejected: { label: 'Rejeitado', tone: 'danger' },
  cancelled: { label: 'Cancelado', tone: 'neutral' },
};

type ReviewStatus = 'under_review' | 'approved' | 'rejected';
type ModalMode = ReviewStatus | 'paid';

function Metric({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <Card className="p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-2 text-2xl font-extrabold text-navy-900">{value}</p>
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </Card>
  );
}

export function AdminWallet() {
  const { push } = useToast();
  const [overview, setOverview] = useState<AdminWalletOverview | null>(null);
  const [selected, setSelected] = useState<AdminWithdrawal | null>(null);
  const [mode, setMode] = useState<ModalMode>('under_review');
  const [reason, setReason] = useState('');
  const [reference, setReference] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [loadingOverview, setLoadingOverview] = useState(true);
  const [loadError, setLoadError] = useState('');

  async function reload() {
    setLoadingOverview(true);
    setLoadError('');
    try {
      setOverview(await api.adminWalletOverview());
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Não foi possível carregar a carteira.');
    } finally {
      setLoadingOverview(false);
    }
  }

  useEffect(() => {
    void reload();
  }, []);

  function open(row: AdminWithdrawal, next: ModalMode) {
    setSelected(row);
    setMode(next);
    setReason('');
    setReference('');
    setError('');
  }

  function renderWithdrawalActions(row: AdminWithdrawal) {
    return (
      <div className="flex flex-col gap-1">
        {row.status === 'requested' && (
          <Button size="sm" variant="secondary" onClick={() => open(row, 'under_review')}>
            Em análise
          </Button>
        )}
        {['requested', 'under_review'].includes(row.status) && (
          <>
            <Button size="sm" onClick={() => open(row, 'approved')}>
              Aprovar
            </Button>
            <Button size="sm" variant="secondary" onClick={() => open(row, 'rejected')}>
              Rejeitar
            </Button>
          </>
        )}
        {row.status === 'approved' && (
          <Button size="sm" onClick={() => open(row, 'paid')}>
            Marcar pago
          </Button>
        )}
        {['paid', 'rejected', 'cancelled'].includes(row.status) && (
          <span className="text-xs text-slate-500">{row.decision_reason ?? '—'}</span>
        )}
      </div>
    );
  }

  async function confirm() {
    if (!selected) return;
    setError('');
    setSaving(true);
    try {
      if (mode === 'paid') {
        await api.payWithdrawal(selected.id, reference, reason);
        push('Levantamento marcado como pago.', 'success');
      } else {
        await api.reviewWithdrawal(selected.id, mode, reason);
        push('Estado do levantamento atualizado.', 'success');
      }
      setSelected(null);
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Operação não concluída.');
    } finally {
      setSaving(false);
    }
  }

  if (loadingOverview && overview === null) {
    return (
      <Shell>
        <TableSkeleton columns={7} rows={5} />
      </Shell>
    );
  }

  if (overview === null) {
    return (
      <Shell>
        <Card className="p-6">
          <Alert tone="danger">{loadError || 'Não foi possível carregar a carteira.'}</Alert>
          <Button className="mt-4" variant="secondary" onClick={() => void reload()}>
            Tentar novamente
          </Button>
        </Card>
      </Shell>
    );
  }

  const pending = overview.withdrawals.filter((row) =>
    ['requested', 'under_review', 'approved'].includes(row.status),
  );

  return (
    <Shell>
      <PageHeader
        eyebrow="Financeiro"
        title="Carteira e levantamentos"
        description="Aprovação e pagamento dos levantamentos pedidos por lojistas e utilizadores. Confirme os dados de pagamento antes de marcar como pago."
      />

      {loadError && (
        <div className="mt-4">
          <Alert tone="danger">{loadError}</Alert>
        </div>
      )}

      {pending.length > 0 && (
        <div className="mt-4">
          <Alert tone="warning">{pending.length} levantamento(s) por concluir.</Alert>
        </div>
      )}

      <section className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Metric label="Passivo" value={formatUsd(overview.totals.liability_usd)} hint="Saldo devido" />
        <Metric label="Pendente" value={formatUsd(overview.totals.pending_withdrawals_usd)} hint="Por pagar" />
        <Metric label="Pago" value={formatUsd(overview.totals.paid_withdrawals_usd)} hint="Histórico" />
        <Metric label="Receita" value={formatUsd(overview.totals.company_revenue_usd)} hint="Empresas" />
      </section>

      <Card className="mt-6 overflow-hidden">
        <div className="hidden md:block table-wrap">
          <table className="w-full min-w-[980px]">
            <thead className="bg-slate-50">
              <tr>
                <th className="th">Utilizador</th>
                <th className="th">Valor</th>
                <th className="th">Método</th>
                <th className="th">Estado</th>
                <th className="th">Pedido</th>
                <th className="th">Prazo</th>
                <th className="th">Ações</th>
              </tr>
            </thead>
            <tbody>
              {overview.withdrawals.map((row) => {
                const status = STATUS[row.status];
                return (
                  <tr key={row.id}>
                    <td className="td">
                      <p className="font-medium text-navy-900">{row.user_name}</p>
                      <p className="text-xs text-slate-500">{row.user_email}</p>
                    </td>
                    <td className="td font-semibold text-navy-900">{formatMoney(row.amount, row.currency)}</td>
                    <td className="td text-xs text-slate-600">
                      <p>{row.payout_method}</p>
                      <p className="break-all font-mono text-slate-500">{row.payout_details}</p>
                    </td>
                    <td className="td">
                      <Badge label={status.label} tone={status.tone} />
                      {row.suspicion && <p className="mt-1 text-[11px] font-medium text-[#be123c]">Sinalizado</p>}
                    </td>
                    <td className="td text-xs text-slate-500">{formatDateTime(row.requested_at)}</td>
                    <td className="td text-xs text-slate-500">{formatDateTime(row.due_at)}</td>
                    <td className="td">{renderWithdrawalActions(row)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="divide-y divide-slate-100 md:hidden">
          {overview.withdrawals.map((row) => {
            const status = STATUS[row.status];
            return (
              <div key={row.id} className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-navy-900">{row.user_name}</p>
                    <p className="truncate text-xs text-slate-500">{row.user_email}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold text-navy-900">{formatMoney(row.amount, row.currency)}</p>
                    <div className="mt-1 flex justify-end">
                      <Badge label={status.label} tone={status.tone} />
                    </div>
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 text-xs">
                  <div>
                    <p className="text-slate-500">Método</p>
                    <p className="mt-1 font-medium text-navy-900">{row.payout_method}</p>
                    <p className="break-all font-mono text-slate-500">{row.payout_details}</p>
                  </div>
                  <div>
                    <p className="text-slate-500">Pedido</p>
                    <p className="mt-1 font-medium text-navy-900">{formatDateTime(row.requested_at)}</p>
                    <p className="text-slate-500">Prazo {formatDateTime(row.due_at)}</p>
                  </div>
                </div>
                {row.suspicion && <p className="mt-2 text-xs font-medium text-[#be123c]">Sinalizado</p>}
                <div className="mt-3 border-t border-slate-100 pt-3">{renderWithdrawalActions(row)}</div>
              </div>
            );
          })}
        </div>
        {overview.withdrawals.length === 0 && (
          <p className="px-5 py-6 text-sm text-slate-500">Sem levantamentos registados.</p>
        )}
      </Card>

      <Card className="mt-6 overflow-hidden">
        <div className="border-b border-line px-5 py-4">
          <h2 className="text-sm font-semibold text-navy-900">Receitas de pacotes e empresas</h2>
          <p className="mt-1 text-xs text-slate-500">Valores reconhecidos na confirmação das compras.</p>
        </div>
        {overview.revenues.length === 0 ? (
          <p className="px-5 py-6 text-sm text-slate-500">Sem receitas registadas.</p>
        ) : (
          <>
            <div className="hidden md:block table-wrap">
              <table className="w-full min-w-[620px]">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="th">Origem</th>
                    <th className="th">Valor</th>
                    <th className="th">Referência</th>
                    <th className="th">Data</th>
                  </tr>
                </thead>
                <tbody>
                  {overview.revenues.slice(0, 20).map((row) => (
                    <tr key={row.id}>
                      <td className="td">
                        <p className="font-medium text-navy-900">{row.company_name}</p>
                        <p className="text-xs text-slate-500">{row.notes}</p>
                      </td>
                      <td className="td font-semibold text-emerald-700">{formatMoney(row.amount, row.currency)}</td>
                      <td className="td font-mono text-xs text-slate-600">{row.reference || '—'}</td>
                      <td className="td text-xs text-slate-500">{formatDateTime(row.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="divide-y divide-slate-100 md:hidden">
              {overview.revenues.slice(0, 20).map((row) => (
                <div key={row.id} className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-navy-900">{row.company_name}</p>
                      <p className="mt-0.5 text-xs text-slate-500">{row.notes}</p>
                    </div>
                    <p className="shrink-0 font-semibold text-emerald-700">{formatMoney(row.amount, row.currency)}</p>
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-3 text-xs text-slate-500">
                    <span className="truncate font-mono">{row.reference || '—'}</span>
                    <span className="shrink-0">{formatDateTime(row.created_at)}</span>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </Card>

      <Modal
        open={selected !== null}
        onClose={() => setSelected(null)}
        title={
          mode === 'paid'
            ? 'Marcar levantamento como pago'
            : mode === 'approved'
              ? 'Aprovar levantamento'
              : mode === 'rejected'
                ? 'Rejeitar levantamento'
                : 'Colocar em análise'
        }
        footer={
          <>
            <Button variant="ghost" onClick={() => setSelected(null)}>
              Cancelar
            </Button>
            <Button onClick={confirm} loading={saving} variant={mode === 'rejected' ? 'danger' : 'primary'}>
              Confirmar
            </Button>
          </>
        }
      >
        {selected && (
          <div className="space-y-4 text-sm">
            <div className="rounded-lg bg-slate-50 p-3">
              <p className="font-semibold text-navy-900">{selected.user_name}</p>
              <p className="mt-1 text-xs text-slate-600">
                {formatMoney(selected.amount, selected.currency)} · {selected.payout_method}
              </p>
              <p className="mt-1 break-all font-mono text-xs text-slate-600">{selected.payout_details}</p>
              {selected.suspicion_notes && (
                <p className="mt-2 text-xs text-[#be123c]">Sinais: {selected.suspicion_notes}</p>
              )}
            </div>
            {error && <p className="font-medium text-rose-700">{error}</p>}
            {mode === 'paid' && (
              <Field label="Referência do pagamento" htmlFor="wallet-payment-reference">
                <TextInput
                  id="wallet-payment-reference"
                  value={reference}
                  onChange={(event) => setReference(event.target.value)}
                  placeholder="Referência da transferência"
                />
              </Field>
            )}
            <Field label="Motivo / observação (obrigatório)" htmlFor="wallet-reason">
              <TextInput
                id="wallet-reason"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                placeholder="Ex.: dados de pagamento confirmados."
              />
            </Field>
          </div>
        )}
      </Modal>
    </Shell>
  );
}
