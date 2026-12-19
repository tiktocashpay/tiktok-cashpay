import { useEffect, useState } from 'react';
import type { AdminStoreCompliance, AdminStorePaymentReport, PaymentCycleOverview, StoreComplianceStatus } from '../types';
import { api } from '../lib/api';
import { formatDate, formatMoney } from '../lib/format';
import { useToast } from '../lib/toast';
import { Alert, Badge, Button, Card, EmptyState, Field, Modal, SectionTitle, Stat, TableSkeleton, TextArea } from './ui';

const STATUS: Record<AdminStorePaymentReport['status'], { label: string; tone: 'info' | 'success' | 'danger' }> = {
  submitted: { label: 'Submetido', tone: 'info' },
  approved: { label: 'Aprovado', tone: 'success' },
  rejected: { label: 'Rejeitado', tone: 'danger' },
};

const COMPLIANCE: Record<StoreComplianceStatus, { label: string; tone: 'neutral' | 'info' | 'success' | 'warning' | 'danger' }> = {
  compliant: { label: 'Em conformidade', tone: 'success' },
  warning: { label: 'Aviso', tone: 'warning' },
  overdue: { label: 'Em atraso', tone: 'warning' },
  suspended: { label: 'Suspensa', tone: 'danger' },
  reinstated: { label: 'Regularizada', tone: 'info' },
};

