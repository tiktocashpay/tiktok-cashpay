import { useEffect, useState, type FormEvent } from 'react';
import {
  Banknote,
  Building2,
  Check,
  Clock3,
  Landmark,
  Plus,
  RefreshCw,
  Settings2,
  ShieldAlert,
  ShoppingCart,
  X,
} from 'lucide-react';
import type {
  AdminWalletOverview,
  AdminWithdrawal,
  CurrencyRate,
  PlatformPurchase,
  WithdrawalStatus,
} from '../../types';
import { api } from '../../lib/api';
import { CURRENCIES } from '../../lib/config';
import { formatDate, formatDateTime, formatMoney } from '../../lib/format';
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

const WITHDRAWAL_STATUS: Record<
  WithdrawalStatus,
  { label: string; tone: 'neutral' | 'info' | 'success' | 'warning' | 'danger' }
> = {
  requested: { label: 'Pedido enviado', tone: 'info' },
  under_review: { label: 'Em validação', tone: 'warning' },
  approved: { label: 'Aprovado', tone: 'info' },
  paid: { label: 'Pago', tone: 'success' },
  rejected: { label: 'Rejeitado', tone: 'danger' },
  cancelled: { label: 'Cancelado', tone: 'neutral' },
};

const EMPTY_EARNING = { user_id: '', amount: '', description: '' };
const EMPTY_REVENUE = { company_name: '', amount: '', currency: 'USD', reference: '', notes: '' };
const EMPTY_PURCHASE = {
  buyer_id: '',
  kind: 'ad' as 'ad' | 'subscription',
  amount: '',
  currency: 'USD',
  reference: '',
  notes: '',
};

