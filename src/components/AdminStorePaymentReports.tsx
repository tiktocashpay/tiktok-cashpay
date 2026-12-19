import { useEffect, useState } from 'react';
import type { AdminStorePaymentReport } from '../types';
import { api } from '../lib/api';
import { formatDate, formatMoney } from '../lib/format';
import { useToast } from '../lib/toast';
import { Alert, Badge, Button, Card, EmptyState, Field, Modal, SectionTitle, TableSkeleton, TextArea } from './ui';

const STATUS: Record<AdminStorePaymentReport['status'], { label: string; tone: 'info' | 'success' | 'danger' }> = {
  submitted: { label: 'Submetido', tone: 'info' },
  approved: { label: 'Aprovado', tone: 'success' },
  rejected: { label: 'Rejeitado', tone: 'danger' },
};

export function AdminStorePaymentReports() {
  const { push } = useToast();
  const [reports, setReports] = useState<AdminStorePaymentReport[] | null>(null);
  const [selected, setSelected] = useState<AdminStorePaymentReport | null>(null);
  const [decision, setDecision] = useState<'approved' | 'rejected'>('approved');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function reload() {
    setReports(await api.adminStorePaymentReports());
  }

  useEffect(() => {
    reload().catch(() => setReports([]));
  }, []);

  function open(report: AdminStorePaymentReport, next: 'approved' | 'rejected') {
    setSelected(report);
    setDecision(next);
    setReason('');
    setError('');
  }

  async function confirm() {
    if (!selected) return;
    setSaving(true);
    setError('');
    try {
      await api.reviewStorePaymentReport(selected.id, decision, reason);
      push(decision === 'approved' ? 'Relatório aprovado.' : 'Relatório rejeitado.', 'success');
      setSelected(null);
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível rever o relatório.');
    } finally {
      setSaving(false);
    }
  }

  if (reports === null) return <TableSkeleton columns={7} rows={3} />;

  return (
    <Card className="mt-6 overflow-hidden">
      <div className="px-5 pt-5">
        <SectionTitle
          title="Relatórios de pagamentos"
          description="Ciclos de 5 dias submetidos pelas lojas. A aprovação confirma o pagamento aos utilizadores."
        />
      </div>
      {reports.length === 0 ? (
        <div className="p-5">
          <EmptyState title="Sem relatórios" description="As lojas ainda não submeteram relatórios de pagamentos." />
        </div>
      ) : (
        <div className="table-wrap">
          <table className="w-full min-w-[980px]">
            <thead className="bg-slate-50">
              <tr>
                <th className="th">Loja</th>
                <th className="th">Período</th>
                <th className="th">Devido</th>
                <th className="th">Pago</th>
                <th className="th">Falta</th>
                <th className="th">Estado</th>
                <th className="th">Ações</th>
              </tr>
            </thead>
            <tbody>
              {reports.map((report) => {
                const status = STATUS[report.status];
                return (
                  <tr key={report.id}>
                    <td className="td font-medium text-navy-900">
                      {report.store_name ?? report.store_id}
                      <p className="text-[11px] font-normal text-slate-500">{report.store_country}</p>
                    </td>
                    <td className="td text-xs">
                      {formatDate(report.period_start)} — {formatDate(report.period_end)}
                      <p className="text-[11px] text-slate-500">{report.items_count} item(ns)</p>
                    </td>
                    <td className="td">{formatMoney(report.total_due, report.currency)}</td>
                    <td className="td">{formatMoney(report.total_paid, report.currency)}</td>
                    <td className="td">{formatMoney(report.shortfall, report.currency)}</td>
                    <td className="td">
                      <Badge label={status.label} tone={status.tone} />
                      {report.review_reason && (
                        <p className="mt-1 max-w-[220px] whitespace-normal text-[11px] text-slate-500">
                          {report.review_reason}
                        </p>
                      )}
                    </td>
                    <td className="td">
                      {report.status === 'submitted' ? (
                        <div className="flex flex-col gap-1">
                          <Button size="sm" onClick={() => open(report, 'approved')}>Aprovar</Button>
                          <Button size="sm" variant="secondary" onClick={() => open(report, 'rejected')}>Rejeitar</Button>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-500">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={selected !== null}
        onClose={() => setSelected(null)}
        title={decision === 'approved' ? 'Aprovar relatório de pagamentos' : 'Rejeitar relatório de pagamentos'}
        footer={
          <>
            <Button variant="ghost" onClick={() => setSelected(null)}>Cancelar</Button>
            <Button onClick={confirm} loading={saving} variant={decision === 'rejected' ? 'danger' : 'primary'}>
              Confirmar
            </Button>
          </>
        }
      >
        {selected && (
          <div className="space-y-4 text-sm">
            <div className="rounded-lg bg-slate-50 p-3">
              <p className="font-semibold text-navy-900">{selected.store_name}</p>
              <p className="mt-1 text-xs text-slate-600">
                {formatDate(selected.period_start)} — {formatDate(selected.period_end)} · {selected.items_count} item(ns)
              </p>
              <p className="mt-1 font-semibold text-navy-900">
                Devido {formatMoney(selected.total_due, selected.currency)} · Pago{' '}
                {formatMoney(selected.total_paid, selected.currency)} · Falta{' '}
                {formatMoney(selected.shortfall, selected.currency)}
              </p>
            </div>
            {error && <Alert tone="danger">{error}</Alert>}
            <Field label="Motivo da decisão" htmlFor="payment-report-reason">
              <TextArea
                id="payment-report-reason"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                placeholder={decision === 'approved' ? 'Ex.: comprovativos conferidos.' : 'Explique o que falta corrigir.'}
              />
            </Field>
          </div>
        )}
      </Modal>
    </Card>
  );
}
