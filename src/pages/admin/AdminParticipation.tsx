import { useEffect, useState, type FormEvent } from 'react';
import { BadgeCheck, CreditCard, Pencil, Plus, RotateCcw, Settings2 } from 'lucide-react';
import type {
  AdminParticipationRow,
  DeclarationSettings,
  ParticipationPlan,
  StoreVaultSettings,
} from '../../types';
import type { ParticipationPlanPayload } from '../../lib/backend';
import { api } from '../../lib/api';
import { useToast } from '../../lib/toast';
import { formatMoney } from '../../lib/format';
import {
  DECLARATION_UI_STATUS,
  PARTICIPATION_PURCHASE_STATUS,
} from '../../lib/participation';
import { Shell } from '../../components/Shell';
import {
  Alert,
  Badge,
  Button,
  Card,
  Field,
  Modal,
  PageHeader,
  Select,
  Spinner,
  Stat,
  TextArea,
  TextInput,
} from '../../components/ui';

type Tab = 'summary' | 'plans' | 'settings';
type ReviewTarget =
  | { kind: 'purchase'; row: AdminParticipationRow }
  | { kind: 'declaration'; row: AdminParticipationRow };

const EMPTY_PLAN: ParticipationPlanPayload = {
  code: '',
  name: '',
  description: '',
  price_usd: 100,
  participation_pct: 10,
  declaration_threshold_pct: 420,
  declaration_fee_pct: 15,
  declaration_bonus_pct: 18,
  ad_limit: 10,
  daily_start_cap: 100,
  duration_days: 365,
  terms_version: new Date().toISOString().slice(0, 10),
  is_active: true,
  sort_order: 1,
};