export function AdminStorePaymentReports() {
  const { push } = useToast();
  const [reports, setReports] = useState<AdminStorePaymentReport[] | null>(null);
  const [compliances, setCompliances] = useState<AdminStoreCompliance[] | null>(null);
  const [overview, setOverview] = useState<PaymentCycleOverview | null>(null);
  const [selected, setSelected] = useState<AdminStorePaymentReport | null>(null);
  const [decision, setDecision] = useState<'approved' | 'rejected'>('approved');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [complianceTarget, setComplianceTarget] = useState<{
    store_id: string;
    store_name: string;
    status: StoreComplianceStatus;
  } | null>(null);
  const [complianceStatus, setComplianceStatus] = useState<StoreComplianceStatus>('suspended');
  const [complianceReason, setComplianceReason] = useState('');
  const [complianceError, setComplianceError] = useState('');
  const [complianceSaving, setComplianceSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [cycleTarget, setCycleTarget] = useState<AdminStorePaymentReport | null>(null);
  const [cycleReason, setCycleReason] = useState('');
  const [cycleError, setCycleError] = useState('');
  const [cycleSaving, setCycleSaving] = useState(false);

  async function reload() {
    const [nextReports, nextCompliances, nextOverview] = await Promise.all([
      api.adminStorePaymentReports(),
      api.adminStoreCompliances(),
      api.paymentCycleOverview(),
    ]);
    setReports(nextReports);
    setCompliances(nextCompliances);
    setOverview(nextOverview);
  }

  useEffect(() => {
    reload().catch(() => {
      setReports([]);
      setCompliances([]);
      setOverview(null);
    });
  }, []);

  function open(report: AdminStorePaymentReport, next: 'approved' | 'rejected') {
    setComplianceTarget(null);
    setSelected(report);
    setDecision(next);
    setReason('');
    setError('');
  }

  function openCompliance(report: AdminStorePaymentReport, next: StoreComplianceStatus) {
    setSelected(null);
    setComplianceTarget({
      store_id: report.store_id,
      store_name: report.store_name ?? report.store_id,
      status: report.compliance_status,
    });
    setComplianceStatus(next);
    setComplianceReason('');
    setComplianceError('');
  }

  async function confirmCompliance() {
    if (!complianceTarget) return;
    setComplianceSaving(true);
    setComplianceError('');
    try {
      await api.adminSetStoreCompliance(complianceTarget.store_id, complianceStatus, complianceReason);
      push(`Conformidade atualizada para ${COMPLIANCE[complianceStatus].label.toLowerCase()}.`, 'success');
      setComplianceTarget(null);
      await reload();
    } catch (err) {
      setComplianceError(err instanceof Error ? err.message : 'Não foi possível atualizar a conformidade.');
    } finally {
      setComplianceSaving(false);
    }
  }

  async function refreshCompliance() {
    setRefreshing(true);
    try {
      const result = await api.adminRefreshStoreCompliance();
      push(
        `Conformidade atualizada: ${result.marked_overdue} em atraso, ${result.cleared} regularizada(s).`,
        'success',
      );
      await reload();
    } catch (err) {
      push(err instanceof Error ? err.message : 'Não foi possível atualizar os atrasos.', 'error');
    } finally {
      setRefreshing(false);
    }
  }

  function openCycle(report: AdminStorePaymentReport) {
    setSelected(null);
    setComplianceTarget(null);
    setCycleTarget(report);
    setCycleReason('');
    setCycleError('');
  }

  async function confirmCycle() {
    if (!cycleTarget) return;
    setCycleSaving(true);
    setCycleError('');
    try {
      await api.reconcileStorePaymentReport(cycleTarget.id, cycleReason);
      push('Ciclo de pagamentos fechado e reconciliado.', 'success');
      setCycleTarget(null);
      await reload();
    } catch (err) {
      setCycleError(err instanceof Error ? err.message : 'Não foi possível fechar o ciclo.');
    } finally {
      setCycleSaving(false);
    }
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

  if (reports === null || compliances === null || overview === null) return <TableSkeleton columns={8} rows={3} />;

  return (
    <>
    {overview && (
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Reserva USD" value={formatMoney(overview.reserve_usd, 'USD')} hint="Saldo do cofre de pagamentos" />
        <Stat label="Ciclos abertos" value={overview.open_cycles} hint={`${overview.closed_cycles} fechado(s)`} />
        <Stat label="Pagamentos pendentes" value={overview.pending_user_payouts} hint="A utilizadores" />
        <Stat label="Pagamentos vencidos" value={overview.overdue_user_payouts} hint="Requerem regularização" />
      </div>
    )}
    <Card className="mt-6 overflow-hidden">
      <div className="flex flex-wrap items-start justify-between gap-3 px-5 pt-5">
        <SectionTitle
          title="Conformidade das lojas"
          description="Estado operacional, atrasos e suspensões. A suspensão bloqueia novas compras de pacotes e publicidade externa."
        />
        <Button size="sm" variant="secondary" loading={refreshing} onClick={refreshCompliance}>
          Atualizar atrasos
        </Button>
      </div>
      {compliances.length === 0 ? (
        <p className="px-5 py-6 text-sm text-slate-500">Não há lojas ativas.</p>
      ) : (
        <div className="table-wrap">
          <table className="w-full min-w-[720px]">
            <thead className="bg-slate-50">
              <tr>
                <th className="th">Loja</th>
                <th className="th">Conformidade</th>
                <th className="th">Motivo</th>
                <th className="th">Ação</th>
              </tr>
            </thead>
            <tbody>
              {compliances.map((store) => (
                <tr key={store.store_id}>
                  <td className="td font-medium text-navy-900">
                    {store.store_name}
                    <p className="text-[11px] font-normal text-slate-500">{store.store_country}</p>
                  </td>
                  <td className="td">
                    <Badge label={COMPLIANCE[store.status].label} tone={COMPLIANCE[store.status].tone} />
                  </td>
                  <td className="td max-w-[320px] text-xs text-slate-600">{store.reason || '—'}</td>
                  <td className="td">
                    {store.status === 'suspended' ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setSelected(null);
                          setComplianceTarget({ store_id: store.store_id, store_name: store.store_name, status: store.status });
                          setComplianceStatus('reinstated');
                          setComplianceReason('');
                          setComplianceError('');
                        }}
                      >
                        Regularizar
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setSelected(null);
                          setComplianceTarget({ store_id: store.store_id, store_name: store.store_name, status: store.status });
                          setComplianceStatus('suspended');
                          setComplianceReason('');
                          setComplianceError('');
                        }}
                      >
                        Suspender
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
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
          <table className="w-full min-w-[1100px]">
            <thead className="bg-slate-50">
              <tr>
                <th className="th">Loja</th>
                <th className="th">Período</th>
                <th className="th">Devido</th>
                <th className="th">Pago</th>
                <th className="th">Falta</th>
                <th className="th">Conformidade</th>
                <th className="th">Relatório</th>
                <th className="th">Ciclo</th>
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
                      <Badge
                        label={COMPLIANCE[report.compliance_status].label}
                        tone={COMPLIANCE[report.compliance_status].tone}
                      />
                      {report.compliance_reason && (
                        <p className="mt-1 max-w-[180px] whitespace-normal text-[11px] text-slate-500">
                          {report.compliance_reason}
                        </p>
                      )}
                      <div className="mt-2">
                        {report.compliance_status === 'suspended' ? (
                          <Button size="sm" variant="secondary" onClick={() => openCompliance(report, 'reinstated')}>
                            Regularizar
                          </Button>
                        ) : (
                          <Button size="sm" variant="ghost" onClick={() => openCompliance(report, 'suspended')}>
                            Suspender
                          </Button>
                        )}
                      </div>
                    </td>
                    <td className="td">
                      <Badge label={status.label} tone={status.tone} />
                      {report.review_reason && (
                        <p className="mt-1 max-w-[220px] whitespace-normal text-[11px] text-slate-500">
                          {report.review_reason}
                        </p>
                      )}
                    </td>
                    <td className="td">
                      {report.reconciled_at ? (
                        <div>
                          <Badge label="Fechado" tone="success" />
                          <p className="mt-1 text-[11px] text-slate-500">{formatDate(report.reconciled_at)}</p>
                        </div>
                      ) : report.status === 'approved' ? (
                        <Button size="sm" variant="secondary" onClick={() => openCycle(report)}>
                          Fechar ciclo
                        </Button>
                      ) : (
                        <span className="text-xs text-slate-500">—</span>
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

      <Modal
        open={cycleTarget !== null}
        onClose={() => setCycleTarget(null)}
        title="Fechar e reconciliar ciclo"
        footer={
          <>
            <Button variant="ghost" onClick={() => setCycleTarget(null)}>Cancelar</Button>
            <Button onClick={confirmCycle} loading={cycleSaving}>
              Fechar ciclo
            </Button>
          </>
        }
      >
        {cycleTarget && (
          <div className="space-y-4 text-sm">
            <div className="rounded-lg bg-slate-50 p-3">
              <p className="font-semibold text-navy-900">{cycleTarget.store_name}</p>
              <p className="mt-1 text-xs text-slate-600">
                {formatDate(cycleTarget.period_start)} — {formatDate(cycleTarget.period_end)} ·{' '}
                {cycleTarget.items_count} item(ns)
              </p>
              <p className="mt-1 font-semibold text-navy-900">
                Devido {formatMoney(cycleTarget.total_due, cycleTarget.currency)} · Pago{' '}
                {formatMoney(cycleTarget.total_paid, cycleTarget.currency)}
              </p>
              <p className="mt-2 text-xs text-slate-600">
                O fecho exige totais conferidos, todas as obrigações pagas e valor em falta igual a zero. Guarda um
                retrato do ciclo e da reserva.
              </p>
            </div>
            {cycleError && <Alert tone="danger">{cycleError}</Alert>}
            <Field label="Nota de fecho" htmlFor="cycle-reason">
              <TextArea
                id="cycle-reason"
                value={cycleReason}
                onChange={(event) => setCycleReason(event.target.value)}
                placeholder="Ex.: comprovativos conferidos e ciclo encerrado."
              />
            </Field>
          </div>
        )}
      </Modal>

      <Modal
        open={complianceTarget !== null}
        onClose={() => setComplianceTarget(null)}
        title={complianceStatus === 'suspended' ? 'Suspender loja' : 'Regularizar loja'}
        footer={
          <>
            <Button variant="ghost" onClick={() => setComplianceTarget(null)}>Cancelar</Button>
            <Button
              onClick={confirmCompliance}
              loading={complianceSaving}
              variant={complianceStatus === 'suspended' ? 'danger' : 'primary'}
            >
              Confirmar
            </Button>
          </>
        }
      >
        {complianceTarget && (
          <div className="space-y-4 text-sm">
            <div className="rounded-lg bg-slate-50 p-3">
              <p className="font-semibold text-navy-900">{complianceTarget.store_name}</p>
              <p className="mt-1 text-xs text-slate-600">
                Estado atual: {COMPLIANCE[complianceTarget.status].label}
              </p>
              {complianceStatus === 'suspended' && (
                <p className="mt-2 text-xs text-slate-600">
                  A suspensão bloqueia novas compras de pacotes e novos pedidos de publicidade externa. O histórico
                  mantém-se e a loja pode ser regularizada.
                </p>
              )}
            </div>
            {complianceError && <Alert tone="danger">{complianceError}</Alert>}
            <Field label="Motivo" htmlFor="compliance-reason">
              <TextArea
                id="compliance-reason"
                value={complianceReason}
                onChange={(event) => setComplianceReason(event.target.value)}
                placeholder={
                  complianceStatus === 'suspended'
                    ? 'Ex.: relatório de pagamentos rejeitado e pagamentos vencidos.'
                    : 'Ex.: pagamentos regularizados e relatório aprovado.'
                }
              />
            </Field>
          </div>
        )}
      </Modal>
    </Card>
    </>
  );
}
