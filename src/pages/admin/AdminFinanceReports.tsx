import { useEffect, useState } from 'react';
import { BarChart3, RefreshCw } from 'lucide-react';
import type { PackageFinanceReport } from '../../types';
import { api } from '../../lib/api';
import { formatDate, formatMoney, formatUsd } from '../../lib/format';
import { Shell } from '../../components/Shell';
import { Alert, Badge, Button, Card, Field, PageHeader, SectionTitle, Spinner, Stat } from '../../components/ui';

function salesLabel(count: number) {
  return `${count} ${count === 1 ? 'venda' : 'vendas'}`;
}

function Money({ amount, currency }: { amount: number; currency: string }) {
  return (
    <div>
      <p className="font-semibold text-navy-900">{formatMoney(amount, currency)}</p>
      {currency !== 'USD' && <p className="text-xs text-slate-500">{formatUsd(amount)}</p>}
    </div>
  );
}

export function AdminFinanceReports() {
  const [report, setReport] = useState<PackageFinanceReport | null>(null);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function load(nextFrom = from, nextTo = to) {
    setLoading(true);
    setError('');
    try {
      setReport(await api.adminPackageFinanceReport(nextFrom || undefined, nextTo || undefined));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível carregar o relatório.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load('', '');
  }, []);

  return (
    <Shell>
      <PageHeader
        eyebrow="Financeiro"
        title="Relatórios de pacotes"
        description="Receita reconhecida, receita recebida e comissões das vendas de pacotes, por período, loja e pacote."
        actions={
          <Button variant="secondary" size="sm" onClick={() => load()} loading={loading}>
            <RefreshCw className="h-4 w-4" /> Atualizar
          </Button>
        }
      />

      <Card className="mt-6 p-5">
        <div className="grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <Field label="Desde" htmlFor="finance-from">
            <input
              id="finance-from"
              type="date"
              className="input"
              value={from}
              max={to || undefined}
              onChange={(event) => setFrom(event.target.value)}
            />
          </Field>
          <Field label="Até" htmlFor="finance-to">
            <input
              id="finance-to"
              type="date"
              className="input"
              value={to}
              min={from || undefined}
              onChange={(event) => setTo(event.target.value)}
            />
          </Field>
          <Button onClick={() => load()} loading={loading}>Aplicar</Button>
        </div>
      </Card>

      {error && (
        <div className="mt-4">
          <Alert tone="danger">{error}</Alert>
        </div>
      )}

      {!report ? (
        loading ? <Spinner /> : null
      ) : (
        <>
          <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-6">
            <Stat label="Vendas" value={report.totals.sales_count} hint="Pacotes confirmados" />
            <Stat label="Valor bruto" value={formatUsd(report.totals.gross_usd)} />
            <Stat label="Comissões" value={formatUsd(report.totals.commission_usd)} hint="Crédito das lojas" />
            <Stat label="Receita reconhecida" value={formatUsd(report.totals.revenue_recognized_usd)} />
            <Stat label="Receita recebida" value={formatUsd(report.totals.revenue_received_usd)} hint="Obrigações pagas" />
            <Stat label="Por receber" value={formatUsd(report.totals.pending_usd)} hint="Pendente ou aprovada" />
          </div>

          <Card className="mt-6 overflow-hidden">
            <div className="p-5">
              <SectionTitle title="Por loja" description="Vendas confirmadas no período selecionado." />
            </div>
            {report.by_store.length === 0 ? (
              <p className="px-5 pb-5 text-sm text-slate-500">Sem vendas de pacotes no período.</p>
            ) : (
              <div className="hidden md:block table-wrap">
                <table className="w-full min-w-[880px]">
                  <thead>
                    <tr>
                      <th className="th text-left">Loja</th>
                      <th className="th text-right">Vendas</th>
                      <th className="th text-right">Bruto</th>
                      <th className="th text-right">Comissão</th>
                      <th className="th text-right">Plataforma</th>
                      <th className="th text-right">Recebido</th>
                      <th className="th text-right">Por receber</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.by_store.map((row) => (
                      <tr key={`${row.store_id}-${row.currency}`}>
                        <td className="td">
                          <p className="font-semibold text-navy-900">{row.store_name}</p>
                          <p className="text-xs text-slate-500">{row.currency}</p>
                        </td>
                        <td className="td text-right">{row.sales_count}</td>
                        <td className="td text-right"><Money amount={row.gross} currency={row.currency} /></td>
                        <td className="td text-right"><Money amount={row.commission} currency={row.currency} /></td>
                        <td className="td text-right"><Money amount={row.recognized} currency={row.currency} /></td>
                        <td className="td text-right"><Money amount={row.received} currency={row.currency} /></td>
                        <td className="td text-right"><Money amount={row.pending} currency={row.currency} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <div className="divide-y divide-slate-100 md:hidden">
              {report.by_store.map((row) => (
                <div key={`${row.store_id}-${row.currency}`} className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-navy-900">{row.store_name}</p>
                      <p className="mt-0.5 text-xs text-slate-500">{salesLabel(row.sales_count)}</p>
                    </div>
                    <Badge label={row.currency} tone="neutral" />
                  </div>
                  <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 text-xs">
                    <div>
                      <dt className="text-slate-500">Bruto</dt>
                      <dd className="mt-1"><Money amount={row.gross} currency={row.currency} /></dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Comissão</dt>
                      <dd className="mt-1"><Money amount={row.commission} currency={row.currency} /></dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Plataforma</dt>
                      <dd className="mt-1"><Money amount={row.recognized} currency={row.currency} /></dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Recebido</dt>
                      <dd className="mt-1"><Money amount={row.received} currency={row.currency} /></dd>
                    </div>
                    <div className="col-span-2">
                      <dt className="text-slate-500">Por receber</dt>
                      <dd className="mt-1"><Money amount={row.pending} currency={row.currency} /></dd>
                    </div>
                  </dl>
                </div>
              ))}
            </div>
          </Card>

          <div className="mt-6 grid gap-4 lg:grid-cols-2">
            <Card className="overflow-hidden">
              <div className="p-5">
                <SectionTitle title="Por pacote" description="Desempenho comercial por pacote." />
              </div>
              {report.by_package.length === 0 ? (
                <p className="px-5 pb-5 text-sm text-slate-500">Sem dados.</p>
              ) : (
                <div className="hidden md:block table-wrap">
                  <table className="w-full min-w-[440px]">
                    <thead>
                      <tr>
                        <th className="th text-left">Pacote</th>
                        <th className="th text-right">Vendas</th>
                        <th className="th text-right">Bruto</th>
                        <th className="th text-right">Receita</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.by_package.map((row) => (
                        <tr key={`${row.package_id}-${row.currency}`}>
                          <td className="td">
                            <p className="font-semibold text-navy-900">{row.package_name}</p>
                            <p className="text-xs text-slate-500">{row.package_code} · {row.currency}</p>
                          </td>
                          <td className="td text-right">{row.sales_count}</td>
                          <td className="td text-right"><Money amount={row.gross} currency={row.currency} /></td>
                          <td className="td text-right"><Money amount={row.recognized} currency={row.currency} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <div className="divide-y divide-slate-100 md:hidden">
                {report.by_package.map((row) => (
                  <div key={`${row.package_id}-${row.currency}`} className="p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-navy-900">{row.package_name}</p>
                        <p className="mt-0.5 truncate text-xs text-slate-500">
                          {row.package_code} · {salesLabel(row.sales_count)}
                        </p>
                      </div>
                      <Badge label={row.currency} tone="neutral" />
                    </div>
                    <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 text-xs">
                      <div>
                        <dt className="text-slate-500">Bruto</dt>
                        <dd className="mt-1"><Money amount={row.gross} currency={row.currency} /></dd>
                      </div>
                      <div>
                        <dt className="text-slate-500">Receita</dt>
                        <dd className="mt-1"><Money amount={row.recognized} currency={row.currency} /></dd>
                      </div>
                    </dl>
                  </div>
                ))}
              </div>
            </Card>

            <Card className="overflow-hidden">
              <div className="p-5">
                <SectionTitle title="Por dia" description="Valores convertidos para USD." />
              </div>
              {report.by_day.length === 0 ? (
                <p className="px-5 pb-5 text-sm text-slate-500">Sem dados.</p>
              ) : (
                <div className="hidden md:block table-wrap">
                  <table className="w-full min-w-[520px]">
                    <thead>
                      <tr>
                        <th className="th text-left">Dia</th>
                        <th className="th text-right">Vendas</th>
                        <th className="th text-right">Bruto</th>
                        <th className="th text-right">Receita</th>
                        <th className="th text-right">Recebido</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.by_day.map((row) => (
                        <tr key={row.day}>
                          <td className="td font-semibold text-navy-900">{formatDate(row.day)}</td>
                          <td className="td text-right">{row.sales_count}</td>
                          <td className="td text-right">{formatUsd(row.gross_usd)}</td>
                          <td className="td text-right">{formatUsd(row.revenue_usd)}</td>
                          <td className="td text-right">{formatUsd(row.received_usd)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <div className="divide-y divide-slate-100 md:hidden">
                {report.by_day.map((row) => (
                  <div key={row.day} className="p-4">
                    <div className="flex items-center justify-between gap-3">
                      <p className="font-semibold text-navy-900">{formatDate(row.day)}</p>
                      <p className="text-xs text-slate-500">{salesLabel(row.sales_count)}</p>
                    </div>
                    <dl className="mt-3 grid grid-cols-3 gap-2 text-xs">
                      <div>
                        <dt className="text-slate-500">Bruto</dt>
                        <dd className="mt-1 font-semibold text-navy-900">{formatUsd(row.gross_usd)}</dd>
                      </div>
                      <div>
                        <dt className="text-slate-500">Receita</dt>
                        <dd className="mt-1 font-semibold text-navy-900">{formatUsd(row.revenue_usd)}</dd>
                      </div>
                      <div>
                        <dt className="text-slate-500">Recebido</dt>
                        <dd className="mt-1 font-semibold text-navy-900">{formatUsd(row.received_usd)}</dd>
                      </div>
                    </dl>
                  </div>
                ))}
              </div>
            </Card>
          </div>

          <p className="mt-4 flex items-center gap-2 text-xs text-slate-500">
            <BarChart3 className="h-4 w-4" /> A receita reconhecida é a receita registada na venda; a recebida é a
            obrigação da loja já marcada como paga. Os totais em USD usam as taxas de câmbio atuais.
          </p>
        </>
      )}
    </Shell>
  );
}
