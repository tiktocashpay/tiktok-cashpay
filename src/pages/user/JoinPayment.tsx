import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, Copy, FileUp, Landmark } from 'lucide-react';
import type { JoinPayment as Payment, PlatformBankAccount, Store, SubscriptionPlan } from '../../types';
import { api } from '../../lib/api';
import { COMMUNITY_STATUS, JOIN_STATUS, formatDate, formatDateTime, formatMoney, formatUsd } from '../../lib/format';
import { formatAccountNumber } from '../../lib/masks';
import { usePricing } from '../../lib/pricing';
import { PROOF_ACCEPT, validateJoinProof, validateProofFile, type FieldErrors } from '../../lib/validation';
import { proofStatusLabel } from '../../lib/proofs';
import { useToast } from '../../lib/toast';
import { useFormExamples } from '../../lib/formExamples';
import { Shell } from '../../components/Shell';
import { Alert, Badge, Button, Card, EmptyState, Field, Spinner, TextInput } from '../../components/ui';
import { PaymentFlowShell, PaymentSecurityNote, VerificationList } from '../../components/PaymentFlow';
import { AppOnlyGate } from '../../components/AppOnlyGate';
import { isAppRuntime } from '../../lib/runtime';

const TIMELINE: Payment['status'][] = ['initiated', 'proof_submitted', 'under_review', 'confirmed'];