export function AdminParticipation() {
  const { push } = useToast();
  const [tab, setTab] = useState<Tab>('summary');
  const [rows, setRows] = useState<AdminParticipationRow[] | null>(null);
  const [plans, setPlans] = useState<ParticipationPlan[] | null>(null);
  const [settings, setSettings] = useState<DeclarationSettings | null>(null);
  const [vaultSettings, setVaultSettings] = useState<StoreVaultSettings | null>(null);
  const [error, setError] = useState('');
  const [review, setReview] = useState<ReviewTarget | null>(null);
  const [decision, setDecision] = useState<'confirmed' | 'rejected'>('confirmed');
  const [reviewReason, setReviewReason] = useState('');
  const [reviewError, setReviewError] = useState('');
  const [reviewSaving, setReviewSaving] = useState(false);
  const [returnRow, setReturnRow] = useState<AdminParticipationRow | null>(null);
  const [returnAmount, setReturnAmount] = useState('');
  const [returnDescription, setReturnDescription] = useState('');
  const [returnError, setReturnError] = useState('');
  const [returnSaving, setReturnSaving] = useState(false);
  const [planOpen, setPlanOpen] = useState(false);
  const [planForm, setPlanForm] = useState<ParticipationPlanPayload>({ ...EMPTY_PLAN });
  const [planError, setPlanError] = useState('');
  const [planSaving, setPlanSaving] = useState(false);
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [vaultSaving, setVaultSaving] = useState(false);
  const [expiring, setExpiring] = useState(false);

  async function reload() {
    const [nextRows, nextPlans, nextSettings, nextVaultSettings] = await Promise.all([
      api.adminParticipationOverview(),
      api.adminParticipationPlans(),
      api.adminDeclarationSettings(),
      api.adminStoreVaultSettings(),
    ]);
    setRows(nextRows);
    setPlans(nextPlans);
    setSettings(nextSettings);
    setVaultSettings(nextVaultSettings);
  }

  useEffect(() => {
    reload().catch((err) => setError(err instanceof Error ? err.message : 'Não foi possível carregar a participação.'));
  }, []);

  function openPlan(plan?: ParticipationPlan) {
    setPlanForm(
      plan
        ? {
            id: plan.id,
            code: plan.code,
            name: plan.name,
            description: plan.description,
            price_usd: plan.price_usd,
            participation_pct: plan.participation_pct,
            declaration_threshold_pct: plan.declaration_threshold_pct,
            declaration_fee_pct: plan.declaration_fee_pct,
            declaration_bonus_pct: plan.declaration_bonus_pct,
            ad_limit: plan.ad_limit,
            daily_start_cap: plan.daily_start_cap,
            duration_days: plan.duration_days,
            terms_version: plan.terms_version,
            is_active: plan.is_active,
            sort_order: plan.sort_order,
          }
        : { ...EMPTY_PLAN, terms_version: new Date().toISOString().slice(0, 10) },
    );
    setPlanError('');
    setPlanOpen(true);
  }

  async function savePlan(event: FormEvent) {
    event.preventDefault();
    setPlanError('');
    setPlanSaving(true);
    try {
      await api.saveParticipationPlan({
        ...planForm,
        price_usd: Number(planForm.price_usd),
        participation_pct: Number(planForm.participation_pct),
        declaration_threshold_pct: Number(planForm.declaration_threshold_pct),
        declaration_fee_pct: Number(planForm.declaration_fee_pct),
        declaration_bonus_pct: Number(planForm.declaration_bonus_pct),
        ad_limit: Number(planForm.ad_limit),
        daily_start_cap: Number(planForm.daily_start_cap),
        duration_days: Number(planForm.duration_days),
        sort_order: Number(planForm.sort_order),
      });
      push(planForm.id ? 'Plano atualizado.' : 'Plano criado.', 'success');
      setPlanOpen(false);
      await reload();
    } catch (err) {
      setPlanError(err instanceof Error ? err.message : 'Não foi possível guardar o plano.');
    } finally {
      setPlanSaving(false);
    }
  }

  function openReview(target: ReviewTarget) {
    setReview(target);
    setDecision('confirmed');
    setReviewReason('');
    setReviewError('');
  }

  async function saveReview() {
    if (!review) return;
    setReviewError('');
    setReviewSaving(true);
    try {
      if (review.kind === 'purchase') {
        const paymentId = review.row.purchase_payment?.id;
        if (!paymentId) throw new Error('Pagamento da compra não encontrado.');
        await api.reviewParticipationPayment(paymentId, decision, reviewReason);
        push(decision === 'confirmed' ? 'Pagamento da participação confirmado.' : 'Pagamento da participação rejeitado.', 'success');
      } else {
        const declarationId = review.row.latest_declaration?.id;
        if (!declarationId) throw new Error('Declaração não encontrada.');
        await api.reviewDeclarationPayment(declarationId, decision, reviewReason);
        push(decision === 'confirmed' ? 'Declaração confirmada e selo emitido.' : 'Declaração rejeitada.', 'success');
      }
      setReview(null);
      await reload();
    } catch (err) {
      setReviewError(err instanceof Error ? err.message : 'Não foi possível guardar a decisão.');
    } finally {
      setReviewSaving(false);
    }
  }

  function openReturn(row: AdminParticipationRow) {
    setReturnRow(row);
    setReturnAmount('');
    setReturnDescription('');
    setReturnError('');
  }

  async function saveReturn(event: FormEvent) {
    event.preventDefault();
    if (!returnRow) return;
    setReturnError('');
    setReturnSaving(true);
    try {
      await api.creditParticipationReturn(
        returnRow.purchase_id,
        Number(returnAmount),
        returnDescription,
        `participation-return:${returnRow.purchase_id}:${Date.now()}`,
      );
      push('Retorno creditado na carteira do participante.', 'success');
      setReturnRow(null);
      await reload();
    } catch (err) {
      setReturnError(err instanceof Error ? err.message : 'Não foi possível creditar o retorno.');
    } finally {
      setReturnSaving(false);
    }
  }

  async function saveSettings(event: FormEvent) {
    event.preventDefault();
    if (!settings) return;
    setSettingsSaving(true);
    setError('');
    try {
      await api.updateDeclarationSettings({
        participation_enabled: settings.participation_enabled,
        declaration_enabled: settings.declaration_enabled,
        participation_requires_kyc: settings.participation_requires_kyc,
        declaration_threshold_pct: Number(settings.declaration_threshold_pct),
        declaration_fee_pct: Number(settings.declaration_fee_pct),
        declaration_bonus_pct: Number(settings.declaration_bonus_pct),
        declaration_near_limit_pct: Number(settings.declaration_near_limit_pct),
        declaration_period_days: Number(settings.declaration_period_days),
      });
      push('Configuração de participação atualizada.', 'success');
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível guardar a configuração.');
    } finally {
      setSettingsSaving(false);
    }
  }

  async function saveVaultSettings(event: FormEvent) {
    event.preventDefault();
    if (!vaultSettings) return;
    setVaultSaving(true);
    setError('');
    try {
      const next = await api.updateStoreVaultSettings({
        declaration_pct: Number(vaultSettings.declaration_pct),
        clients_pct: Number(vaultSettings.clients_pct),
        profit_pct: Number(vaultSettings.profit_pct),
        return_multiplier: Number(vaultSettings.return_multiplier),
        free_ad_fee_usd: Number(vaultSettings.free_ad_fee_usd),
      });
      setVaultSettings(next);
      push('Cofres da loja atualizados.', 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível guardar os cofres.');
    } finally {
      setVaultSaving(false);
    }
  }

  async function expireBenefits() {
    setExpiring(true);
    setError('');
    try {
      const count = await api.expireDeclarationBenefits();
      push(count > 0 ? `${count} bónus expirado(s).` : 'Não há bónus vencidos.', 'success');
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível expirar os bónus.');
    } finally {
      setExpiring(false);
    }
  }

  if (!rows || !plans || !settings || !vaultSettings) {
    return (
      <Shell>
        {error ? <Alert tone="danger">{error}</Alert> : <Spinner />}
      </Shell>
    );
  }

  const pendingPurchases = rows.filter((row) => row.purchase_payment?.status === 'submitted');
  const pendingDeclarations = rows.filter(
    (row) => row.latest_declaration?.status === 'payment_pending' && row.latest_payment?.status === 'submitted',
  );
  const active = rows.filter((row) => row.status === 'active');
  const required = rows.filter((row) => row.declaration_status === 'required');

  return (
    <Shell>
      <PageHeader
        eyebrow="Gestão financeira"
        title="Participação e declarações"
        description="Planos, pagamentos, retornos, obrigações de declaração, selos e bónus de anúncios."
        actions={
          <Button variant="secondary" onClick={expireBenefits} loading={expiring}>
            <RotateCcw className="h-4 w-4" /> Expirar bónus vencidos
          </Button>
        }
      />

      {error && <div className="mt-5"><Alert tone="danger">{error}</Alert></div>}

      <div className="mt-5 flex flex-wrap gap-2">
        {([
          ['summary', 'Resumo e pagamentos'],
          ['plans', 'Planos'],
          ['settings', 'Configurações'],
        ] as [Tab, string][]).map(([value, label]) => (
          <Button key={value} variant={tab === value ? 'primary' : 'ghost'} size="sm" onClick={() => setTab(value)}>
            {label}
          </Button>
        ))}
      </div>

      {tab === 'summary' && (
        <>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Stat label="Participações" value={rows.length} hint={`${active.length} ativa(s)`} />
            <Stat label="Pagamentos por rever" value={pendingPurchases.length} hint="Comprovativos de compra" />
            <Stat label="Declarações por rever" value={pendingDeclarations.length} hint="Taxa de 15% ou valor do plano" />
            <Stat label="Declarações obrigatórias" value={required.length} hint="Acumulado no limite" />
          </div>

          <Card className="mt-6 p-5 sm:p-6">
            <h2 className="text-lg font-semibold text-navy-900">Participações</h2>
            <p className="mt-1 text-sm text-slate-600">Confirme pagamentos, credite retornos e reveja declarações.</p>
            {rows.length === 0 ? (
              <p className="mt-4 text-sm text-slate-600">Ainda não existem participações.</p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="py-2 pr-4">Participante</th>
                      <th className="py-2 pr-4">Plano</th>
                      <th className="py-2 pr-4">Retorno</th>
                      <th className="py-2 pr-4">Limite</th>
                      <th className="py-2 pr-4">Declaração</th>
                      <th className="py-2 pr-4">Pagamento</th>
                      <th className="py-2">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rows.map((row) => {
                      const purchaseStatus = PARTICIPATION_PURCHASE_STATUS[row.status];
                      const declarationStatus = DECLARATION_UI_STATUS[row.declaration_status];
                      return (
                        <tr key={row.purchase_id}>
                          <td className="py-3 pr-4">
                            <p className="font-medium text-navy-900">{row.user_name || '—'}</p>
                            <p className="text-xs text-slate-500">{row.user_email}</p>
                          </td>
                          <td className="py-3 pr-4">
                            <p>{row.plan_name}</p>
                            <p className="text-xs text-slate-500">{row.plan_code} · {formatMoney(row.amount_local, row.currency)}</p>
                          </td>
                          <td className="py-3 pr-4">
                            <p>{formatMoney(row.return_accrued, row.currency)}</p>
                            <p className="text-xs text-slate-500">{row.percent_achieved.toFixed(2)}%</p>
                          </td>
                          <td className="py-3 pr-4">{formatMoney(row.threshold_amount, row.currency)}</td>
                          <td className="py-3 pr-4">
                            <Badge label={declarationStatus.label} tone={declarationStatus.tone} />
                          </td>
                          <td className="py-3 pr-4">
                            <Badge label={purchaseStatus.label} tone={purchaseStatus.tone} />
                            {row.purchase_payment && (
                              <p className="mt-1 text-xs text-slate-500">Compra: {row.purchase_payment.status}</p>
                            )}
                            {row.latest_payment && (
                              <p className="text-xs text-slate-500">Declaração: {row.latest_payment.status}</p>
                            )}
                          </td>
                          <td className="py-3">
                            <div className="flex flex-wrap gap-2">
                              {row.purchase_payment?.status === 'submitted' && (
                                <Button size="sm" onClick={() => openReview({ kind: 'purchase', row })}>
                                  <CreditCard className="h-3.5 w-3.5" /> Compra
                                </Button>
                              )}
                              {row.latest_declaration?.status === 'payment_pending' && row.latest_payment?.status === 'submitted' && (
                                <Button size="sm" onClick={() => openReview({ kind: 'declaration', row })}>
                                  <BadgeCheck className="h-3.5 w-3.5" /> Declaração
                                </Button>
                              )}
                              {row.status === 'active' && (
                                <Button size="sm" variant="secondary" onClick={() => openReturn(row)}>
                                  + Retorno
                                </Button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}

      {tab === 'plans' && (
        <Card className="mt-6 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-navy-900">Planos de participação</h2>
              <p className="mt-1 text-sm text-slate-600">Produto separado da assinatura de loja e dos pacotes de anúncios.</p>
            </div>
            <Button onClick={() => openPlan()}><Plus className="h-4 w-4" /> Novo plano</Button>
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="py-2 pr-4">Plano</th>
                  <th className="py-2 pr-4">Preço</th>
                  <th className="py-2 pr-4">Limite</th>
                  <th className="py-2 pr-4">Taxa</th>
                  <th className="py-2 pr-4">Bónus</th>
                  <th className="py-2 pr-4">Estado</th>
                  <th className="py-2">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {plans.map((plan) => (
                  <tr key={plan.id}>
                    <td className="py-3 pr-4">
                      <p className="font-medium text-navy-900">{plan.name}</p>
                      <p className="text-xs text-slate-500">{plan.code}</p>
                    </td>
                    <td className="py-3 pr-4">{formatMoney(plan.price_usd, 'USD')}</td>
                    <td className="py-3 pr-4">{plan.declaration_threshold_pct}%</td>
                    <td className="py-3 pr-4">{plan.declaration_fee_pct}%</td>
                    <td className="py-3 pr-4">{plan.declaration_bonus_pct}%</td>
                    <td className="py-3 pr-4"><Badge label={plan.is_active ? 'Ativo' : 'Inativo'} tone={plan.is_active ? 'success' : 'neutral'} /></td>
                    <td className="py-3">
                      <Button size="sm" variant="secondary" onClick={() => openPlan(plan)}><Pencil className="h-3.5 w-3.5" /> Editar</Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === 'settings' && (
        <Card className="mt-6 p-5 sm:p-6">
          <div className="flex items-center gap-2">
            <Settings2 className="h-5 w-5 text-slate-500" />
            <h2 className="text-lg font-semibold text-navy-900">Configuração</h2>
          </div>
          <form className="mt-5 space-y-4" onSubmit={saveSettings}>
            <div className="grid gap-4 sm:grid-cols-3">
              <label className="flex items-center gap-2 rounded-xl border border-slate-200 p-3 text-sm">
                <input type="checkbox" checked={settings.participation_enabled} onChange={(event) => setSettings({ ...settings, participation_enabled: event.target.checked })} />
                Participação ativa
              </label>
              <label className="flex items-center gap-2 rounded-xl border border-slate-200 p-3 text-sm">
                <input type="checkbox" checked={settings.declaration_enabled} onChange={(event) => setSettings({ ...settings, declaration_enabled: event.target.checked })} />
                Declaração ativa
              </label>
              <label className="flex items-center gap-2 rounded-xl border border-slate-200 p-3 text-sm">
                <input type="checkbox" checked={settings.participation_requires_kyc} onChange={(event) => setSettings({ ...settings, participation_requires_kyc: event.target.checked })} />
                Exigir KYC
              </label>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Field label="Limite de referência (%)" htmlFor="settings-threshold">
                <TextInput id="settings-threshold" type="number" value={settings.declaration_threshold_pct} onChange={(event) => setSettings({ ...settings, declaration_threshold_pct: Number(event.target.value) })} />
              </Field>
              <Field label="Taxa (%)" htmlFor="settings-fee">
                <TextInput id="settings-fee" type="number" value={settings.declaration_fee_pct} onChange={(event) => setSettings({ ...settings, declaration_fee_pct: Number(event.target.value) })} />
              </Field>
              <Field label="Bónus (%)" htmlFor="settings-bonus">
                <TextInput id="settings-bonus" type="number" value={settings.declaration_bonus_pct} onChange={(event) => setSettings({ ...settings, declaration_bonus_pct: Number(event.target.value) })} />
              </Field>
              <Field label="Aviso (%)" htmlFor="settings-near">
                <TextInput id="settings-near" type="number" value={settings.declaration_near_limit_pct} onChange={(event) => setSettings({ ...settings, declaration_near_limit_pct: Number(event.target.value) })} />
              </Field>
            </div>
            <Field label="Período de declaração (dias)" htmlFor="settings-period">
              <TextInput id="settings-period" type="number" value={settings.declaration_period_days} onChange={(event) => setSettings({ ...settings, declaration_period_days: Number(event.target.value) })} />
            </Field>
            <Button type="submit" loading={settingsSaving}>Guardar configuração</Button>
          </form>
        </Card>
      )}

      {tab === 'settings' && (
        <Card className="mt-4 p-5 sm:p-6">
          <div className="flex items-center gap-2">
            <Settings2 className="h-5 w-5 text-slate-500" />
            <h2 className="text-lg font-semibold text-navy-900">Cofres da loja</h2>
          </div>
          <p className="mt-1 text-sm text-slate-600">A divisão de cada compra confirmada. Os três valores têm de somar 100%.</p>
          <form className="mt-5 space-y-4" onSubmit={saveVaultSettings}>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Field label="Declaração (%)" htmlFor="vault-declaration">
                <TextInput id="vault-declaration" type="number" step="0.01" value={vaultSettings.declaration_pct} onChange={(event) => setVaultSettings({ ...vaultSettings, declaration_pct: Number(event.target.value) })} />
              </Field>
              <Field label="Clientes (%)" htmlFor="vault-clients">
                <TextInput id="vault-clients" type="number" step="0.01" value={vaultSettings.clients_pct} onChange={(event) => setVaultSettings({ ...vaultSettings, clients_pct: Number(event.target.value) })} />
              </Field>
              <Field label="Lucro (%)" htmlFor="vault-profit">
                <TextInput id="vault-profit" type="number" step="0.01" value={vaultSettings.profit_pct} onChange={(event) => setVaultSettings({ ...vaultSettings, profit_pct: Number(event.target.value) })} />
              </Field>
              <Field label="Retorno-alvo (x)" htmlFor="vault-multiplier">
                <TextInput id="vault-multiplier" type="number" step="0.01" min="1" max="10" value={vaultSettings.return_multiplier} onChange={(event) => setVaultSettings({ ...vaultSettings, return_multiplier: Number(event.target.value) })} />
              </Field>
            </div>
            <Field label="Taxa de anúncio grátis (USD)" htmlFor="vault-free-ad">
              <TextInput id="vault-free-ad" type="number" step="0.01" min="0" value={vaultSettings.free_ad_fee_usd} onChange={(event) => setVaultSettings({ ...vaultSettings, free_ad_fee_usd: Number(event.target.value) })} />
            </Field>
            <Button type="submit" loading={vaultSaving}>Guardar cofres</Button>
          </form>
        </Card>
      )}

      <Modal
        open={Boolean(review)}
        onClose={() => setReview(null)}
        title={review?.kind === 'purchase' ? 'Rever pagamento da participação' : 'Rever declaração'}
        footer={
          <>
            <Button variant="ghost" onClick={() => setReview(null)}>Cancelar</Button>
            <Button onClick={saveReview} loading={reviewSaving}>Guardar decisão</Button>
          </>
        }
      >
        {reviewError && <Alert tone="danger">{reviewError}</Alert>}
        {review && (
          <div className="space-y-4">
            <div className="rounded-xl bg-slate-50 p-3 text-sm">
              <p className="font-medium text-navy-900">{review.row.user_name}</p>
              <p className="text-xs text-slate-500">{review.row.plan_name} · {formatMoney(review.row.amount_local, review.row.currency)}</p>
              {review.kind === 'declaration' && review.row.latest_declaration && (
                <p className="mt-2 text-xs text-slate-500">
                  Declaração: {formatMoney(review.row.latest_declaration.transactions_total, review.row.latest_declaration.currency)} · taxa {formatMoney(review.row.latest_declaration.fee_amount, review.row.latest_declaration.currency)}
                </p>
              )}
            </div>
            <Field label="Decisão" htmlFor="review-decision">
              <Select id="review-decision" value={decision} onChange={(event) => setDecision(event.target.value as 'confirmed' | 'rejected')}>
                <option value="confirmed">Confirmar</option>
                <option value="rejected">Rejeitar</option>
              </Select>
            </Field>
            <Field label="Motivo / nota" htmlFor="review-reason" hint={decision === 'rejected' ? 'Obrigatório para rejeitar.' : 'Opcional.'}>
              <TextArea id="review-reason" value={reviewReason} onChange={(event) => setReviewReason(event.target.value)} />
            </Field>
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(returnRow)}
        onClose={() => setReturnRow(null)}
        title="Creditar retorno de participação"
        footer={
          <>
            <Button variant="ghost" onClick={() => setReturnRow(null)}>Cancelar</Button>
            <Button type="submit" form="return-form" loading={returnSaving}>Creditar</Button>
          </>
        }
      >
        <form id="return-form" className="space-y-4" onSubmit={saveReturn}>
          {returnError && <Alert tone="danger">{returnError}</Alert>}
          {returnRow && (
            <div className="rounded-xl bg-slate-50 p-3 text-sm">
              <p className="font-medium text-navy-900">{returnRow.user_name}</p>
              <p className="text-xs text-slate-500">{returnRow.plan_name} · acumulado {formatMoney(returnRow.return_accrued, returnRow.currency)}</p>
            </div>
          )}
          <Field label="Valor do retorno" htmlFor="return-amount">
            <TextInput id="return-amount" type="number" step="0.01" value={returnAmount} onChange={(event) => setReturnAmount(event.target.value)} required />
          </Field>
          <Field label="Descrição" htmlFor="return-description">
            <TextArea id="return-description" value={returnDescription} onChange={(event) => setReturnDescription(event.target.value)} required />
          </Field>
        </form>
      </Modal>

      <Modal
        open={planOpen}
        onClose={() => setPlanOpen(false)}
        title={planForm.id ? 'Editar plano' : 'Novo plano'}
        footer={
          <>
            <Button variant="ghost" onClick={() => setPlanOpen(false)}>Cancelar</Button>
            <Button type="submit" form="plan-form" loading={planSaving}>Guardar plano</Button>
          </>
        }
      >
        <form id="plan-form" className="space-y-4" onSubmit={savePlan}>
          {planError && <Alert tone="danger">{planError}</Alert>}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Código" htmlFor="plan-code"><TextInput id="plan-code" value={planForm.code} onChange={(event) => setPlanForm({ ...planForm, code: event.target.value })} required /></Field>
            <Field label="Nome" htmlFor="plan-name"><TextInput id="plan-name" value={planForm.name} onChange={(event) => setPlanForm({ ...planForm, name: event.target.value })} required /></Field>
          </div>
          <Field label="Descrição" htmlFor="plan-description"><TextArea id="plan-description" value={planForm.description} onChange={(event) => setPlanForm({ ...planForm, description: event.target.value })} required /></Field>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Preço (USD)" htmlFor="plan-price"><TextInput id="plan-price" type="number" step="0.01" value={planForm.price_usd} onChange={(event) => setPlanForm({ ...planForm, price_usd: Number(event.target.value) })} /></Field>
            <Field label="Participação (%)" htmlFor="plan-participation"><TextInput id="plan-participation" type="number" step="0.01" value={planForm.participation_pct} onChange={(event) => setPlanForm({ ...planForm, participation_pct: Number(event.target.value) })} /></Field>
            <Field label="Limite (%)" htmlFor="plan-threshold"><TextInput id="plan-threshold" type="number" value={planForm.declaration_threshold_pct} onChange={(event) => setPlanForm({ ...planForm, declaration_threshold_pct: Number(event.target.value) })} /></Field>
            <Field label="Taxa (%)" htmlFor="plan-fee"><TextInput id="plan-fee" type="number" value={planForm.declaration_fee_pct} onChange={(event) => setPlanForm({ ...planForm, declaration_fee_pct: Number(event.target.value) })} /></Field>
            <Field label="Bónus (%)" htmlFor="plan-bonus"><TextInput id="plan-bonus" type="number" value={planForm.declaration_bonus_pct} onChange={(event) => setPlanForm({ ...planForm, declaration_bonus_pct: Number(event.target.value) })} /></Field>
            <Field label="Duração (dias)" htmlFor="plan-duration"><TextInput id="plan-duration" type="number" value={planForm.duration_days} onChange={(event) => setPlanForm({ ...planForm, duration_days: Number(event.target.value) })} /></Field>
            <Field label="Anúncios" htmlFor="plan-ads"><TextInput id="plan-ads" type="number" value={planForm.ad_limit} onChange={(event) => setPlanForm({ ...planForm, ad_limit: Number(event.target.value) })} /></Field>
            <Field label="Inícios/dia" htmlFor="plan-cap"><TextInput id="plan-cap" type="number" value={planForm.daily_start_cap} onChange={(event) => setPlanForm({ ...planForm, daily_start_cap: Number(event.target.value) })} /></Field>
            <Field label="Ordem" htmlFor="plan-order"><TextInput id="plan-order" type="number" value={planForm.sort_order} onChange={(event) => setPlanForm({ ...planForm, sort_order: Number(event.target.value) })} /></Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Versão dos termos" htmlFor="plan-terms"><TextInput id="plan-terms" value={planForm.terms_version} onChange={(event) => setPlanForm({ ...planForm, terms_version: event.target.value })} required /></Field>
            <label className="flex items-center gap-2 self-end rounded-xl border border-slate-200 p-3 text-sm">
              <input type="checkbox" checked={planForm.is_active} onChange={(event) => setPlanForm({ ...planForm, is_active: event.target.checked })} />
              Plano ativo
            </label>
          </div>
        </form>
      </Modal>
    </Shell>
  );
}