export function AdminWithdrawals() {
  const { push } = useToast();
  const [data, setData] = useState<AdminWalletOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [selected, setSelected] = useState<AdminWithdrawal | null>(null);
  const [decision, setDecision] = useState<'under_review' | 'approved' | 'rejected' | 'paid' | null>(null);
  const [reason, setReason] = useState('');
  const [paymentReference, setPaymentReference] = useState('');
  const [saving, setSaving] = useState(false);

  const [earningOpen, setEarningOpen] = useState(false);
  const [earning, setEarning] = useState({ ...EMPTY_EARNING });
  const [revenueOpen, setRevenueOpen] = useState(false);
  const [revenue, setRevenue] = useState({ ...EMPTY_REVENUE });
  const [purchaseOpen, setPurchaseOpen] = useState(false);
  const [purchase, setPurchase] = useState({ ...EMPTY_PURCHASE });
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [limitUsd, setLimitUsd] = useState('100');
  const [feePct, setFeePct] = useState('0');
  const [slaHours, setSlaHours] = useState('48');
  const [rateCurrency, setRateCurrency] = useState('USD');
  const [rateValue, setRateValue] = useState('1');

  async function reload() {
    setLoading(true);
    setError('');
    try {
      const next = await api.adminWalletOverview();
      setData(next);
      setLimitUsd(String(next.settings.withdrawal_limit_usd));
      setFeePct(String(next.settings.withdrawal_fee_pct));
      setSlaHours(String(next.settings.withdrawal_sla_hours));
      const currentRate = next.rates.find((row) => row.currency === rateCurrency);
      if (currentRate) setRateValue(String(currentRate.units_per_usd));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível carregar os levantamentos.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void reload();
  }, []);

  function openDecision(item: AdminWithdrawal, next: 'under_review' | 'approved' | 'rejected' | 'paid') {
    setSelected(item);
    setDecision(next);
    setReason('');
    setPaymentReference('');
  }

  async function confirmDecision() {
    if (!selected || !decision) return;
    if (reason.trim().length < 3) {
      setError('Indique o motivo da decisão.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      if (decision === 'paid') {
        if (paymentReference.trim().length < 3) {
          setError('Indique a referência do pagamento.');
          return;
        }
        await api.payWithdrawal(selected.id, paymentReference.trim(), reason.trim());
        push('Levantamento marcado como pago.', 'success');
      } else {
        await api.reviewWithdrawal(selected.id, decision, reason.trim());
        push('Levantamento atualizado.', 'success');
      }
      setSelected(null);
      setDecision(null);
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível atualizar o levantamento.');
    } finally {
      setSaving(false);
    }
  }

  async function onDeclareEarning(event: FormEvent) {
    event.preventDefault();
    const user = data?.users.find((row) => row.user_id === earning.user_id);
    if (!user) {
      setError('Selecione o utilizador.');
      return;
    }
    const amount = Number(earning.amount.replace(',', '.'));
    if (!Number.isFinite(amount) || amount <= 0) {
      setError('Indique um valor positivo.');
      return;
    }
    if (earning.description.trim().length < 3) {
      setError('Descreva a origem do valor.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await api.declareUserEarning(user.user_id, amount, user.currency, earning.description.trim());
      push('Valor declarado ao utilizador.', 'success');
      setEarningOpen(false);
      setEarning({ ...EMPTY_EARNING });
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível declarar o valor.');
    } finally {
      setSaving(false);
    }
  }

  async function onRecordRevenue(event: FormEvent) {
    event.preventDefault();
    const amount = Number(revenue.amount.replace(',', '.'));
    if (!revenue.company_name.trim() || !Number.isFinite(amount) || amount <= 0) {
      setError('Indique a empresa e um valor positivo.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await api.recordCompanyRevenue(
        revenue.company_name.trim(),
        amount,
        revenue.currency,
        revenue.reference.trim(),
        revenue.notes.trim(),
      );
      push('Receita de empresa registada como lucro.', 'success');
      setRevenueOpen(false);
      setRevenue({ ...EMPTY_REVENUE });
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível registar a receita.');
    } finally {
      setSaving(false);
    }
  }

  async function onRecordPurchase(event: FormEvent) {
    event.preventDefault();
    if (!purchase.buyer_id) {
      setError('Selecione o comprador.');
      return;
    }
    const amount = Number(purchase.amount.replace(',', '.'));
    if (!Number.isFinite(amount) || amount <= 0) {
      setError('Indique um valor positivo.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await api.recordPurchase(
        purchase.buyer_id,
        purchase.kind,
        amount,
        purchase.currency,
        purchase.reference.trim(),
        purchase.notes.trim(),
      );
      push('Compra registada no painel.', 'success');
      setPurchaseOpen(false);
      setPurchase({ ...EMPTY_PURCHASE });
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível registar a compra.');
    } finally {
      setSaving(false);
    }
  }

  async function onSaveSettings(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      await api.updateFinanceSettings(Number(limitUsd), Number(feePct), Number(slaHours));
      push('Configuração de levantamentos atualizada.', 'success');
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível guardar a configuração.');
    } finally {
      setSaving(false);
    }
  }

  async function onSaveRate(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      await api.setCurrencyRate(rateCurrency, Number(rateValue));
      push('Taxa de câmbio atualizada.', 'success');
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível guardar a taxa.');
    } finally {
      setSaving(false);
    }
  }

  if (loading && !data) {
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
          <h1 className="text-2xl font-bold text-navy-900">Levantamentos e compras</h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">
            Valores devidos aos utilizadores, receita de empresas e compras de anúncios/assinaturas. O dinheiro que
            entra é registado como lucro; os pagamentos a utilizadores saem da reserva.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={() => void reload()} loading={loading}>
            <RefreshCw className="h-4 w-4" /> Atualizar
          </Button>
          <Button variant="secondary" size="sm" onClick={() => setSettingsOpen(true)}>
            <Settings2 className="h-4 w-4" /> Regras e câmbios
          </Button>
          <Button size="sm" onClick={() => setEarningOpen(true)}>
            <Plus className="h-4 w-4" /> Declarar valor
          </Button>
        </div>
      </div>

      {error && (
        <div className="mt-4">
          <Alert tone="danger">{error}</Alert>
        </div>
      )}

      {data && (
        <>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <Stat label="Devido a utilizadores" value={formatMoney(data.totals.liability_usd, 'USD')} hint="Saldo aprovado" />
            <Stat
              label="Levantamentos pendentes"
              value={formatMoney(data.totals.pending_withdrawals_usd, 'USD')}
              hint="Em processamento"
            />
            <Stat
              label="Levantamentos pagos"
              value={formatMoney(data.totals.paid_withdrawals_usd, 'USD')}
              hint="Histórico"
            />
            <Stat label="Receita de empresas" value={formatMoney(data.totals.company_revenue_usd, 'USD')} hint="Lucro registado" />
            <Stat label="Compras confirmadas" value={formatMoney(data.totals.purchases_usd, 'USD')} hint="Anúncios e assinaturas" />
          </div>

          <div className="mt-4 grid gap-2 text-xs text-slate-500 sm:grid-cols-2 lg:grid-cols-4">
            <span className="rounded-full border border-slate-200 bg-white px-3 py-1">
              Limite: {formatMoney(data.settings.withdrawal_limit_usd, 'USD')} por pedido
            </span>
            <span className="rounded-full border border-slate-200 bg-white px-3 py-1">
              Taxa: {data.settings.withdrawal_fee_pct}% · sem taxa aplicada
            </span>
            <span className="rounded-full border border-slate-200 bg-white px-3 py-1">
              Prazo: {data.settings.withdrawal_sla_hours}h
            </span>
            <span className="rounded-full border border-slate-200 bg-white px-3 py-1">
              Moeda do utilizador definida no registo
            </span>
          </div>

          <Card className="mt-6 overflow-hidden">
            <div className="px-5 pt-5">
              <SectionTitle
                title="Pedidos de levantamento"
                description="Validação com atividade observável. Pedidos sem visualizações concluídas ficam sinalizados."
              />
            </div>
            {data.withdrawals.length === 0 ? (
              <div className="p-5">
                <EmptyState
                  icon={<Banknote className="h-6 w-6" />}
                  title="Sem pedidos de levantamento"
                  description="Quando um utilizador normal pedir um levantamento, o pedido aparece aqui para validação."
                />
              </div>
            ) : (
              <div className="table-wrap">
                <table className="w-full min-w-[1120px]">
                  <thead className="bg-slate-50">
                    <tr>
                      <th className="th">Utilizador</th>
                      <th className="th">Valor</th>
                      <th className="th">Atividade</th>
                      <th className="th">Pedido</th>
                      <th className="th">Prazo</th>
                      <th className="th">Estado</th>
                      <th className="th">Ações</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.withdrawals.map((item) => (
                      <tr key={item.id}>
                        <td className="td">
                          <p className="font-medium text-navy-900">{item.user_name}</p>
                          <p className="text-xs text-slate-500">{item.user_email}</p>
                          <p className="text-xs text-slate-500">
                            {item.payout_method} · {item.payout_details}
                          </p>
                        </td>
                        <td className="td">
                          <p className="font-medium">{formatMoney(item.amount, item.currency)}</p>
                          <p className="text-xs text-slate-500">{formatMoney(item.amount_usd, 'USD')}</p>
                        </td>
                        <td className="td">
                          <p className="text-xs text-slate-600">{item.starts} início(s) · {item.completes} conclusão(ões)</p>
                          {item.suspicion && (
                            <p className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-amber-700">
                              <ShieldAlert className="h-3.5 w-3.5" /> Suspeita
                            </p>
                          )}
                        </td>
                        <td className="td whitespace-nowrap">{formatDateTime(item.requested_at)}</td>
                        <td className="td whitespace-nowrap">
                          {formatDate(item.due_at)}
                          {item.overdue && <p className="text-xs font-medium text-rose-700">Prazo ultrapassado</p>}
                        </td>
                        <td className="td">
                          <Badge
                            label={WITHDRAWAL_STATUS[item.status].label}
                            tone={WITHDRAWAL_STATUS[item.status].tone}
                          />
                          {item.payment_reference && (
                            <p className="mt-1 text-xs text-slate-500">Ref. {item.payment_reference}</p>
                          )}
                        </td>
                        <td className="td">
                          <div className="flex flex-wrap gap-1">
                            {item.status === 'requested' && (
                              <Button size="sm" variant="secondary" onClick={() => openDecision(item, 'under_review')}>
                                <Clock3 className="h-3.5 w-3.5" /> Analisar
                              </Button>
                            )}
                            {['requested', 'under_review'].includes(item.status) && (
                              <Button size="sm" onClick={() => openDecision(item, 'approved')}>
                                <Check className="h-3.5 w-3.5" /> Aprovar
                              </Button>
                            )}
                            {['requested', 'under_review', 'approved'].includes(item.status) && (
                              <Button size="sm" variant="danger" onClick={() => openDecision(item, 'rejected')}>
                                <X className="h-3.5 w-3.5" /> Rejeitar
                              </Button>
                            )}
                            {item.status === 'approved' && (
                              <Button size="sm" onClick={() => openDecision(item, 'paid')}>
                                <Landmark className="h-3.5 w-3.5" /> Pagar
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

          <div className="mt-6 grid gap-4 lg:grid-cols-2">
            <Card className="overflow-hidden">
              <div className="flex items-center justify-between gap-2 px-5 pt-5">
                <SectionTitle title="Receita de empresas" description="Dinheiro recebido de empresas entra como lucro." />
                <Button size="sm" variant="secondary" onClick={() => setRevenueOpen(true)}>
                  <Building2 className="h-4 w-4" /> Registar
                </Button>
              </div>
              {data.revenues.length === 0 ? (
                <div className="p-5">
                  <EmptyState title="Sem receita registada" description="Registe o valor recebido da empresa para financiar a reserva." />
                </div>
              ) : (
                <div className="table-wrap">
                  <table className="w-full min-w-[520px]">
                    <thead className="bg-slate-50">
                      <tr>
                        <th className="th">Empresa</th>
                        <th className="th">Data</th>
                        <th className="th">Valor</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.revenues.map((row) => (
                        <tr key={row.id}>
                          <td className="td font-medium">{row.company_name}</td>
                          <td className="td whitespace-nowrap">{formatDate(row.received_on)}</td>
                          <td className="td">
                            {formatMoney(row.amount, row.currency)}
                            <p className="text-xs text-slate-500">{formatMoney(row.amount_usd, 'USD')}</p>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>

            <Card className="overflow-hidden">
              <div className="flex items-center justify-between gap-2 px-5 pt-5">
                <SectionTitle title="Compras de anúncios e assinaturas" description="Registo de compras confirmadas no painel." />
                <Button size="sm" variant="secondary" onClick={() => setPurchaseOpen(true)}>
                  <ShoppingCart className="h-4 w-4" /> Registar
                </Button>
              </div>
              {data.purchases.length === 0 ? (
                <div className="p-5">
                  <EmptyState title="Sem compras registadas" description="As compras de anúncios e assinaturas aparecem aqui." />
                </div>
              ) : (
                <div className="table-wrap">
                  <table className="w-full min-w-[520px]">
                    <thead className="bg-slate-50">
                      <tr>
                        <th className="th">Comprador</th>
                        <th className="th">Tipo</th>
                        <th className="th">Valor</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.purchases.map((row: PlatformPurchase) => (
                        <tr key={row.id}>
                          <td className="td">
                            <p className="font-medium">{row.buyer_name}</p>
                            <p className="text-xs text-slate-500">{row.buyer_email}</p>
                          </td>
                          <td className="td">{row.kind === 'ad' ? 'Anúncio' : 'Assinatura'}</td>
                          <td className="td">
                            {formatMoney(row.amount, row.currency)}
                            <p className="text-xs text-slate-500">{formatMoney(row.amount_usd, 'USD')}</p>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          </div>

          <Card className="mt-6 overflow-hidden">
            <div className="px-5 pt-5">
              <SectionTitle title="Saldos por utilizador" description="Saldos derivados dos valores declarados e dos levantamentos." />
            </div>
            {data.users.length === 0 ? (
              <div className="p-5">
                <EmptyState title="Sem utilizadores" description="Ainda não existem contas registadas." />
              </div>
            ) : (
              <div className="table-wrap">
                <table className="w-full min-w-[900px]">
                  <thead className="bg-slate-50">
                    <tr>
                      <th className="th">Utilizador</th>
                      <th className="th">Moeda</th>
                      <th className="th">Disponível</th>
                      <th className="th">Em validação</th>
                      <th className="th">Pago</th>
                      <th className="th">Atividade</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.users.map((row) => (
                      <tr key={row.user_id}>
                        <td className="td">
                          <p className="font-medium">{row.full_name}</p>
                          <p className="text-xs text-slate-500">{row.email}</p>
                          {row.is_store && <p className="text-xs text-amber-700">Proprietário de loja</p>}
                        </td>
                        <td className="td">{row.currency}</td>
                        <td className="td">{formatMoney(row.balance.available, row.currency)}</td>
                        <td className="td">{formatMoney(row.balance.pending, row.currency)}</td>
                        <td className="td">{formatMoney(row.balance.paid, row.currency)}</td>
                        <td className="td text-xs text-slate-600">
                          {row.starts} início(s) · {row.completes} conclusão(ões)
                        </td>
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
        open={Boolean(selected && decision)}
        onClose={() => {
          setSelected(null);
          setDecision(null);
        }}
        title={
          decision === 'under_review'
            ? 'Colocar em análise'
            : decision === 'approved'
              ? 'Aprovar levantamento'
              : decision === 'rejected'
                ? 'Rejeitar levantamento'
                : 'Marcar como pago'
        }
        footer={
          <>
            <Button
              variant="ghost"
              onClick={() => {
                setSelected(null);
                setDecision(null);
              }}
            >
              Voltar
            </Button>
            <Button
              variant={decision === 'rejected' ? 'danger' : 'primary'}
              onClick={() => void confirmDecision()}
              loading={saving}
            >
              Confirmar
            </Button>
          </>
        }
      >
        {selected && (
          <div className="space-y-4">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm">
              <p className="font-semibold text-navy-900">{selected.user_name}</p>
              <p className="mt-1 text-slate-600">
                {formatMoney(selected.amount, selected.currency)} · {formatMoney(selected.amount_usd, 'USD')}
              </p>
              <p className="mt-1 text-slate-600">{selected.payout_details}</p>
              <p className="mt-1 text-xs text-slate-500">
                Atividade: {selected.starts} início(s), {selected.completes} conclusão(ões).
              </p>
            </div>
            {decision === 'paid' && (
              <Field label="Referência do pagamento" htmlFor="payment-reference">
                <TextInput
                  id="payment-reference"
                  value={paymentReference}
                  onChange={(event) => setPaymentReference(event.target.value)}
                  placeholder="Referência bancária ou do meio de pagamento"
                />
              </Field>
            )}
            <Field label="Motivo / observação" htmlFor="withdraw-reason">
              <TextArea
                id="withdraw-reason"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                placeholder="Fundamento da decisão."
              />
            </Field>
          </div>
        )}
      </Modal>

      <Modal
        open={earningOpen}
        onClose={() => setEarningOpen(false)}
        title="Declarar valor a utilizador"
        footer={
          <>
            <Button variant="ghost" onClick={() => setEarningOpen(false)}>Cancelar</Button>
            <Button type="submit" form="earning-form" loading={saving}>Declarar</Button>
          </>
        }
      >
        <form id="earning-form" className="space-y-4" onSubmit={onDeclareEarning}>
          <p className="text-sm text-slate-600">
            O valor fica disponível para levantamento e é registado como obrigação da plataforma. Use apenas valores
            reais, com origem em receita de empresas.
          </p>
          <Field label="Utilizador" htmlFor="earning-user">
            <Select
              id="earning-user"
              value={earning.user_id}
              onChange={(event) => setEarning({ ...earning, user_id: event.target.value })}
            >
              <option value="">Selecione o utilizador</option>
              {(data?.users ?? []).map((user) => (
                <option key={user.user_id} value={user.user_id}>
                  {user.full_name} · {user.email} · {user.currency}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Valor" htmlFor="earning-amount">
            <TextInput
              id="earning-amount"
              type="number"
              min="0.01"
              step="0.01"
              value={earning.amount}
              onChange={(event) => setEarning({ ...earning, amount: event.target.value })}
              placeholder="0,00"
            />
          </Field>
          <Field label="Descrição" htmlFor="earning-description">
            <TextArea
              id="earning-description"
              value={earning.description}
              onChange={(event) => setEarning({ ...earning, description: event.target.value })}
              placeholder="Ex.: atividade validada de visualizações e revenda de anúncios."
            />
          </Field>
        </form>
      </Modal>

      <Modal
        open={revenueOpen}
        onClose={() => setRevenueOpen(false)}
        title="Registar receita de empresa"
        footer={
          <>
            <Button variant="ghost" onClick={() => setRevenueOpen(false)}>Cancelar</Button>
            <Button type="submit" form="revenue-form" loading={saving}>Registar</Button>
          </>
        }
      >
        <form id="revenue-form" className="space-y-4" onSubmit={onRecordRevenue}>
          <p className="text-sm text-slate-600">
            Todo o dinheiro recebido de empresas entra no cofre de lucro. Depois pode transferir para a reserva para
            pagar utilizadores.
          </p>
          <Field label="Empresa" htmlFor="revenue-company">
            <TextInput
              id="revenue-company"
              value={revenue.company_name}
              onChange={(event) => setRevenue({ ...revenue, company_name: event.target.value })}
              placeholder="Nome da empresa"
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Valor" htmlFor="revenue-amount">
              <TextInput
                id="revenue-amount"
                type="number"
                min="0.01"
                step="0.01"
                value={revenue.amount}
                onChange={(event) => setRevenue({ ...revenue, amount: event.target.value })}
              />
            </Field>
            <Field label="Moeda" htmlFor="revenue-currency">
              <Select
                id="revenue-currency"
                value={revenue.currency}
                onChange={(event) => setRevenue({ ...revenue, currency: event.target.value })}
              >
                {CURRENCIES.map((currency) => <option key={currency}>{currency}</option>)}
              </Select>
            </Field>
          </div>
          <Field label="Referência" htmlFor="revenue-reference">
            <TextInput
              id="revenue-reference"
              value={revenue.reference}
              onChange={(event) => setRevenue({ ...revenue, reference: event.target.value })}
              placeholder="Referência da transferência"
            />
          </Field>
          <Field label="Notas" htmlFor="revenue-notes">
            <TextArea
              id="revenue-notes"
              value={revenue.notes}
              onChange={(event) => setRevenue({ ...revenue, notes: event.target.value })}
            />
          </Field>
        </form>
      </Modal>

      <Modal
        open={purchaseOpen}
        onClose={() => setPurchaseOpen(false)}
        title="Registar compra"
        footer={
          <>
            <Button variant="ghost" onClick={() => setPurchaseOpen(false)}>Cancelar</Button>
            <Button type="submit" form="purchase-form" loading={saving}>Registar</Button>
          </>
        }
      >
        <form id="purchase-form" className="space-y-4" onSubmit={onRecordPurchase}>
          <Field label="Comprador" htmlFor="purchase-buyer">
            <Select
              id="purchase-buyer"
              value={purchase.buyer_id}
              onChange={(event) => setPurchase({ ...purchase, buyer_id: event.target.value })}
            >
              <option value="">Selecione o utilizador</option>
              {(data?.users ?? []).map((user) => (
                <option key={user.user_id} value={user.user_id}>
                  {user.full_name} · {user.email} · {user.currency}
                </option>
              ))}
            </Select>
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Tipo" htmlFor="purchase-kind">
              <Select
                id="purchase-kind"
                value={purchase.kind}
                onChange={(event) => setPurchase({ ...purchase, kind: event.target.value as 'ad' | 'subscription' })}
              >
                <option value="ad">Anúncio</option>
                <option value="subscription">Assinatura</option>
              </Select>
            </Field>
            <Field label="Moeda" htmlFor="purchase-currency">
              <Select
                id="purchase-currency"
                value={purchase.currency}
                onChange={(event) => setPurchase({ ...purchase, currency: event.target.value })}
              >
                {CURRENCIES.map((currency) => <option key={currency}>{currency}</option>)}
              </Select>
            </Field>
          </div>
          <Field label="Valor" htmlFor="purchase-amount">
            <TextInput
              id="purchase-amount"
              type="number"
              min="0.01"
              step="0.01"
              value={purchase.amount}
              onChange={(event) => setPurchase({ ...purchase, amount: event.target.value })}
            />
          </Field>
          <Field label="Referência" htmlFor="purchase-reference">
            <TextInput
              id="purchase-reference"
              value={purchase.reference}
              onChange={(event) => setPurchase({ ...purchase, reference: event.target.value })}
            />
          </Field>
          <Field label="Notas" htmlFor="purchase-notes">
            <TextArea
              id="purchase-notes"
              value={purchase.notes}
              onChange={(event) => setPurchase({ ...purchase, notes: event.target.value })}
            />
          </Field>
        </form>
      </Modal>

      <Modal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        title="Regras e câmbios"
        footer={
          <>
            <Button variant="ghost" onClick={() => setSettingsOpen(false)}>Fechar</Button>
          </>
        }
      >
        <div className="space-y-5">
          <form className="space-y-4" onSubmit={onSaveSettings}>
            <p className="text-sm text-slate-600">Regras aplicadas a todos os pedidos de levantamento.</p>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Limite (USD)" htmlFor="limit-usd">
                <TextInput id="limit-usd" type="number" min="0.01" step="0.01" value={limitUsd} onChange={(event) => setLimitUsd(event.target.value)} />
              </Field>
              <Field label="Taxa (%)" htmlFor="fee-pct">
                <TextInput id="fee-pct" type="number" min="0" max="100" step="0.01" value={feePct} onChange={(event) => setFeePct(event.target.value)} />
              </Field>
              <Field label="Prazo (horas)" htmlFor="sla-hours">
                <TextInput id="sla-hours" type="number" min="1" max="720" value={slaHours} onChange={(event) => setSlaHours(event.target.value)} />
              </Field>
            </div>
            <Button type="submit" size="sm" loading={saving}>Guardar regras</Button>
          </form>

          <form className="space-y-4 border-t border-slate-200 pt-5" onSubmit={onSaveRate}>
            <p className="text-sm text-slate-600">Taxas de referência configuráveis (1 USD = unidades da moeda).</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Moeda" htmlFor="rate-currency">
                <Select
                  id="rate-currency"
                  value={rateCurrency}
                  onChange={(event) => {
                    setRateCurrency(event.target.value);
                    const row = data?.rates.find((item) => item.currency === event.target.value);
                    setRateValue(row ? String(row.units_per_usd) : '');
                  }}
                >
                  {CURRENCIES.map((currency) => <option key={currency}>{currency}</option>)}
                </Select>
              </Field>
              <Field label="Unidades por USD" htmlFor="rate-value">
                <TextInput id="rate-value" type="number" min="0.000001" step="0.000001" value={rateValue} onChange={(event) => setRateValue(event.target.value)} />
              </Field>
            </div>
            <Button type="submit" size="sm" variant="secondary" loading={saving}>Guardar taxa</Button>
          </form>

          <div className="border-t border-slate-200 pt-5">
            <p className="text-sm font-semibold text-navy-900">Taxas atuais</p>
            <div className="mt-2 grid gap-1 text-sm text-slate-600 sm:grid-cols-2">
              {(data?.rates ?? []).map((row: CurrencyRate) => (
                <p key={row.currency}>
                  {row.currency}: {row.units_per_usd} por USD
                </p>
              ))}
            </div>
          </div>
        </div>
      </Modal>
    </Shell>
  );
}
