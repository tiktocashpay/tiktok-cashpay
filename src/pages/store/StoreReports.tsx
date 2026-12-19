import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { StoreCompliance, StoreMetrics, StorePaymentReport, StorePaymentReportPreview } from '../../types';
import { api } from '../../lib/api';
import { AD_STATUS, formatDate, formatMoney } from '../../lib/format';
import { useMyStore } from '../../lib/useMyStore';
import { Shell } from '../../components/Shell';
import { useToast } from '../../lib/toast';
import { Alert, Badge, Button, Card, EmptyState, Field, SectionTitle, Spinner, Stat, TextArea } from '../../components/ui';

const COMPLIANCE_STATE: Record<StoreCompliance['status'], { label: string; tone: 'info' | 'success' | 'warning' | 'danger' }> = {
  compliant: { label: 'Em conformidade', tone: 'success' },
  warning: { label: 'Aviso', tone: 'warning' },
  overdue: { label: 'Pagamentos em atraso', tone: 'warning' },
  suspended: { label: 'Loja suspensa', tone: 'danger' },
  reinstated: { label: 'Regularizada', tone: 'info' },
};

const PAYMENT_REPORT_STATUS: Record<StorePaymentReport['status'], { label: string; tone: 'info' | 'success' | 'danger' }> = {
  submitted: { label: 'Submetido', tone: 'info' },
  approved: { label: 'Aprovado', tone: 'success' },
  rejected: { label: 'Rejeitado', tone: 'danger' },
};

function isoDaysAgo(days: number) {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() - days);
  return date.toISOString().slice(0, 10);
}

