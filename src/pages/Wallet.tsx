import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDownToLine, ShieldCheck, Wallet as WalletIcon } from 'lucide-react';
import type { KycStatus, UserWallet, UserWithdrawal, WalletEarning } from '../types';
import { api } from '../lib/api';
import { formatDateTime, formatMoney } from '../lib/format';
import { useToast } from '../lib/toast';
import { useFormExamples } from '../lib/formExamples';
import { Shell } from '../components/Shell';
import { AppOnlyGate } from '../components/AppOnlyGate';
import { isAppRuntime } from '../lib/runtime';
import { Alert, Badge, Button, Card, EmptyState, Field, Spinner, TextInput } from '../components/ui';

const WITHDRAWAL_STATUS: Record<UserWithdrawal['status'], { label: string; tone: 'neutral' | 'info' | 'success' | 'warning' | 'danger' }> = {
  requested: { label: 'Pedido enviado', tone: 'info' },
  under_review: { label: 'Em análise', tone: 'warning' },
  approved: { label: 'Aprovado', tone: 'success' },
  paid: { label: 'Pago', tone: 'success' },
  rejected: { label: 'Rejeitado', tone: 'danger' },
  cancelled: { label: 'Cancelado', tone: 'neutral' },
};

const SOURCE_LABEL: Record<string, string> = {
  package_sale: 'Venda de pacote',
  distribution: 'Visualizações',
  manual: 'Ajuste manual',
};

function Metric({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <Card className="p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-2 text-2xl font-extrabold text-navy-900">{value}</p>
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </Card>
  );
}