export function JoinPayment() {
  const { push } = useToast();
  const { format: formatLocalPrice, currency } = usePricing();
  const [payments, setPayments] = useState<Payment[] | null>(null);
  const [stores, setStores] = useState<Store[]>([]);
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [bank, setBank] = useState<PlatformBankAccount | null>(null);
  const [reference, setReference] = useState('');
  const [paidOn, setPaidOn] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [bankId, setBankId] = useState<string | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);

  const payment = payments?.[0] ?? null;
  const store = stores.find((item) => item.id === payment?.store_id) ?? stores[0] ?? null;
  const examples = useFormExamples(store?.country);
  const plan = plans.find((item) => item.code === payment?.plan_code) ?? null;
  const waived = payment?.payment_method === 'coupon' || (payment?.waived_amount_usd ?? 0) > 0;
  const community = payment?.community_status ?? null;

  async function load() {
    const [paymentRows, storeRows, planRows] = await Promise.all([
      api.myJoinPayments(),
      api.myStores(),
      api.plans(),
    ]);
    setPayments(paymentRows);
    setStores(storeRows);
    setPlans(planRows);
  }

  useEffect(() => {
    load().catch(() => setPayments([]));
  }, []);

  useEffect(() => {
    if (!store) return;
    let active = true;
    api
      .assignedJoinBankAccount(store.id)
      .then((row) => {
        if (!active) return;
        setBank(row);
        setBankId(row?.id ?? null);
      })
      .catch(() => {
        if (active) setBank(null);
      });
    return () => {
      active = false;
    };
  }, [store]);

  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(value);
      window.setTimeout(() => setCopied(null), 2000);
    } catch {
      push('Não foi possível copiar automaticamente. Selecione o texto.', 'error');
    }
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!payment) return;
    const found = validateJoinProof({ reference, paid_on: paidOn, proof_name: file?.name ?? '' });
    if (file) {
      const fileError = validateProofFile(file);
      if (fileError) found.proof_name = fileError;
    }
    setErrors(found);
    setError('');
    if (Object.keys(found).length > 0) return;
    setLoading(true);
    try {
      await api.submitJoinProof(payment.store_id, {
        reference,
        paid_on: paidOn,
        proof_name: file?.name ?? 'comprovativo.pdf',
        proof_file: file,
        bank_account_id: bankId,
      });
      push('Comprovativo enviado. O pedido está em verificação.', 'success');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível enviar o comprovativo.');
    } finally {
      setLoading(false);
    }
  }

  if (payments === null) {
    return (
      <Shell>
        <Spinner />
      </Shell>
    );
  }

  if (!payment) {
    return (
      <Shell>
        <h1 className="text-2xl font-bold text-navy-900">Assinatura da loja</h1>
        <div className="mt-6">
          <EmptyState
            title="Sem pedido de assinatura"
            description="Crie primeiro a sua loja para receber os dados da conta de destino da assinatura e enviar o comprovativo."
            action={
              <Link to="/app/criar-loja">
                <Button>Criar loja</Button>
              </Link>
            }
          />
        </div>
      </Shell>
    );
  }

  const status = JOIN_STATUS[payment.status];
  const canSubmit = !waived && ['initiated', 'rejected'].includes(payment.status);
  const canPay = canSubmit && isAppRuntime;
  const activeIndex = TIMELINE.indexOf(payment.status);
  const displayCurrency = payment.local_currency ?? currency;
  const displayAmount = waived
    ? 'Isento'
    : payment.amount_local != null
      ? formatMoney(payment.amount_local, displayCurrency)
      : formatLocalPrice(payment.amount_usd || plan?.price_usd || 0);

  const step = payment.status === 'confirmed' ? 4 : payment.status === 'rejected' ? 2 : ['initiated', 'proof_submitted', 'under_review'].indexOf(payment.status) === 0 ? 1 : 3;

  return (
    <Shell>
      <PaymentFlowShell
        eyebrow="Checkout da loja"
        title="Assinatura da loja"
        description={`${payment.store_name} · pagamento por transferência, comprovativo privado e verificação administrativa.`}
        steps={[
          { key: 'summary', label: 'Resumo', description: 'Plano e valor' },
          { key: 'details', label: 'Dados', description: 'Conta de destino' },
          { key: 'proof', label: 'Comprovativo', description: 'Ficheiro e referência' },
          { key: 'review', label: 'Ativação', description: 'Verificação' },
        ]}
        current={step}
        aside={
          <div className="space-y-3">
            <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-white/45">Valor da assinatura</p>
              <p className="mt-1 text-3xl font-extrabold tracking-tight text-white">{displayAmount}</p>
              <p className="mt-1 text-xs text-white/45">{waived ? 'Isento por cupão' : `${payment.period_months ?? 6} meses`}</p>
            </div>
            <VerificationList
              items={[
                { label: 'Conta de destino', detail: bank ? `${bank.bank_name} · ${bank.currency}` : 'Ainda não atribuída', status: bank ? 'done' : 'warning' },
                { label: 'Comprovativo', detail: proofStatusLabel(payment.proof_path, { missing: 'Por enviar', received: 'Recebido', purged: 'Eliminado após 3 dias' }), status: payment.proof_path ? 'done' : 'pending' },
                { label: 'Revisão administrativa', detail: payment.status === 'confirmed' ? 'Confirmada' : 'Em fila', status: payment.status === 'confirmed' ? 'done' : 'active' },
              ]}
            />
            <PaymentSecurityNote>
              Os comprovativos circulam exclusivamente dentro do sistema, são comprimidos antes do carregamento e eliminados após 3 dias; permanece apenas o registo histórico. Nunca envie palavras-passe de homebanking. A ativação só acontece depois da confirmação da equipa.
            </PaymentSecurityNote>
          </div>
        }
      >
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-3">
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-white/40">Estado</p>
            <p className="mt-1 text-sm font-semibold text-white">{status.label}</p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-3">
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-white/40">Plano</p>
            <p className="mt-1 text-sm font-semibold text-white">{plan?.name ?? payment.plan_code ?? '—'}</p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-3">
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-white/40">Referência</p>
            <p className="mt-1 truncate font-mono text-sm font-semibold text-white">{payment.reference || '—'}</p>
          </div>
        </div>
      </PaymentFlowShell>

      {payment.status === 'rejected' && (
        <div className="mt-4">
          <Alert tone="danger">
            <p className="font-semibold">Pedido rejeitado</p>
            <p className="mt-1">{payment.review_reason ?? 'Consulte a equipa de suporte.'}</p>
          </Alert>
        </div>
      )}
      {waived && (
        <div className="mt-4">
          <Alert tone="success">
            <p className="font-semibold">Assinatura isenta por cupão</p>
            <p className="mt-1">
              Não é necessário enviar comprovativo. O valor de {formatUsd(payment.waived_amount_usd ?? plan?.price_usd ?? 0)} foi
              dispensado.
            </p>
          </Alert>
        </div>
      )}
      {community && community !== 'approved' && (
        <div className="mt-4">
          <Alert tone={community === 'rejected' ? 'danger' : 'info'}>
            <p className="font-semibold">{COMMUNITY_STATUS[community].label}</p>
            <p className="mt-1">
              {community === 'rejected'
                ? payment.review_reason ?? 'A comunidade não foi aceite. Contacte o suporte para corrigir os dados.'
                : 'A loja fica ativa depois da verificação da comunidade pela equipa.'}
            </p>
          </Alert>
        </div>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <div className="space-y-4">
          <Card className="p-5">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Resumo</h2>
            <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-slate-500">Montante ({displayCurrency})</dt>
                <dd className="font-semibold text-navy-900">{displayAmount}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Plano</dt>
                <dd className="font-semibold text-navy-900">{plan?.name ?? payment.plan_code ?? '—'}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Referência</dt>
                <dd className="font-semibold text-navy-900">{payment.reference || '—'}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Pagamento</dt>
                <dd className="font-semibold text-navy-900">{waived ? 'Cupão de isenção' : 'Transferência bancária'}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Data do pagamento</dt>
                <dd className="font-semibold text-navy-900">{formatDate(payment.paid_on)}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Período</dt>
                <dd className="font-semibold text-navy-900">
                  {payment.period_start && payment.period_end
                    ? `${formatDate(payment.period_start)} — ${formatDate(payment.period_end)}`
                    : `${payment.period_months ?? 6} meses`}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Comprovativo</dt>
                <dd className="font-semibold text-navy-900">
                  {waived ? 'Não aplicável' : proofStatusLabel(payment.proof_path)}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Submetido</dt>
                <dd className="font-semibold text-navy-900">{formatDateTime(payment.created_at)}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Revisão</dt>
                <dd className="font-semibold text-navy-900">
                  {payment.reviewed_at ? `${formatDate(payment.reviewed_at)} · ${payment.reviewed_by}` : 'Pendente'}
                </dd>
              </div>
            </dl>
            <div className="mt-5 flex flex-wrap gap-1">
              {TIMELINE.map((step, index) => {
                const reached = payment.status === 'confirmed' || index <= activeIndex;
                return (
                  <span
                    key={step}
                    className={`flex-1 rounded-full px-2 py-1 text-center text-[11px] font-medium ${
                      reached ? 'bg-navy-900 text-white' : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {JOIN_STATUS[step].label}
                  </span>
                );
              })}
            </div>
          </Card>

          {community && (
            <Card className="p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Comunidade</h2>
                <Badge label={COMMUNITY_STATUS[community].label} tone={COMMUNITY_STATUS[community].tone} />
              </div>
              <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-slate-500">Nome</dt>
                  <dd className="font-semibold text-navy-900">{store?.community_name || '—'}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Tipo</dt>
                  <dd className="font-semibold capitalize text-navy-900">{store?.community_type || '—'}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Membros declarados</dt>
                  <dd className="font-semibold text-navy-900">{payment.members_declared ?? '—'}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Membros confirmados</dt>
                  <dd className="font-semibold text-navy-900">{payment.members_confirmed ?? '—'}</dd>
                </div>
              </dl>
              {payment.community_url && (
                <a
                  href={payment.community_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-3 inline-block break-all text-xs font-semibold text-navy-800 hover:underline"
                >
                  {payment.community_url}
                </a>
              )}
            </Card>
          )}

          {canSubmit && !isAppRuntime && (
            <AppOnlyGate
              title="Pagamento apenas na app"
              text="Pode consultar o estado da assinatura no site. Para transferir e enviar o comprovativo, use a app TikTok CashPay instalada."
            />
          )}
          {canPay && !bank && (
            <Alert tone="warning">
              <p className="font-semibold">Assinatura temporariamente indisponível</p>
              <p className="mt-1">
                A administração ainda não configurou uma conta bancária de destino para este país. Não efetue a
                transferência até os dados oficiais estarem publicados.
              </p>
            </Alert>
          )}
          {canPay && bank && (
            <Card className="p-5">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Enviar comprovativo</h2>
              <form className="mt-4 space-y-4" onSubmit={onSubmit}>
                {error && <Alert tone="danger">{error}</Alert>}
                <Field label="Referência da transferência" error={errors.reference} htmlFor="reference">
                  <TextInput
                    id="reference"
                    value={reference}
                    onChange={(event) => setReference(event.target.value.toUpperCase())}
                    placeholder={examples.reference}
                    autoCapitalize="characters"
                  />
                </Field>
                <Field label="Data da transferência" error={errors.paid_on} htmlFor="paid-on">
                  <TextInput
                    id="paid-on"
                    type="date"
                    value={paidOn}
                    max={new Date().toISOString().slice(0, 10)}
                    onChange={(event) => setPaidOn(event.target.value)}
                  />
                </Field>
                <Field label="Comprovativo" error={errors.proof_name} htmlFor="proof" hint="PDF, JPG ou PNG até 5 MB.">
                  <input
                    id="proof"
                    type="file"
                    accept={PROOF_ACCEPT}
                    onChange={(event) => setFile(event.target.files?.[0] ?? null)}
                    className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-md file:border-0 file:bg-navy-900 file:px-3 file:py-2 file:text-sm file:font-medium file:text-white"
                  />
                </Field>
                <Button type="submit" loading={loading} className="w-full sm:w-auto">
                  <FileUp className="h-4 w-4" /> Enviar para verificação
                </Button>
                <p className="text-xs text-slate-500">
                  O comprovativo enviado não equivale a pagamento confirmado. A equipa verifica a evidência antes de
                  ativar a loja.
                </p>
              </form>
            </Card>
          )}

          {payment.status === 'confirmed' && store?.status === 'active' && (
            <Alert tone="success">
              <p className="font-semibold">Loja ativa</p>
              <p className="mt-1">Já pode adicionar anúncios de empresas e gerir vendas.</p>
              <Link to="/app/loja" className="mt-2 inline-block">
                <Button size="sm">
                  Abrir painel <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
            </Alert>
          )}
        </div>

        {isAppRuntime ? (
        <Card className="h-fit p-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-slate-500">
            <Landmark className="h-4 w-4" /> Dados para transferência
          </h2>
          <p className="mt-2 text-xs text-slate-500">Conta de destino atribuída ao pedido.</p>
          <div className="mt-3 space-y-3">
            {!bank && <p className="text-sm text-slate-500">A conta de destino ainda não está disponível.</p>}
            {bank && (
              <div className="rounded-lg border border-slate-200 p-3">
                <p className="text-sm font-semibold text-navy-900">
                  {bank.bank_name} · {bank.currency}
                </p>
                <p className="mt-1 text-xs text-slate-600">{bank.account_holder}</p>
                <button
                  type="button"
                  onClick={() => copy(bank.account_number)}
                  className="mt-1 flex w-full items-center justify-between gap-2 rounded bg-slate-50 px-2 py-1.5 text-left font-mono text-xs text-slate-800 hover:bg-slate-100"
                >
                  <span className="break-all">{formatAccountNumber(bank.account_number)}</span>
                  {copied === bank.account_number ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                </button>
                <p className="mt-2 text-xs leading-relaxed text-slate-500">{bank.instructions}</p>
              </div>
            )}
          </div>
          <p className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-500">
            Nunca envie credenciais de acesso bancário. A TikTok CashPay não pede palavras-passe de homebanking.
          </p>
        </Card>
        ) : (
          <AppOnlyGate
            title="Dados de pagamento na app"
            text="Por segurança, os dados bancários e o envio de comprovativos só aparecem na app instalada."
          />
        )}
      </div>
    </Shell>
  );
}
