import { useEffect, useState } from 'react';
import { BarChart3, RefreshCw } from 'lucide-react';
import type { AdminStoreDeclaration, PackageFinanceReport } from '../../types';
import { api } from '../../lib/api';
import { formatDate, formatMoney, formatUsd } from '../../lib/format';
import { Shell } from '../../components/Shell';
import {
  Alert,
  Badge,
  Button,
  Card,
  Field,
  Modal,
  PageHeader,
  SectionTitle,
  Spinner,
  Stat,
  TextInput,
} from '../../components/ui';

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
  const [declarations, setDeclarations] = useState<AdminStoreDeclaration[]>([]);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [paying, setPaying] = useState<AdminStoreDeclaration | null>(null);
  const [reference, setReference] = useState('');
  const [saving, setSaving] = useState(false);

  async function load(nextFrom = from, nextTo = to) {
    setLoading(true);
    setError('');
    try {
      const [nextReport, nextDeclarations] = await Promise.all([
        api.adminPackageFinanceReport(nextFrom || undefined, nextTo || undefined),
        api.adminStoreDeclarations(),
      ]);
      setReport(nextReport);
      setDeclarations(nextDeclarations);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível carregar o relatório.');
    } finally {
      setLoading(false);
    }
  }

  async function payDeclaration() {
    if (!paying) return;
    if (reference.trim().length < 3) {
      setError('Indique a referência da declaração.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await api.adminPayStoreDeclaration(paying.id, reference.trim());
      setPaying(null);
      setReference('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível pagar a declaração.');
    } finally {
      setSaving(false);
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
        description="Vendas de pacotes, receita da loja e declarações de 15% por período, loja e pacote."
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
            <Stat label="Receita da loja" value={formatUsd(report.totals.commission_usd)} hint="Pacotes confirmados" />
            <Stat label="Declaração registada" value={formatUsd(report.totals.revenue_recognized_usd)} />
            <Stat label="Declaração paga" value={formatUsd(report.totals.revenue_received_usd)} />
            <Stat label="Declaração pendente" value={formatUsd(report.totals.pending_usd)} />
          </div>

          <Card className="mt-6 overflow-hidden">
            <div className="p-5">
              <SectionTitle
                title="Declarações das lojas"
                description="15% declarado depois de a loja atingir 420% da assinatura. O pagamento debita o cofre de declaração."
              />
            </div>
            {declarations.length === 0 ? (
              <p className="px-5 pb-5 text-sm text-slate-500">Sem declarações registadas.</p>
            ) : (
              <div className="table-wrap">
                <table className="w-full min-w-[760px]">
                  <thead className="bg-slate-50">
                    <tr>
                      <th className="th">Loja</th>
                      <th className="th">Criada</th>
                      <th className="th">Vencimento</th>
                      <th className="th">Estado</th>
                      <th className="th text-right">Valor</th>
                      <th className="th text-right">Ação</th>
                    </tr>
                  </thead>
                  <tbody>
                    {declarations.map((declaration) => (
                      <tr key={declaration.id}>
                        <td className="td">
                          <p className="font-semibold text-navy-900">{declaration.store_name}</p>
                          <p className="text-xs text-slate-500">{declaration.country}</p>
                        </td>
                        <td className="td">{formatDate(declaration.created_at)}</td>
                        <td className="td">{declaration.due_date ? formatDate(declaration.due_date) : '—'}</td>
                        <td className="td">
                          <Badge
                            label={declaration.status === 'paid' ? 'Paga' : declaration.status === 'pending' ? 'Pendente' : 'Cancelada'}
                            tone={declaration.status === 'paid' ? 'success' : declaration.status === 'pending' ? 'warning' : 'neutral'}
                          />
                        </td>
                        <td className="td text-right font-medium">
                          {formatMoney(declaration.amount, declaration.currency)}
                        </td>
                        <td className="td text-right">
                          {declaration.status === 'pending' && (
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => {
                                setPaying(declaration);
                                setReference(`DECL-${declaration.store_id.slice(0, 8)}`);
                              }}
                            >
                              Pagar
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
                      <th className="th text-right">Loja</th>
                      <th className="th text-right">Declaração</th>
                      <th className="th text-right">Decl. paga</th>
                      <th className="th text-right">Decl. pendente</th>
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
                      <dt className="text-slate-500">Loja</dt>
                      <dd className="mt-1"><Money amount={row.commission} currency={row.currency} /></dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Declaração</dt>
                      <dd className="mt-1"><Money amount={row.recognized} currency={row.currency} /></dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Decl. paga</dt>
                      <dd className="mt-1"><Money amount={row.received} currency={row.currency} /></dd>
                    </div>
                    <div className="col-span-2">
                      <dt className="text-slate-500">Decl. pendente</dt>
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
                        <dt className="text-slate-500">Declaração</dt>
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
                        <th className="th text-right">Decl. paga</th>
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
                        <dt className="text-slate-500">Declaração</dt>
                        <dd className="mt-1 font-semibold text-navy-900">{formatUsd(row.revenue_usd)}</dd>
                      </div>
                      <div>
                        <dt className="text-slate-500">Decl. paga</dt>
                        <dd className="mt-1 font-semibold text-navy-900">{formatUsd(row.received_usd)}</dd>
                      </div>
                    </dl>
                  </div>
                ))}
              </div>
            </Card>
          </div>

          <p className="mt-4 flex items-center gap-2 text-xs text-slate-500">
            <BarChart3 className="h-4 w-4" /> A receita reconhecida é a declaração de 15% já registada; a recebida
            é a declaração paga. Os totais em USD usam as taxas de câmbio atuais.
          </p>
        </>
      )}

      <Modal
        open={Boolean(paying)}
        onClose={() => setPaying(null)}
        title="Pagar declaração"
        footer={
          <>
            <Button variant="ghost" onClick={() => setPaying(null)}>Cancelar</Button>
            <Button loading={saving} onClick={() => void payDeclaration()}>Confirmar pagamento</Button>
          </>
        }
      >
        <div className="space-y-4">
          {paying && (
            <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-600">
              {paying.store_name} · {formatMoney(paying.amount, paying.currency)}
            </p>
          )}
          <Field label="Referência" htmlFor="declaration-reference" hint="Referência do pagamento da declaração.">
            <TextInput
              id="declaration-reference"
              value={reference}
              onChange={(event) => setReference(event.target.value)}
              placeholder="DECL-2026-001"
            />
          </Field>
        </div>
      </Modal>
    </Shell>
  );
}