export function StoreReports() {
  const { store, loading } = useMyStore();
  const { push } = useToast();
  const [rows, setRows] = useState<StoreMetrics[]>([]);
  const [periodStart, setPeriodStart] = useState(() => isoDaysAgo(4));
  const [periodEnd, setPeriodEnd] = useState(() => isoDaysAgo(0));
  const [preview, setPreview] = useState<StorePaymentReportPreview | null>(null);
  const [paymentReports, setPaymentReports] = useState<StorePaymentReport[]>([]);
  const [reportNotes, setReportNotes] = useState('');
  const [reportError, setReportError] = useState('');
  const [reportSaving, setReportSaving] = useState(false);
  const [reportReload, setReportReload] = useState(0);
  const [compliance, setCompliance] = useState<StoreCompliance | null>(null);

  useEffect(() => {
    if (!store) return;
    let active = true;
    api.storeMetrics(store.id).then((data) => {
      if (active) setRows(data);
    });
    return () => {
      active = false;
    };
  }, [store]);

  useEffect(() => {
    if (!store) return;
    let active = true;
    api.storeCompliance(store.id).then((data) => {
      if (active) setCompliance(data);
    }).catch(() => {
      if (active) setCompliance(null);
    });
    return () => {
      active = false;
    };
  }, [store]);

  useEffect(() => {
    if (!store) return;
    let active = true;
    api.storePaymentReports(store.id).then((data) => {
      if (active) setPaymentReports(data);
    });
    return () => {
      active = false;
    };
  }, [store, reportReload]);

  useEffect(() => {
    if (!store) return;
    let active = true;
    setReportError('');
    api.previewStorePaymentReport(store.id, periodStart, periodEnd)
      .then((data) => {
        if (active) setPreview(data);
      })
      .catch((err) => {
        if (!active) return;
        setPreview(null);
        setReportError(err instanceof Error ? err.message : 'Não foi possível calcular o relatório.');
      });
    return () => {
      active = false;
    };
  }, [store, periodStart, periodEnd, reportReload]);

  async function submitPaymentReport() {
    if (!store || !preview?.can_submit) return;
    setReportSaving(true);
    setReportError('');
    try {
      await api.submitStorePaymentReport(store.id, periodStart, periodEnd, reportNotes);
      push('Relatório de pagamentos submetido.', 'success');
      setReportNotes('');
      setReportReload((value) => value + 1);
    } catch (err) {
      setReportError(err instanceof Error ? err.message : 'Não foi possível submeter o relatório.');
    } finally {
      setReportSaving(false);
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
          description="Crie a sua loja para consultar relatórios."
          action={
            <Link to="/app/criar-loja">
              <Button>Criar loja</Button>
            </Link>
          }
        />
      </Shell>
    );
  }

  const totals = rows.reduce(
    (acc, row) => ({
      impressions: acc.impressions + row.impressions,
      starts: acc.starts + row.starts,
      completions: acc.completions + row.completions,
      abandonments: acc.abandonments + row.abandonments,
      complaints: acc.complaints + row.complaints,
    }),
    { impressions: 0, starts: 0, completions: 0, abandonments: 0, complaints: 0 },
  );

  const completionRate = totals.starts > 0 ? Math.round((totals.completions / totals.starts) * 100) : 0;
  const abandonmentRate = totals.starts > 0 ? Math.round((totals.abandonments / totals.starts) * 100) : 0;

  return (
    <Shell>
      <h1 className="text-2xl font-bold text-navy-900">Relatórios</h1>
      <p className="mt-1 text-sm text-slate-600">
        Métricas observáveis por anúncio. Não exibimos estimativas nem métricas fictícias.
      </p>

      {compliance && (
        <div className="mt-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge label={COMPLIANCE_STATE[compliance.status].label} tone={COMPLIANCE_STATE[compliance.status].tone} />
            {compliance.reason && <span className="text-xs text-slate-600">{compliance.reason}</span>}
          </div>
          {['warning', 'overdue', 'suspended'].includes(compliance.status) && (
            <div className="mt-2">
              <Alert tone={compliance.status === 'suspended' ? 'danger' : 'warning'}>
                {compliance.status === 'suspended'
                  ? 'A loja está suspensa para novas compras de pacotes e publicidade externa. Submeta o relatório de pagamentos e regularize com a administração.'
                  : compliance.status === 'overdue'
                    ? 'Existem pagamentos a utilizadores vencidos. Regularize e submeta o relatório para evitar a suspensão.'
                    : 'Existe uma situação por regularizar. Consulte o motivo e contacte a administração.'}
              </Alert>
            </div>
          )}
        </div>
      )}

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Inícios" value={totals.starts} hint="Eventos de reprodução registados" />
        <Stat label="Conclusões" value={totals.completions} hint={`${completionRate}% dos inícios`} />
        <Stat label="Abandono" value={totals.abandonments} hint={`${abandonmentRate}% dos inícios`} />
        <Stat label="Reclamações" value={totals.complaints} hint="Reportadas pela audiência" />
      </div>

      {rows.length === 0 ? (
        <div className="mt-6">
          <EmptyState
            title="Sem métricas"
            description="As métricas aparecem quando os anúncios entram na distribuição. Crie e ative um anúncio aprovado."
            action={
              <Link to="/app/loja/anuncios">
                <Button variant="secondary">Gerir anúncios</Button>
              </Link>
            }
          />
        </div>
      ) : (
        <Card className="mt-6 overflow-hidden">
          <div className="px-5 pt-5">
            <SectionTitle title="Desempenho por anúncio" description="Dados acumulados desde a criação." />
          </div>
          <div className="table-wrap">
            <table className="w-full min-w-[840px]">
              <thead className="bg-slate-50">
                <tr>
                  <th className="th">Anúncio</th>
                  <th className="th">Estado</th>
                  <th className="th">Inícios</th>
                  <th className="th">Conclusões</th>
                  <th className="th">Conclusão</th>
                  <th className="th">Abandono</th>
                  <th className="th">Reclamações</th>
                  <th className="th">Tempo médio</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const rate = row.starts > 0 ? Math.round((row.completions / row.starts) * 100) : 0;
                  return (
                    <tr key={row.ad_id}>
                      <td className="td max-w-[240px] truncate font-medium">{row.ad_title}</td>
                      <td className="td">
                        <Badge label={AD_STATUS[row.status].label} tone={AD_STATUS[row.status].tone} />
                      </td>
                      <td className="td">{row.starts}</td>
                      <td className="td">{row.completions}</td>
                      <td className="td">{rate}%</td>
                      <td className="td">{row.abandonments}</td>
                      <td className="td">{row.complaints}</td>
                      <td className="td">{row.avg_watched_seconds}s</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="border-t border-slate-100 px-5 py-3 text-xs text-slate-500">
            Origem: eventos do player (início, conclusão, abandono) e reclamações da audiência. Tempos são aproximados ao
            segundo.
          </p>
        </Card>
      )}

      <Card className="mt-6 p-5">
        <SectionTitle
          title="Relatório de pagamentos (5 dias)"
          description="Agrupe os pagamentos a utilizadores do período e submeta para aprovação financeira. O histórico é imutável."
        />
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Início do período" htmlFor="payment-report-start">
            <input
              id="payment-report-start"
              type="date"
              className="input"
              value={periodStart}
              onChange={(event) => setPeriodStart(event.target.value)}
            />
          </Field>
          <Field label="Fim do período" htmlFor="payment-report-end">
            <input
              id="payment-report-end"
              type="date"
              className="input"
              value={periodEnd}
              onChange={(event) => setPeriodEnd(event.target.value)}
            />
          </Field>
          <Stat label="Devido" value={preview ? formatMoney(preview.total_due, preview.currency ?? 'USD') : '—'} />
          <Stat
            label="Por pagar"
            value={preview ? formatMoney(preview.shortfall, preview.currency ?? 'USD') : '—'}
            hint={preview ? `${preview.items_count} item(ns)` : undefined}
          />
        </div>
        {reportError && <div className="mt-3"><Alert tone={preview ? 'warning' : 'danger'}>{reportError}</Alert></div>}
        {preview?.existing_report && (
          <div className="mt-3">
            <Alert tone="info">
              Este período já foi submetido ({PAYMENT_REPORT_STATUS[preview.existing_report.status].label.toLowerCase()}).
            </Alert>
          </div>
        )}
        {preview && preview.items.length > 0 && (
          <div className="mt-4 table-wrap">
            <table className="w-full min-w-[680px]">
              <thead className="bg-slate-50">
                <tr>
                  <th className="th">Utilizador</th>
                  <th className="th">Vencimento</th>
                  <th className="th">Devido</th>
                  <th className="th">Pago</th>
                  <th className="th">Estado</th>
                  <th className="th">Referência</th>
                </tr>
              </thead>
              <tbody>
                {preview.items.map((item) => (
                  <tr key={item.obligation_id}>
                    <td className="td font-medium">{item.user_name ?? 'Utilizador'}</td>
                    <td className="td text-xs">{item.due_date ? formatDate(item.due_date) : '—'}</td>
                    <td className="td">{formatMoney(item.amount_due, item.currency)}</td>
                    <td className="td">{formatMoney(item.amount_paid, item.currency)}</td>
                    <td className="td text-xs">{item.obligation_status}</td>
                    <td className="td text-xs">{item.payment_reference ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="mt-4">
          <Field label="Observação (opcional)" htmlFor="payment-report-notes">
            <TextArea
              id="payment-report-notes"
              value={reportNotes}
              onChange={(event) => setReportNotes(event.target.value)}
              placeholder="Ex.: pagamentos por mobile money confirmados."
            />
          </Field>
        </div>
        <div className="mt-3 flex justify-end">
          <Button
            onClick={submitPaymentReport}
            loading={reportSaving}
            disabled={!preview?.can_submit}
          >
            Submeter relatório
          </Button>
        </div>
      </Card>

      <Card className="mt-6 overflow-hidden">
        <div className="px-5 pt-5">
          <SectionTitle title="Histórico de relatórios" description="Submissões e decisões financeiras." />
        </div>
        {paymentReports.length === 0 ? (
          <p className="px-5 py-6 text-sm text-slate-500">Ainda não há relatórios submetidos.</p>
        ) : (
          <div className="table-wrap">
            <table className="w-full min-w-[840px]">
              <thead className="bg-slate-50">
                <tr>
                  <th className="th">Período</th>
                  <th className="th">Devido</th>
                  <th className="th">Pago</th>
                  <th className="th">Falta</th>
                  <th className="th">Estado</th>
                  <th className="th">Submetido</th>
                  <th className="th">Decisão</th>
                </tr>
              </thead>
              <tbody>
                {paymentReports.map((report) => {
                  const status = PAYMENT_REPORT_STATUS[report.status];
                  return (
                    <tr key={report.id}>
                      <td className="td text-xs">{formatDate(report.period_start)} — {formatDate(report.period_end)}</td>
                      <td className="td">{formatMoney(report.total_due, report.currency)}</td>
                      <td className="td">{formatMoney(report.total_paid, report.currency)}</td>
                      <td className="td">{formatMoney(report.shortfall, report.currency)}</td>
                      <td className="td"><Badge label={status.label} tone={status.tone} /></td>
                      <td className="td text-xs">{formatDate(report.submitted_at)}</td>
                      <td className="td">
                        {report.reconciled_at ? (
                          <Badge label="Fechado" tone="success" />
                        ) : report.status === 'approved' ? (
                          <Badge label="Fecho pendente" tone="warning" />
                        ) : (
                          <span className="text-xs text-slate-500">—</span>
                        )}
                      </td>
                      <td className="td text-xs">{report.review_reason ?? '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </Shell>
  );
}
