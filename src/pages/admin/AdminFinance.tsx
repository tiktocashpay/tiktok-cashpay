import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRightLeft, Check, Landmark, Plus, RefreshCw, Wallet, X } from 'lucide-react';
import type {
  FinanceSummary,
  FinancialObligationKind,
  StoreFinancialObligation,
} from '../../types';
import { api } from '../../lib/api';
import { formatDate, formatDateTime, formatMoney, STORE_STATUS } from '../../lib/format';
import { useToast } from '../../lib/toast';
import { Shell } from '../../components/Shell';
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Modal,
  SectionTitle,
  Select,
  Spinner,
  Stat,
  TextArea,
  TextInput,
} from '../../components/ui';

const OBLIGATION_KIND: Record<FinancialObligationKind, string> = {
  user_payout: 'Pagamento a utilizador',
  platform_fee: 'Taxa da plataforma',
  adjustment: 'Ajuste',
};

const OBLIGATION_STATUS: Record<
  StoreFinancialObligation['status'],
  { label: string; tone: 'neutral' | 'info' | 'success' | 'warning' | 'danger' }
> = {
  pending: { label: 'Pendente', tone: 'warning' },
  approved: { label: 'Aprovada', tone: 'info' },
  paid: { label: 'Paga', tone: 'success' },
  cancelled: { label: 'Cancelada', tone: 'neutral' },
};

const MOVEMENT_KIND: Record<string, string> = {
  subscription_confirmed: 'Assinatura confirmada',
  reserve_transfer: 'Transferência para reserva',
  obligation_paid: 'Obrigação paga',
  adjustment: 'Ajuste',
  company_revenue: 'Receita de empresa',
  purchase_confirmed: 'Compra de anúncio/assinatura',
  user_earning: 'Valor declarado a utilizador',
  withdrawal_paid: 'Levantamento pago',
};

const EMPTY_OBLIGATION = {
  store_id: '',
  kind: 'user_payout' as FinancialObligationKind,
  amount: '',
  currency: 'AOA',
  due_date: '',
  description: '',
};

function totalsLabel(rows: { currency: string; confirmed_total?: number; pending_total?: number; paid_total?: number }[]) {
  if (rows.length === 0) return '—';
  return rows
    .map((row) => formatMoney(row.confirmed_total ?? row.pending_total ?? row.paid_total ?? 0, row.currency))
    .join(' · ');
}

