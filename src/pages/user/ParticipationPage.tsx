import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { BadgeCheck, CircleDollarSign, FileText } from 'lucide-react';
import type {
  DeclarationRecord,
  ParticipationPlan,
  ParticipationStoreOffer,
  ParticipationPurchase,
  ParticipationSummary,
  PayoutAccount,
} from '../../types';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useToast } from '../../lib/toast';
import { formatDate, formatDateTime, formatMoney } from '../../lib/format';
import { formatAccountNumber } from '../../lib/masks';
import {
  BENEFIT_STATUS,
  DECLARATION_UI_STATUS,
  PARTICIPATION_PURCHASE_STATUS,
  defaultDeclarationRange,
} from '../../lib/participation';
import { validateProofFile } from '../../lib/validation';
import { Shell } from '../../components/Shell';
import { AppOnlyGate } from '../../components/AppOnlyGate';
import { isAppRuntime } from '../../lib/runtime';
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Modal,
  PageHeader,
  Progress,
  Select,
  Spinner,
  Stat,
  TextInput,
} from '../../components/ui';

function PaymentAccountDetails({ account, label }: { account: PayoutAccount | null; label: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm">
      <p className="font-semibold text-navy-900">{label}</p>
      {account ? (
        <div className="mt-2 grid gap-1 text-slate-700">
          <p><span className="text-slate-500">Banco:</span> <strong>{account.bank_name}</strong></p>
          <p><span className="text-slate-500">Titular:</span> {account.account_holder}</p>
          <p className="break-all"><span className="text-slate-500">Conta:</span> {formatAccountNumber(account.account_number)}</p>
          <p><span className="text-slate-500">Moeda:</span> {account.currency}</p>
        </div>
      ) : (
        <p className="mt-2 text-xs text-[#be123c]">A conta de destino ainda não está disponível. Contacte o suporte antes de transferir.</p>
      )}
    </div>
  );
}

