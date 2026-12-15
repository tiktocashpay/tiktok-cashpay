import { useEffect, useState, type FormEvent } from 'react';
import { Banknote, Clock3, Info, Landmark, RefreshCw, Wallet as WalletIcon } from 'lucide-react';
import type { UserWallet, WithdrawalStatus } from '../../types';
import { api } from '../../lib/api';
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

export function Wallet() {
  const { push } = useToast();
  const [wallet, setWallet] = useState<UserWallet | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('Transferência bancária');
  const [details, setDetails] = useState('');
  const [saving, setSaving] = useState(false);

  async function reload() {
    setLoading(true);
    setError('');
    try {
      setWallet(await api.myWallet());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível carregar a carteira.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void reload();
  }, []);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError('');
    const value = Number(amount.replace(',', '.'));
    if (!Number.isFinite(value) || value <= 0) {
      setError('Indique um valor positivo.');
      return;
    }
    setSaving(true);
    try {
      await api.requestWithdrawal(value, method, details.trim());
      push('Pedido de levantamento enviado. O prazo máximo é de 48 horas.', 'success');
      setAmount('');
      setDetails('');
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível pedir o levantamento.');
    } finally {
      setSaving(false);
    }
  }

  if (loading && !wallet) {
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
          <h1 className="text-2xl font-bold text-navy-900">Carteira</h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">
            Valores declarados pela PUBLYX pelas visualizações e atividade elegível. O saldo disponível já desconta
            pedidos em processamento.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {wallet && <Badge label={`Conta em ${wallet.currency}`} tone="info" />}
          <Button variant="secondary" size="sm" onClick={() => void reload()} loading={loading}>
            <RefreshCw className="h-4 w-4" /> Atualizar
          </Button>
        </div>
      </div>

      {error && (
        <div className="mt-4">
          <Alert tone="danger">{error}</Alert>
        </div>
      )}

      {wallet && (
        <>
          {!wallet.can_request && (
            <div className="mt-4">
              <Alert tone="warning">
                A carteira de levantamentos é para utilizadores normais. Lojas usam <strong>Finanças da loja</strong>;
                a equipa da plataforma usa o painel administrativo.
              </Alert>
            </div>
          )}

          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Stat
              label="Disponível"
              value={formatMoney(wallet.balance.available, wallet.currency)}
              hint="Pode ser levantado"
            />
            <Stat
              label="Em validação"
              value={formatMoney(wallet.balance.pending, wallet.currency)}
              hint="Aguarda confirmação"
            />
            <Stat
              label="Reservado"
              value={formatMoney(wallet.balance.reserved, wallet.currency)}
              hint="Pedidos em processamento"
            />
            <Stat
              label="Pago"
              value={formatMoney(wallet.balance.paid, wallet.currency)}
              hint="Histórico de levantamentos"
            />
          </div>

          <div className="mt-6 grid gap-4 lg:grid-cols-[1.4fr_1fr]">
            <Card className="p-5">
              <SectionTitle
                title="Pedir levantamento"
                description={`Limite de ${formatMoney(wallet.limit_usd, 'USD')} por pedido, sem taxa. A decisão é comunicada no prazo máximo de ${wallet.sla_hours} horas.`}
              />
              {wallet.can_request ? (
                <form className="mt-4 space-y-4" onSubmit={onSubmit}>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label={`Valor (${wallet.currency})`} htmlFor="withdraw-amount">
                      <TextInput
                        id="withdraw-amount"
                        type="number"
                        min="0.01"
                        step="0.01"
                        value={amount}
                        onChange={(event) => setAmount(event.target.value)}
                        placeholder="0,00"
                      />
                    </Field>
                    <Field label="Método" htmlFor="withdraw-method">
                      <Select id="withdraw-method" value={method} onChange={(event) => setMethod(event.target.value)}>
                        <option>Transferência bancária</option>
                        <option>Multicaixa Express</option>
                        <option>Outro</option>
                      </Select>
                    </Field>
                  </div>
                  <Field label="Dados de pagamento" htmlFor="withdraw-details">
                    <TextArea
                      id="withdraw-details"
                      value={details}
                      onChange={(event) => setDetails(event.target.value)}
                      placeholder="IBAN, número de conta ou número de telefone para pagamento."
                    />
                  </Field>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs text-slate-500">
                      Disponível: {formatMoney(wallet.balance.available, wallet.currency)} · Limite:{' '}
                      {formatMoney(wallet.limit_usd, 'USD')} · Taxa: {wallet.fee_pct}% · Prazo: {wallet.sla_hours}h
                    </p>
                    <Button type="submit" loading={saving} disabled={wallet.balance.available <= 0}>
                      <Banknote className="h-4 w-4" /> Pedir levantamento
                    </Button>
                  </div>
                </form>
              ) : (
                <div className="mt-4">
                  <EmptyState
                    icon={<WalletIcon className="h-6 w-6" />}
                    title="Carteira não disponível para este perfil"
                    description="Os levantamentos são processados apenas para utilizadores normais. Lojas e equipa da plataforma têm áreas próprias."
                  />
                </div>
              )}
            </Card>

            <Card className="p-5">
              <p className="flex items-center gap-2 text-sm font-semibold text-navy-900">
                <Info className="h-4 w-4" /> Regras aplicadas
              </p>
              <ul className="mt-3 space-y-2 text-sm text-slate-600">
                <li className="flex items-start gap-2">
                  <Landmark className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  Moeda da conta definida no registo: <strong>{wallet.currency}</strong>.
                </li>
                <li className="flex items-start gap-2">
                  <Banknote className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  Limite de {formatMoney(wallet.limit_usd, 'USD')} por levantamento, sem taxa.
                </li>
                <li className="flex items-start gap-2">
                  <Clock3 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  Decisão em até {wallet.sla_hours} horas após o pedido.
                </li>
              </ul>
              <p className="mt-4 text-xs leading-relaxed text-slate-500">
                Os valores são declarados no painel administrativo. A PUBLYX não apresenta saldos fictícios nem paga
                visualizações que não consiga validar.
              </p>
            </Card>
          </div>

          <Card className="mt-6 overflow-hidden">
            <div className="px-5 pt-5">
              <SectionTitle title="Valores declarados" description="Créditos registados pela equipa financeira." />
            </div>
            {wallet.earnings.length === 0 ? (
              <div className="p-5">
                <EmptyState
                  title="Ainda não há valores declarados"
                  description="Quando a equipa validar a sua atividade, o valor aparece aqui e fica disponível para levantamento."
                />
              </div>
            ) : (
              <div className="table-wrap">
                <table className="w-full min-w-[640px]">
                  <thead className="bg-slate-50">
                    <tr>
                      <th className="th">Data</th>
                      <th className="th">Descrição</th>
                      <th className="th">Estado</th>
                      <th className="th">Valor</th>
                    </tr>
                  </thead>
                  <tbody>
                    {wallet.earnings.map((earning) => (
                      <tr key={earning.id}>
                        <td className="td whitespace-nowrap">{formatDateTime(earning.created_at)}</td>
                        <td className="td">{earning.description}</td>
                        <td className="td">
                          <Badge
                            label={
                              earning.status === 'approved'
                                ? 'Disponível'
                                : earning.status === 'pending'
                                  ? 'Em validação'
                                  : 'Cancelado'
                            }
                            tone={earning.status === 'approved' ? 'success' : earning.status === 'pending' ? 'warning' : 'neutral'}
                          />
                        </td>
                        <td className="td font-medium">{formatMoney(earning.amount, earning.currency)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card className="mt-6 overflow-hidden">
            <div className="px-5 pt-5">
              <SectionTitle title="Levantamentos" description="Histórico e prazo de cada pedido." />
            </div>
            {wallet.withdrawals.length === 0 ? (
              <div className="p-5">
                <EmptyState
                  title="Sem levantamentos"
                  description="Os pedidos aparecem aqui com o estado e a referência do pagamento."
                />
              </div>
            ) : (
              <div className="table-wrap">
                <table className="w-full min-w-[860px]">
                  <thead className="bg-slate-50">
                    <tr>
                      <th className="th">Pedido</th>
                      <th className="th">Método</th>
                      <th className="th">Prazo</th>
                      <th className="th">Estado</th>
                      <th className="th">Valor</th>
                    </tr>
                  </thead>
                  <tbody>
                    {wallet.withdrawals.map((withdrawal) => (
                      <tr key={withdrawal.id}>
                        <td className="td whitespace-nowrap">{formatDateTime(withdrawal.requested_at)}</td>
                        <td className="td">{withdrawal.payout_method}</td>
                        <td className="td whitespace-nowrap">{formatDate(withdrawal.due_at)}</td>
                        <td className="td">
                          <Badge
                            label={WITHDRAWAL_STATUS[withdrawal.status].label}
                            tone={WITHDRAWAL_STATUS[withdrawal.status].tone}
                          />
                          {withdrawal.payment_reference && (
                            <p className="mt-1 text-xs text-slate-500">Ref. {withdrawal.payment_reference}</p>
                          )}
                        </td>
                        <td className="td font-medium">
                          {formatMoney(withdrawal.amount, withdrawal.currency)}
                          <p className="text-xs font-normal text-slate-500">
                            {formatMoney(withdrawal.amount_usd, 'USD')} · taxa {formatMoney(withdrawal.fee_amount, withdrawal.currency)}
                          </p>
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
    </Shell>
  );
}