export function AdminFinance() {
  const { push } = useToast();
  const [summary, setSummary] = useState<FinanceSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [transferOpen, setTransferOpen] = useState(false);
  const [transferAmount, setTransferAmount] = useState('');
  const [transferReason, setTransferReason] = useState('');
  const [transferCurrency, setTransferCurrency] = useState('USD');
  const [transferSaving, setTransferSaving] = useState(false);

  const [obligationOpen, setObligationOpen] = useState(false);
  const [obligationForm, setObligationForm] = useState({ ...EMPTY_OBLIGATION });
  const [obligationSaving, setObligationSaving] = useState(false);

  const [selectedObligation, setSelectedObligation] = useState<StoreFinancialObligation | null>(null);
  const [decision, setDecision] = useState<'approved' | 'paid' | 'cancelled' | null>(null);
  const [decisionReason, setDecisionReason] = useState('');
  const [decisionSaving, setDecisionSaving] = useState(false);

  async function reload() {
    setLoading(true);
    setError('');
    try {
      setSummary(await api.adminFinanceSummary());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível carregar as finanças.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void reload();
  }, []);

  async function onTransfer(event: FormEvent) {
    event.preventDefault();
    setError('');
    const amount = Number(transferAmount.replace(',', '.'));
    if (!Number.isFinite(amount) || amount <= 0) {
      setError('Indique um valor positivo para transferir.');
      return;
    }
    if (transferReason.trim().length < 3) {
      setError('Indique o motivo da transferência.');
      return;
    }
    setTransferSaving(true);
    try {
      await api.transferToReserve(amount, transferReason.trim(), transferCurrency);
      push('Transferência registada.', 'success');
      setTransferOpen(false);
      setTransferAmount('');
      setTransferReason('');
      setTransferCurrency('USD');
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível transferir.');
    } finally {
      setTransferSaving(false);
    }
  }

  async function onCreateObligation(event: FormEvent) {
    event.preventDefault();
    setError('');
    const amount = Number(obligationForm.amount.replace(',', '.'));
    if (!obligationForm.store_id) {
      setError('Selecione a loja.');
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      setError('Indique um valor positivo.');
      return;
    }
    if (obligationForm.description.trim().length < 3) {
      setError('Descreva a obrigação.');
      return;
    }
    setObligationSaving(true);
    try {
      await api.createStoreObligation({
        store_id: obligationForm.store_id,
        kind: obligationForm.kind,
        amount,
        currency: obligationForm.currency,
        due_date: obligationForm.due_date,
        description: obligationForm.description.trim(),
      });
      push('Obrigação registada.', 'success');
      setObligationOpen(false);
      setObligationForm({ ...EMPTY_OBLIGATION });
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível registar a obrigação.');
    } finally {
      setObligationSaving(false);
    }
  }

  function openDecision(obligation: StoreFinancialObligation, next: 'approved' | 'paid' | 'cancelled') {
    setSelectedObligation(obligation);
    setDecision(next);
    setDecisionReason('');
  }

  async function confirmDecision() {
    if (!selectedObligation || !decision) return;
    if (decisionReason.trim().length < 3) {
      setError('Indique o motivo da alteração.');
      return;
    }
    setDecisionSaving(true);
    setError('');
    try {
      await api.setStoreObligationStatus(selectedObligation.id, decision, decisionReason.trim());
      push('Obrigação atualizada.', 'success');
      setSelectedObligation(null);
      setDecision(null);
      setDecisionReason('');
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível atualizar a obrigação.');
    } finally {
      setDecisionSaving(false);
    }
  }

  if (loading && !summary) {
    return (
      <Shell>
        <Spinner />
      </Shell>
    );
  }

  return (
    <Shell>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">Finanças</h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">
            Cofres separados, lançamentos imutáveis e obrigações das lojas. Os saldos são derivados de
            transações; não são editados manualmente.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={() => void reload()} loading={loading}>
            <RefreshCw className="h-4 w-4" /> Atualizar
          </Button>
          <Button variant="secondary" size="sm" onClick={() => setTransferOpen(true)}>
            <ArrowRightLeft className="h-4 w-4" /> Transferir para reserva
          </Button>
          <Link to="/admin/levantamentos">
            <Button variant="secondary" size="sm">
              <Wallet className="h-4 w-4" /> Levantamentos
            </Button>
          </Link>
          <Button size="sm" onClick={() => setObligationOpen(true)}>
            <Plus className="h-4 w-4" /> Nova obrigação
          </Button>
        </div>
      </div>

      {error && (
        <div className="mt-4">
          <Alert tone="danger">{error}</Alert>
        </div>
      )}

      {summary && (
        <>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from(
              summary.vaults.reduce((groups, vault) => {
                const current = groups.get(vault.code) ?? { name: vault.name, rows: [] as typeof summary.vaults };
                current.rows.push(vault);
                groups.set(vault.code, current);
                return groups;
              }, new Map<string, { name: string; rows: typeof summary.vaults }>()),
            ).map(([code, group]) => (
              <Stat
                key={code}
                label={group.name}
                value={group.rows.map((row) => formatMoney(row.balance, row.currency)).join(' · ')}
                hint={`Cofre ${code} · todas as moedas`}
              />
            ))}
            <Stat
              label="Assinaturas confirmadas"
              value={summary.subscriptions.confirmed_count}
              hint={formatMoney(summary.subscriptions.confirmed_usd, 'USD')}
            />
          </div>

          <div className="mt-4 flex flex-wrap gap-2 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1">
              <Landmark className="h-3.5 w-3.5" /> Cofre 1: lucro da plataforma
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1">
              <Wallet className="h-3.5 w-3.5" /> Cofre 2: reserva para pagamentos
            </span>
          </div>

          <Card className="mt-6 overflow-hidden">
            <div className="px-5 pt-5">
              <SectionTitle
                title="Lojas e obrigações"
                description="Vendas confirmadas, assinaturas e valores pendentes/pagos por loja."
              />
            </div>
            {summary.stores.length === 0 ? (
              <div className="p-5">
                <EmptyState
                  title="Sem lojas"
                  description="As finanças por loja aparecem quando existirem lojas criadas."
                />
              </div>
            ) : (
              <div className="table-wrap">
                <table className="w-full min-w-[860px]">
                  <thead className="bg-slate-50">
                    <tr>
                      <th className="th">Loja</th>
                      <th className="th">Estado</th>
                      <th className="th">Vendas confirmadas</th>
                      <th className="th">Obrigações pendentes</th>
                      <th className="th">Obrigações pagas</th>
                      <th className="th">Assinaturas</th>
                    </tr>
                  </thead>
                  <tbody>
                    {summary.stores.map((store) => (
                      <tr key={store.store_id}>
                        <td className="td font-medium">{store.store_name}</td>
                        <td className="td">
                          <Badge label={STORE_STATUS[store.status].label} tone={STORE_STATUS[store.status].tone} />
                        </td>
                        <td className="td">{totalsLabel(store.sales)}</td>
                        <td className="td">
                          {totalsLabel(store.obligations.map((row) => ({ ...row, confirmed_total: row.pending_total })))}
                        </td>
                        <td className="td">
                          {totalsLabel(store.obligations.map((row) => ({ ...row, confirmed_total: row.paid_total })))}
                        </td>
                        <td className="td">{formatMoney(store.subscription_confirmed_usd, 'USD')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card className="mt-6 overflow-hidden">
            <div className="px-5 pt-5">
              <SectionTitle title="Obrigações" description="Registos financeiros por loja, com estado e histórico." />
            </div>
            {summary.obligations.length === 0 ? (
              <div className="p-5">
                <EmptyState
                  title="Sem obrigações registadas"
                  description="Crie uma obrigação quando houver um valor a pagar ou a regularizar. Não são apresentados valores fictícios."
                  action={<Button onClick={() => setObligationOpen(true)}>Nova obrigação</Button>}
                />
              </div>
            ) : (
              <div className="table-wrap">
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
                    {summary.obligations.map((obligation) => (
                      <tr key={obligation.id}>
                        <td className="td font-medium">{obligation.store_name}</td>
                        <td className="td">{OBLIGATION_KIND[obligation.kind]}</td>
                        <td className="td max-w-[280px] truncate">{obligation.description}</td>
                        <td className="td">{formatDate(obligation.due_date)}</td>
                        <td className="td">
                          <Badge
                            label={OBLIGATION_STATUS[obligation.status].label}
                            tone={OBLIGATION_STATUS[obligation.status].tone}
                          />
                        </td>
                        <td className="td">{formatMoney(obligation.amount, obligation.currency)}</td>
                        <td className="td">
                          <div className="flex flex-wrap gap-1">
                            {obligation.status === 'pending' && (
                              <Button size="sm" variant="secondary" onClick={() => openDecision(obligation, 'approved')}>
                                <Check className="h-3.5 w-3.5" /> Aprovar
                              </Button>
                            )}
                            {obligation.status === 'approved' && (
                              <Button size="sm" onClick={() => openDecision(obligation, 'paid')}>
                                <Check className="h-3.5 w-3.5" /> Paga
                              </Button>
                            )}
                            {(obligation.status === 'pending' || obligation.status === 'approved') && (
                              <Button size="sm" variant="danger" onClick={() => openDecision(obligation, 'cancelled')}>
                                <X className="h-3.5 w-3.5" /> Cancelar
                              </Button>
                            )}
                          </div>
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
              <SectionTitle title="Movimentos" description="Últimos 50 lançamentos do razão financeiro." />
            </div>
            {summary.movements.length === 0 ? (
              <div className="p-5">
                <EmptyState
                  title="Sem movimentos"
                  description="Os movimentos aparecem quando uma assinatura é confirmada ou é registada uma transferência entre cofres."
                />
              </div>
            ) : (
              <div className="table-wrap">
                <table className="w-full min-w-[900px]">
                  <thead className="bg-slate-50">
                    <tr>
                      <th className="th">Data</th>
                      <th className="th">Tipo</th>
                      <th className="th">Descrição</th>
                      <th className="th">Débito</th>
                      <th className="th">Crédito</th>
                      <th className="th">Valor</th>
                    </tr>
                  </thead>
                  <tbody>
                    {summary.movements.map((movement) => (
                      <tr key={movement.id}>
                        <td className="td whitespace-nowrap">{formatDateTime(movement.created_at)}</td>
                        <td className="td">{MOVEMENT_KIND[movement.kind] ?? movement.kind}</td>
                        <td className="td max-w-[320px] truncate">{movement.description || '—'}</td>
                        <td className="td">{movement.debit_account ?? '—'}</td>
                        <td className="td">{movement.credit_account ?? '—'}</td>
                        <td className="td font-medium">{formatMoney(movement.amount, movement.currency)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}

      <Modal
        open={transferOpen}
        onClose={() => setTransferOpen(false)}
        title="Transferir para a reserva"
        footer={
          <>
            <Button variant="ghost" onClick={() => setTransferOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" form="transfer-form" loading={transferSaving}>
              Transferir
            </Button>
          </>
        }
      >
        <form id="transfer-form" className="space-y-4" onSubmit={onTransfer}>
          <p className="text-sm text-slate-600">
            Move lucro já registado para o cofre de reserva. A operação cria um lançamento equilibrado e fica
            auditada.
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Valor" htmlFor="transfer-amount">
              <TextInput
                id="transfer-amount"
                type="number"
                min="0.01"
                step="0.01"
                value={transferAmount}
                onChange={(event) => setTransferAmount(event.target.value)}
                placeholder="0.00"
              />
            </Field>
            <Field label="Moeda" htmlFor="transfer-currency">
              <Select
                id="transfer-currency"
                value={transferCurrency}
                onChange={(event) => setTransferCurrency(event.target.value)}
              >
                <option value="USD">USD</option>
                <option value="AOA">AOA</option>
                <option value="EUR">EUR</option>
                <option value="BRL">BRL</option>
                <option value="MZN">MZN</option>
                <option value="CVE">CVE</option>
              </Select>
            </Field>
          </div>
          <Field label="Motivo" htmlFor="transfer-reason">
            <TextArea
              id="transfer-reason"
              value={transferReason}
              onChange={(event) => setTransferReason(event.target.value)}
              placeholder="Ex.: reserva operacional para pagamentos a utilizadores."
            />
          </Field>
        </form>
      </Modal>

      <Modal
        open={obligationOpen}
        onClose={() => setObligationOpen(false)}
        title="Nova obrigação"
        footer={
          <>
            <Button variant="ghost" onClick={() => setObligationOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" form="obligation-form" loading={obligationSaving}>
              Registar
            </Button>
          </>
        }
      >
        <form id="obligation-form" className="space-y-4" onSubmit={onCreateObligation}>
          <p className="text-sm text-slate-600">
            Registe apenas valores reais. A obrigação começa pendente e exige aprovação antes de ser paga.
          </p>
          <Field label="Loja" htmlFor="obligation-store">
            <Select
              id="obligation-store"
              value={obligationForm.store_id}
              onChange={(event) => setObligationForm({ ...obligationForm, store_id: event.target.value })}
            >
              <option value="">Selecione a loja</option>
              {(summary?.stores ?? []).map((store) => (
                <option key={store.store_id} value={store.store_id}>
                  {store.store_name}
                </option>
              ))}
            </Select>
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Tipo" htmlFor="obligation-kind">
              <Select
                id="obligation-kind"
                value={obligationForm.kind}
                onChange={(event) =>
                  setObligationForm({ ...obligationForm, kind: event.target.value as FinancialObligationKind })
                }
              >
                <option value="user_payout">Pagamento a utilizador</option>
                <option value="platform_fee">Taxa da plataforma</option>
                <option value="adjustment">Ajuste</option>
              </Select>
            </Field>
            <Field label="Moeda" htmlFor="obligation-currency">
              <Select
                id="obligation-currency"
                value={obligationForm.currency}
                onChange={(event) => setObligationForm({ ...obligationForm, currency: event.target.value })}
              >
                <option value="AOA">AOA</option>
                <option value="USD">USD</option>
              </Select>
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Valor" htmlFor="obligation-amount">
              <TextInput
                id="obligation-amount"
                type="number"
                min="0.01"
                step="0.01"
                value={obligationForm.amount}
                onChange={(event) => setObligationForm({ ...obligationForm, amount: event.target.value })}
                placeholder="0,00"
              />
            </Field>
            <Field label="Vencimento" htmlFor="obligation-due">
              <TextInput
                id="obligation-due"
                type="date"
                value={obligationForm.due_date}
                onChange={(event) => setObligationForm({ ...obligationForm, due_date: event.target.value })}
              />
            </Field>
          </div>
          <Field label="Descrição" htmlFor="obligation-description">
            <TextArea
              id="obligation-description"
              value={obligationForm.description}
              onChange={(event) => setObligationForm({ ...obligationForm, description: event.target.value })}
              placeholder="Origem do valor e condições de pagamento."
            />
          </Field>
        </form>
      </Modal>

      <Modal
        open={Boolean(selectedObligation && decision)}
        onClose={() => {
          setSelectedObligation(null);
          setDecision(null);
        }}
        title={decision === 'approved' ? 'Aprovar obrigação' : decision === 'paid' ? 'Marcar como paga' : 'Cancelar obrigação'}
        footer={
          <>
            <Button
              variant="ghost"
              onClick={() => {
                setSelectedObligation(null);
                setDecision(null);
              }}
            >
              Voltar
            </Button>
            <Button
              variant={decision === 'cancelled' ? 'danger' : 'primary'}
              onClick={() => void confirmDecision()}
              loading={decisionSaving}
            >
              Confirmar
            </Button>
          </>
        }
      >
        {selectedObligation && (
          <div className="space-y-4">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm">
              <p className="font-semibold text-navy-900">{selectedObligation.store_name}</p>
              <p className="mt-1 text-slate-600">{selectedObligation.description}</p>
              <p className="mt-1 text-slate-600">
                {formatMoney(selectedObligation.amount, selectedObligation.currency)}
              </p>
            </div>
            <Field label="Motivo" htmlFor="decision-reason">
              <TextArea
                id="decision-reason"
                value={decisionReason}
                onChange={(event) => setDecisionReason(event.target.value)}
                placeholder="Fundamento da decisão."
              />
            </Field>
          </div>
        )}
      </Modal>
    </Shell>
  );
}