export function ParticipationPage() {
  const { user } = useAuth();
  const { push } = useToast();
  const [summary, setSummary] = useState<ParticipationSummary | null>(null);
  const [plans, setPlans] = useState<ParticipationPlan[]>([]);
  const [offers, setOffers] = useState<ParticipationStoreOffer[]>([]);
  const [error, setError] = useState('');
  const [purchaseOpen, setPurchaseOpen] = useState(false);
  const [selection, setSelection] = useState('');
  const [purchaseReference, setPurchaseReference] = useState('');
  const [purchasePaidOn, setPurchasePaidOn] = useState(new Date().toISOString().slice(0, 10));
  const [purchaseFile, setPurchaseFile] = useState<File | null>(null);
  const [purchaseAccount, setPurchaseAccount] = useState<PayoutAccount | null>(null);
  const [purchaseError, setPurchaseError] = useState('');
  const [purchaseSaving, setPurchaseSaving] = useState(false);
  const [declarationOpen, setDeclarationOpen] = useState(false);
  const [declarationPurchaseId, setDeclarationPurchaseId] = useState('');
  const [periodStart, setPeriodStart] = useState('');
  const [periodEnd, setPeriodEnd] = useState('');
  const [declarationReference, setDeclarationReference] = useState('');
  const [declarationPaidOn, setDeclarationPaidOn] = useState(new Date().toISOString().slice(0, 10));
  const [declarationFile, setDeclarationFile] = useState<File | null>(null);
  const [declarationAccount, setDeclarationAccount] = useState<PayoutAccount | null>(null);
  const [declarationError, setDeclarationError] = useState('');
  const [declarationSaving, setDeclarationSaving] = useState(false);

  async function reload() {
    const [nextSummary, nextPlans, nextOffers] = await Promise.all([
      api.myParticipationSummary(),
      api.publicParticipationPlans(),
      api.publicStoreParticipationOffers(),
    ]);
    setSummary(nextSummary);
    setPlans(nextPlans);
    setOffers(nextOffers);
  }

  useEffect(() => {
    reload().catch((err) => setError(err instanceof Error ? err.message : 'Não foi possível carregar a participação.'));
  }, []);

  async function loadPurchaseAccount(value: string) {
    const [kind, id] = value.split(':');
    if (kind === 'offer') {
      const offer = offers.find((row) => row.id === id);
      setPurchaseAccount(offer ? await api.storePaymentAccount(offer.store_id).catch(() => null) : null);
      return;
    }
    if (kind === 'plan') {
      setPurchaseAccount(await api.companyPaymentAccount(user?.country ?? 'Angola').catch(() => null));
      return;
    }
    setPurchaseAccount(null);
  }

  async function loadDeclarationAccount() {
    setDeclarationAccount(await api.companyPaymentAccount(user?.country ?? 'Angola').catch(() => null));
  }

  function openPurchase() {
    if (!isAppRuntime) return;
    const firstOffer = offers[0];
    const firstPlan = plans.find((plan) => plan.is_active);
    const nextSelection = firstOffer ? `offer:${firstOffer.id}` : firstPlan ? `plan:${firstPlan.id}` : '';
    setSelection(nextSelection);
    setPurchaseAccount(null);
    void loadPurchaseAccount(nextSelection);
    setPurchaseReference('');
    setPurchasePaidOn(new Date().toISOString().slice(0, 10));
    setPurchaseFile(null);
    setPurchaseError('');
    setPurchaseOpen(true);
  }

  function openDeclaration(purchase: ParticipationPurchase) {
    if (!isAppRuntime) return;
    const range = defaultDeclarationRange(summary?.settings.period_days ?? 7);
    setDeclarationPurchaseId(purchase.id);
    setPeriodStart(range.start);
    setPeriodEnd(range.end);
    setDeclarationReference('');
    setDeclarationPaidOn(new Date().toISOString().slice(0, 10));
    setDeclarationFile(null);
    setDeclarationAccount(null);
    void loadDeclarationAccount();
    setDeclarationError('');
    setDeclarationOpen(true);
  }

  async function submitPurchase(event: FormEvent) {
    event.preventDefault();
    if (!isAppRuntime) return setPurchaseError('Pagamentos disponíveis apenas na app instalada.');
    setPurchaseError('');
    if (!selection) return setPurchaseError('Escolha um plano ou uma oferta de loja.');
    if (!purchaseAccount) return setPurchaseError('A conta de destino ainda não está disponível.');
    if (!purchaseFile) return setPurchaseError('Anexe o comprovativo de pagamento.');
    const fileError = validateProofFile(purchaseFile);
    if (fileError) return setPurchaseError(fileError);
    setPurchaseSaving(true);
    try {
      const [kind, id] = selection.split(':');
      if (kind === 'offer') {
        await api.purchaseParticipationFromStore({
          offer_id: id,
          reference: purchaseReference,
          paid_on: purchasePaidOn,
          proof_name: purchaseFile.name,
          proof_file: purchaseFile,
        });
        push('Compra enviada à loja. A loja vai confirmar o pagamento.', 'success');
      } else {
        await api.purchaseParticipationPlan({
          plan_id: id,
          reference: purchaseReference,
          paid_on: purchasePaidOn,
          proof_name: purchaseFile.name,
          proof_file: purchaseFile,
        });
        push('Compra de participação submetida. A equipa vai confirmar o pagamento.', 'success');
      }
      setPurchaseOpen(false);
      await reload();
    } catch (err) {
      setPurchaseError(err instanceof Error ? err.message : 'Não foi possível submeter a compra.');
    } finally {
      setPurchaseSaving(false);
    }
  }

  async function submitDeclaration(event: FormEvent) {
    event.preventDefault();
    if (!isAppRuntime) return setDeclarationError('Pagamentos disponíveis apenas na app instalada.');
    setDeclarationError('');
    if (!declarationPurchaseId) return setDeclarationError('Escolha a participação.');
    if (!declarationAccount) return setDeclarationError('A conta de destino ainda não está disponível.');
    if (!declarationFile) return setDeclarationError('Anexe o comprovativo do pagamento da taxa.');
    const fileError = validateProofFile(declarationFile);
    if (fileError) return setDeclarationError(fileError);
    setDeclarationSaving(true);
    try {
      await api.submitParticipationDeclaration({
        purchase_id: declarationPurchaseId,
        period_start: periodStart,
        period_end: periodEnd,
        reference: declarationReference,
        paid_on: declarationPaidOn,
        proof_name: declarationFile.name,
        proof_file: declarationFile,
      });
      push('Declaração submetida. O pagamento da taxa fica em análise.', 'success');
      setDeclarationOpen(false);
      await reload();
    } catch (err) {
      setDeclarationError(err instanceof Error ? err.message : 'Não foi possível submeter a declaração.');
    } finally {
      setDeclarationSaving(false);
    }
  }

  if (!summary && !error) {
    return (
      <Shell>
        <Spinner />
      </Shell>
    );
  }

  if (error || !summary) {
    return (
      <Shell>
        <Alert tone="danger">{error || 'Não foi possível carregar a participação.'}</Alert>
      </Shell>
    );
  }

  const totalValue = summary.purchases.reduce((sum, row) => sum + row.amount_local, 0);
  const totalReturn = summary.purchases.reduce((sum, row) => sum + row.return_accrued, 0);
  const percent = totalValue > 0 ? Math.round((totalReturn / totalValue) * 10000) / 100 : 0;
  const activeSeal = summary.seals.find((seal) => seal.status === 'active');
  const declarationReady = summary.purchases.filter((row) => row.declaration_status === 'required');

  return (
    <Shell>
      <PageHeader
        eyebrow="Banco de pacotes"
        title="Participação e declarações"
        description="Acompanhe o retorno acumulado, o limite de referência e as obrigações de declaração."
        actions={
          summary.participation_enabled ? (
            <Button onClick={openPurchase} disabled={plans.length === 0 || !isAppRuntime}>
              <CircleDollarSign className="h-4 w-4" /> Comprar participação
            </Button>
          ) : undefined
        }
      />

      {!isAppRuntime && (
        <div className="mt-5">
          <AppOnlyGate
            title="Pagamentos apenas na app"
            text="Pode consultar planos, retornos e declarações no site. Para comprar participação ou pagar a taxa de declaração, use a app TikTok CashPay instalada."
          />
        </div>
      )}

      {!summary.participation_enabled && (
        <div className="mt-5">
          <Alert tone="warning">
            A participação está temporariamente desativada. Consulte as regras em{' '}
            <Link to="/participacao" className="font-semibold underline">/participacao</Link>.
          </Alert>
        </div>
      )}

      {summary.declaration_enabled && declarationReady.length > 0 && (
        <div className="mt-5">
          <Alert tone="warning">
            Existe {declarationReady.length === 1 ? 'uma declaração obrigatória' : `${declarationReady.length} declarações obrigatórias`}. Escolha a participação e envie o comprovativo da taxa de {summary.settings.fee_pct}%.
          </Alert>
        </div>
      )}

      <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Valor acumulado do plano" value={formatMoney(totalValue, summary.currency)} />
        <Stat label="Retorno acumulado" value={formatMoney(totalReturn, summary.currency)} hint={`${percent.toFixed(2)}% do valor do plano`} />
        <Stat label="Total do ciclo" value={formatMoney(summary.weekly_total, summary.currency)} hint={`Taxa estimada: ${formatMoney(summary.estimated_fee, summary.currency)}`} />
        <Stat label="Selo ativo" value={activeSeal ? activeSeal.code : 'Sem selo'} hint={activeSeal ? `Válido até ${formatDate(activeSeal.valid_until)}` : 'Conclua uma declaração para receber'} />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.4fr_0.9fr]">
        <div className="space-y-4">
          {offers.length > 0 && (
            <Card className="p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold text-navy-900">Ofertas de lojas</h2>
                  <p className="mt-1 text-sm text-slate-600">Compre à loja; o pagamento é confirmado pelo lojista e o retorno-alvo é {offers[0].return_multiplier}x.</p>
                </div>
                <Badge label={`${offers.length} oferta(s)`} tone="info" />
              </div>
              <div className="mt-4 grid gap-3">
                {offers.map((offer) => (
                  <div key={offer.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-4">
                    <div>
                      <p className="text-sm font-semibold text-navy-900">{offer.plan_name} · {offer.store_name}</p>
                      <p className="mt-1 text-xs text-slate-500">{formatMoney(offer.resale_amount, offer.currency)} · retorno-alvo {offer.return_multiplier}x · {offer.duration_days} dias</p>
                    </div>
                    <Button size="sm" disabled={!isAppRuntime} onClick={() => { setSelection(`offer:${offer.id}`); setPurchaseOpen(true); }}>
                      Comprar à loja
                    </Button>
                  </div>
                ))}
              </div>
            </Card>
          )}

          <Card className="p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-navy-900">As minhas participações</h2>
                <p className="mt-1 text-sm text-slate-600">Cada plano tem o seu próprio acumulado e estado de declaração.</p>
              </div>
              <Badge label={`${summary.purchases.length} plano(s)`} tone="neutral" />
            </div>

            {summary.purchases.length === 0 ? (
              <div className="mt-5">
                <EmptyState
                  title="Ainda não tem participação"
                  description="Compre um plano de participação para acompanhar o retorno e as declarações."
                  action={<Button onClick={openPurchase} disabled={!isAppRuntime || (plans.length === 0 && offers.length === 0)}>Ver planos</Button>}
                />
              </div>
            ) : (
              <div className="mt-5 space-y-4">
                {summary.purchases.map((purchase) => {
                  const status = DECLARATION_UI_STATUS[purchase.declaration_status];
                  const purchaseStatus = PARTICIPATION_PURCHASE_STATUS[purchase.status];
                  return (
                    <article key={purchase.id} className="rounded-xl border border-slate-200 p-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <p className="text-sm font-semibold text-navy-900">{purchase.plan_name}</p>
                          <p className="text-xs text-slate-500">{purchase.plan_code} · {purchase.local_currency}{purchase.store_name ? ` · ${purchase.store_name}` : ''}</p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <Badge label={purchaseStatus.label} tone={purchaseStatus.tone} />
                          <Badge label={status.label} tone={status.tone} />
                        </div>
                      </div>
                      <div className="mt-4 grid gap-3 sm:grid-cols-4">
                        <div>
                          <p className="text-[11px] uppercase tracking-wide text-slate-500">Valor do plano</p>
                          <p className="mt-1 text-sm font-semibold text-navy-900">{formatMoney(purchase.amount_local, purchase.local_currency)}</p>
                        </div>
                        <div>
                          <p className="text-[11px] uppercase tracking-wide text-slate-500">Retorno acumulado</p>
                          <p className="mt-1 text-sm font-semibold text-navy-900">{formatMoney(purchase.return_accrued, purchase.local_currency)}</p>
                        </div>
                        <div>
                          <p className="text-[11px] uppercase tracking-wide text-slate-500">Retorno-alvo</p>
                          <p className="mt-1 text-sm font-semibold text-navy-900">{formatMoney(purchase.payout_target ?? purchase.amount_local * (purchase.payout_multiplier ?? 2), purchase.local_currency)}</p>
                        </div>
                        <div>
                          <p className="text-[11px] uppercase tracking-wide text-slate-500">Limite de referência</p>
                          <p className="mt-1 text-sm font-semibold text-navy-900">{formatMoney(purchase.threshold_amount, purchase.local_currency)}</p>
                        </div>
                      </div>
                      <div className="mt-4">
                        <div className="flex items-center justify-between text-xs text-slate-500">
                          <span>{purchase.percent_achieved.toFixed(2)}% atingido</span>
                          <span>Faltam {formatMoney(purchase.remaining_to_threshold, purchase.local_currency)} para {purchase.declaration_threshold_pct}%</span>
                        </div>
                        <div className="mt-2">
                          <Progress value={(purchase.percent_achieved / purchase.declaration_threshold_pct) * 100} />
                        </div>
                      </div>
                      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                        <p className="text-xs leading-5 text-slate-500">
                          Taxa de declaração: {purchase.declaration_fee_pct}% · bónus: {purchase.declaration_bonus_pct}% · período máximo: {purchase.duration_days} dias.
                        </p>
                        <Button
                          size="sm"
                          variant={purchase.declaration_status === 'required' ? 'primary' : 'secondary'}
                          disabled={!isAppRuntime || purchase.declaration_status !== 'required' || !summary.declaration_enabled}
                          onClick={() => openDeclaration(purchase)}
                        >
                          <FileText className="h-4 w-4" />
                          {purchase.declaration_status === 'required'
                            ? 'Declarar rendimentos'
                            : purchase.declaration_status === 'payment_pending'
                              ? 'Pagamento em análise'
                              : purchase.declaration_status === 'completed'
                                ? 'Declaração concluída'
                                : 'Ainda não obrigatória'}
                        </Button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </Card>
        </div>

        <div className="space-y-4">
          <Card className="p-5">
            <h2 className="text-base font-semibold text-navy-900">Como funciona</h2>
            <ol className="mt-3 space-y-3 text-sm leading-6 text-slate-600">
              <li><strong className="text-navy-900">1.</strong> Compra um plano e paga por transferência com comprovativo.</li>
              <li><strong className="text-navy-900">2.</strong> O retorno é creditado no acumulado do plano e fica visível aqui.</li>
              <li><strong className="text-navy-900">3.</strong> Ao atingir {summary.settings.threshold_pct}%, a declaração passa a ser obrigatória.</li>
              <li><strong className="text-navy-900">4.</strong> Paga a taxa de {summary.settings.fee_pct}% sobre o total do ciclo de {summary.settings.period_days} dias e recebe o Certificado de Manutenção.</li>
            </ol>
            <p className="mt-4 rounded-xl bg-slate-50 p-3 text-xs leading-5 text-slate-600">
              O retorno é variável e depende da receita real. Não há garantia de rendimento.
            </p>
          </Card>

          <Card className="p-5">
            <h2 className="text-base font-semibold text-navy-900">Certificados</h2>
            {summary.seals.length === 0 ? (
              <p className="mt-3 text-sm text-slate-600">Ainda não tem certificados emitidos.</p>
            ) : (
              <ul className="mt-3 space-y-2">
                {summary.seals.map((seal) => (
                  <li key={seal.id} className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm">
                    <p className="flex items-center gap-2 font-semibold text-emerald-800"><BadgeCheck className="h-4 w-4" /> {seal.code}</p>
                    <p className="mt-1 text-xs text-emerald-700">Emitido em {formatDate(seal.issued_at)} · válido até {formatDate(seal.valid_until)}</p>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card className="p-5">
            <h2 className="text-base font-semibold text-navy-900">Bónus de anúncios</h2>
            {summary.benefits.length === 0 ? (
              <p className="mt-3 text-sm text-slate-600">O bónus é criado após a confirmação da declaração.</p>
            ) : (
              <ul className="mt-3 space-y-2">
                {summary.benefits.map((benefit) => {
                  const status = BENEFIT_STATUS[benefit.status];
                  return (
                    <li key={benefit.id} className="rounded-xl border border-slate-200 p-3 text-sm">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-navy-900">+{benefit.bonus_pct}% de capacidade</span>
                        <Badge label={status.label} tone={status.tone} />
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        {benefit.store_id ? 'Aplicado à loja ativa' : 'Fica pendente até existir loja ativa'} · expira em {formatDate(benefit.expires_at)}
                      </p>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </div>
      </div>

      <Card className="mt-6 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-navy-900">Histórico de declarações</h2>
            <p className="mt-1 text-sm text-slate-600">Totais, taxa e estado de cada declaração.</p>
          </div>
          <Badge label={`${summary.declarations.length} registo(s)`} tone="neutral" />
        </div>
        {summary.declarations.length === 0 ? (
          <p className="mt-4 text-sm text-slate-600">Ainda não submeteu declarações.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="py-2 pr-4">Período</th>
                  <th className="py-2 pr-4">Total</th>
                  <th className="py-2 pr-4">Taxa</th>
                  <th className="py-2 pr-4">Estado</th>
                  <th className="py-2">Criada</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {summary.declarations.map((declaration: DeclarationRecord) => (
                  <tr key={declaration.id}>
                    <td className="py-3 pr-4">{formatDate(declaration.period_start)} — {formatDate(declaration.period_end)}</td>
                    <td className="py-3 pr-4">{formatMoney(declaration.transactions_total, declaration.currency)}</td>
                    <td className="py-3 pr-4">{formatMoney(declaration.fee_amount, declaration.currency)}</td>
                    <td className="py-3 pr-4"><Badge label={declaration.status === 'completed' ? 'Concluída' : declaration.status === 'payment_pending' ? 'Pagamento pendente' : declaration.status === 'required' ? 'Obrigatória' : declaration.status} tone={declaration.status === 'completed' ? 'success' : declaration.status === 'payment_pending' ? 'info' : 'warning'} /></td>
                    <td className="py-3">{formatDateTime(declaration.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={purchaseOpen}
        onClose={() => setPurchaseOpen(false)}
        title="Comprar participação"
        footer={
          <>
            <Button variant="ghost" onClick={() => setPurchaseOpen(false)}>Cancelar</Button>
            <Button type="submit" form="purchase-participation-form" loading={purchaseSaving} disabled={!purchaseAccount}>Submeter comprovativo</Button>
          </>
        }
      >
        <form id="purchase-participation-form" className="space-y-4" onSubmit={submitPurchase}>
          {purchaseError && <Alert tone="danger">{purchaseError}</Alert>}
          <Field label="Plano ou loja" htmlFor="participation-plan">
            <Select id="participation-plan" value={selection} onChange={(event) => { setSelection(event.target.value); void loadPurchaseAccount(event.target.value); }} required>
              <option value="">Escolha um plano ou loja</option>
              {offers.length > 0 && (
                <optgroup label="Ofertas de lojas">
                  {offers.map((offer) => (
                    <option key={offer.id} value={`offer:${offer.id}`}>{offer.plan_name} · {offer.store_name} · {formatMoney(offer.resale_amount, offer.currency)}</option>
                  ))}
                </optgroup>
              )}
              {plans.length > 0 && (
                <optgroup label="Planos da plataforma">
                  {plans.map((plan) => (
                    <option key={plan.id} value={`plan:${plan.id}`}>{plan.name} · {formatMoney(plan.price_usd, 'USD')}</option>
                  ))}
                </optgroup>
              )}
            </Select>
          </Field>
          <PaymentAccountDetails
            account={purchaseAccount}
            label={selection.startsWith('offer:') ? 'Conta da loja para transferência' : 'Conta da plataforma para transferência'}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Referência da transferência" htmlFor="participation-reference">
              <TextInput id="participation-reference" value={purchaseReference} onChange={(event) => setPurchaseReference(event.target.value)} required />
            </Field>
            <Field label="Data do pagamento" htmlFor="participation-paid-on">
              <TextInput id="participation-paid-on" type="date" value={purchasePaidOn} onChange={(event) => setPurchasePaidOn(event.target.value)} required />
            </Field>
          </div>
          <Field label="Comprovativo" htmlFor="participation-proof" hint="PDF, JPG ou PNG até 5 MB.">
            <TextInput id="participation-proof" type="file" accept=".pdf,.jpg,.jpeg,.png" onChange={(event) => setPurchaseFile(event.target.files?.[0] ?? null)} required />
          </Field>
          <p className="text-xs leading-5 text-slate-500">
            Ao submeter aceita as regras do plano, incluindo o limite de {summary.settings.threshold_pct}% e a taxa de {summary.settings.fee_pct}% sobre os rendimentos do ciclo de {summary.settings.period_days} dias.
          </p>
        </form>
      </Modal>

      <Modal
        open={declarationOpen}
        onClose={() => setDeclarationOpen(false)}
        title="Declaração de rendimentos"
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeclarationOpen(false)}>Cancelar</Button>
            <Button type="submit" form="declaration-form" loading={declarationSaving} disabled={!declarationAccount}>Submeter declaração</Button>
          </>
        }
      >
        <form id="declaration-form" className="space-y-4" onSubmit={submitDeclaration}>
          {declarationError && <Alert tone="danger">{declarationError}</Alert>}
          <Field label="Participação" htmlFor="declaration-purchase">
            <Select id="declaration-purchase" value={declarationPurchaseId} onChange={(event) => setDeclarationPurchaseId(event.target.value)} required>
              {summary.purchases.map((purchase) => (
                <option key={purchase.id} value={purchase.id} disabled={purchase.declaration_status !== 'required'}>
                  {purchase.plan_name} · {purchase.declaration_status === 'required' ? 'declaração obrigatória' : purchase.declaration_status}
                </option>
              ))}
            </Select>
          </Field>
          <PaymentAccountDetails account={declarationAccount} label="Conta da plataforma para a taxa" />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Início do período" htmlFor="declaration-start">
              <TextInput id="declaration-start" type="date" value={periodStart} onChange={(event) => setPeriodStart(event.target.value)} required />
            </Field>
            <Field label="Fim do período" htmlFor="declaration-end">
              <TextInput id="declaration-end" type="date" value={periodEnd} onChange={(event) => setPeriodEnd(event.target.value)} required />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Referência do pagamento da taxa" htmlFor="declaration-reference">
              <TextInput id="declaration-reference" value={declarationReference} onChange={(event) => setDeclarationReference(event.target.value)} required />
            </Field>
            <Field label="Data do pagamento" htmlFor="declaration-paid-on">
              <TextInput id="declaration-paid-on" type="date" value={declarationPaidOn} onChange={(event) => setDeclarationPaidOn(event.target.value)} required />
            </Field>
          </div>
          <Field label="Comprovativo da taxa" htmlFor="declaration-proof" hint="PDF, JPG ou PNG até 5 MB.">
            <TextInput id="declaration-proof" type="file" accept=".pdf,.jpg,.jpeg,.png" onChange={(event) => setDeclarationFile(event.target.files?.[0] ?? null)} required />
          </Field>
          <div className="rounded-xl bg-slate-50 p-3 text-xs leading-5 text-slate-600">
            O total do ciclo é calculado a partir dos rendimentos aprovados entre as datas indicadas, num período de {summary.settings.period_days} dias. A taxa de {summary.settings.fee_pct}% é calculada sobre esse total.
          </div>
        </form>
      </Modal>
    </Shell>
  );
}