export function WalletPage() {
  const { push } = useToast();
  const examples = useFormExamples();
  const [wallet, setWallet] = useState<UserWallet | null>(null);
  const [kyc, setKyc] = useState<KycStatus | null>(null);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('Transferência bancária');
  const [details, setDetails] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadingWallet, setLoadingWallet] = useState(true);
  const [loadError, setLoadError] = useState('');

  async function load() {
    setLoadingWallet(true);
    setLoadError('');
    try {
      const [nextWallet, nextKyc] = await Promise.all([
        api.myWallet(),
        api.myKycStatus().catch(() => null),
      ]);
      setWallet(nextWallet);
      setKyc(nextKyc);
    } catch (err) {
      setWallet(null);
      setLoadError(err instanceof Error ? err.message : 'Não foi possível carregar a carteira.');
    } finally {
      setLoadingWallet(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!wallet) return;
    setError('');
    const value = Number(amount.replace(',', '.'));
    if (!Number.isFinite(value) || value <= 0) {
      setError('Indique um valor positivo.');
      return;
    }
    if (value > wallet.balance.available) {
      setError('Saldo disponível insuficiente.');
      return;
    }
    setLoading(true);
    try {
      await api.requestWithdrawal(value, method, details);
      push('Pedido de levantamento enviado.', 'success');
      setAmount('');
      setDetails('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível pedir o levantamento.');
    } finally {
      setLoading(false);
    }
  }

  if (loadingWallet) {
    return (
      <Shell>
        <Spinner />
      </Shell>
    );
  }

  if (wallet === null) {
    return (
      <Shell>
        <Card className="p-6">
          <Alert tone="danger">{loadError || 'Não foi possível carregar a carteira.'}</Alert>
          <Button className="mt-4" variant="secondary" onClick={() => void load()}>
            Tentar novamente
          </Button>
        </Card>
      </Shell>
    );
  }

  const currency = wallet.currency;
  const hasWithdrawalInProgress = wallet.withdrawals.some((row) =>
    ['requested', 'under_review', 'approved'].includes(row.status),
  );
  const kycBlocked = kyc?.status !== 'verified';
  const legalBlocked = !kyc?.terms_accepted_at || !kyc?.age_confirmed_at;

  return (
    <Shell>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">Carteira</h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">
            Saldo das comissões de pacotes vendidos pela loja e de outras recompensas. O levantamento é pago para os
            dados indicados abaixo.
          </p>
        </div>
        <Badge label={currency} tone="neutral" />
      </div>

      <section className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Metric label="Disponível" value={formatMoney(wallet.balance.available, currency)} hint="Pode levantar agora" />
        <Metric label="Aprovado" value={formatMoney(wallet.balance.approved, currency)} hint="Total creditado" />
        <Metric label="Reservado" value={formatMoney(wallet.balance.reserved, currency)} hint="Em levantamento" />
        <Metric label="Pago" value={formatMoney(wallet.balance.paid, currency)} hint="Já transferido" />
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_1.4fr]">
        {!isAppRuntime ? (
          <AppOnlyGate
            title="Levantamentos apenas na app"
            text="O saldo e o histórico continuam visíveis no site. Para pedir um levantamento, abra a app TikTok CashPay instalada."
          />
        ) : (
        <Card className="p-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-navy-900">
            <ArrowDownToLine className="h-4 w-4" /> Pedir levantamento
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Limite por pedido: {formatMoney(wallet.limit_usd * wallet.units_per_usd, currency)} · prazo de{' '}
            {wallet.sla_hours}h.
          </p>

          {!wallet.can_request ? (
            <div className="mt-4">
              <Alert tone="info">Contas de administração e financeiro não podem pedir levantamento.</Alert>
            </div>
          ) : legalBlocked ? (
            <div className="mt-4 space-y-3">
              <Alert tone="warning">Aceite os termos e confirme que tem 18 anos ou mais antes de pedir levantamento.</Alert>
              <Link to="/app/seguranca"><Button type="button" variant="secondary" className="w-full">Abrir segurança</Button></Link>
            </div>
          ) : kycBlocked ? (
            <div className="mt-4 space-y-3">
              <Alert tone="warning">
                A verificação de identidade (KYC) tem de estar aprovada antes do primeiro levantamento.
              </Alert>
              <Link to="/app/verificacao"><Button type="button" variant="secondary" className="w-full"><ShieldCheck className="h-4 w-4" /> Verificar identidade</Button></Link>
            </div>
          ) : hasWithdrawalInProgress ? (
            <div className="mt-4">
              <Alert tone="info">Já existe um levantamento em processamento. Aguarde a decisão financeira.</Alert>
            </div>
          ) : (
            <form className="mt-4 space-y-4" onSubmit={onSubmit}>
              {error && <Alert tone="danger">{error}</Alert>}
              <Field label={`Valor (${currency})`} htmlFor="withdraw-amount">
                <TextInput
                  id="withdraw-amount"
                  inputMode="decimal"
                  value={amount}
                  onChange={(event) => setAmount(event.target.value)}
                  placeholder={examples.amount}
                />
              </Field>
              <Field label="Método" htmlFor="withdraw-method">
                <TextInput
                  id="withdraw-method"
                  value={method}
                  onChange={(event) => setMethod(event.target.value)}
                  placeholder={examples.withdrawMethod}
                />
              </Field>
              <Field label="Dados de pagamento" htmlFor="withdraw-details" hint="IBAN, número de conta ou carteira móvel.">
                <TextInput
                  id="withdraw-details"
                  value={details}
                  onChange={(event) => setDetails(event.target.value)}
                  placeholder={examples.withdrawDetails}
                />
              </Field>
              <Button type="submit" loading={loading} disabled={wallet.balance.available <= 0} className="w-full">
                <WalletIcon className="h-4 w-4" /> Enviar pedido
              </Button>
            </form>
          )}
        </Card>
        )}

        <Card className="overflow-hidden">
          <div className="border-b border-line px-5 py-4">
            <h2 className="text-sm font-semibold text-navy-900">Ganhos</h2>
            <p className="mt-1 text-xs text-slate-500">Comissões de pacotes e outras recompensas creditadas.</p>
          </div>
          {wallet.earnings.length === 0 ? (
            <div className="p-5">
              <EmptyState
                icon={<WalletIcon className="h-6 w-6" />}
                title="Sem ganhos registados"
                description="Quando a loja confirmar a venda de um pacote, a comissão aparece aqui."
              />
            </div>
          ) : (
            <div className="table-wrap">
              <table className="w-full min-w-[620px]">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="th">Origem</th>
                    <th className="th">Loja</th>
                    <th className="th">Valor</th>
                    <th className="th">Data</th>
                  </tr>
                </thead>
                <tbody>
                  {wallet.earnings.map((row: WalletEarning) => (
                    <tr key={row.id}>
                      <td className="td">
                        <p className="font-medium text-navy-900">{SOURCE_LABEL[row.source_type] ?? row.source_type}</p>
                        <p className="text-xs text-slate-500">{row.description}</p>
                      </td>
                      <td className="td text-sm text-slate-600">{row.store_name ?? '—'}</td>
                      <td className="td font-semibold text-emerald-700">+{formatMoney(row.amount, row.currency)}</td>
                      <td className="td text-xs text-slate-500">{formatDateTime(row.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      <Card className="mt-6 overflow-hidden">
        <div className="border-b border-line px-5 py-4">
          <h2 className="text-sm font-semibold text-navy-900">Levantamentos</h2>
        </div>
        {wallet.withdrawals.length === 0 ? (
          <p className="px-5 py-6 text-sm text-slate-500">Ainda não pediu levantamentos.</p>
        ) : (
          <div className="table-wrap">
            <table className="w-full min-w-[720px]">
              <thead className="bg-slate-50">
                <tr>
                  <th className="th">Valor</th>
                  <th className="th">Método</th>
                  <th className="th">Estado</th>
                  <th className="th">Pedido</th>
                  <th className="th">Prazo</th>
                  <th className="th">Observação</th>
                </tr>
              </thead>
              <tbody>
                {wallet.withdrawals.map((row) => {
                  const status = WITHDRAWAL_STATUS[row.status];
                  return (
                    <tr key={row.id}>
                      <td className="td font-semibold text-navy-900">{formatMoney(row.amount, row.currency)}</td>
                      <td className="td text-xs text-slate-600">
                        <p>{row.payout_method}</p>
                        <p className="font-mono text-slate-500">{row.payout_details}</p>
                      </td>
                      <td className="td">
                        <Badge label={status.label} tone={status.tone} />
                      </td>
                      <td className="td text-xs text-slate-500">{formatDateTime(row.requested_at)}</td>
                      <td className="td text-xs text-slate-500">{formatDateTime(row.due_at)}</td>
                      <td className="td text-xs text-slate-500">
                        {row.decision_reason ?? (row.payment_reference ? `Ref. ${row.payment_reference}` : '—')}
                      </td>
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
