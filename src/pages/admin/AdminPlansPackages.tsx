import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Package, Pencil, Plus, ShieldCheck } from 'lucide-react';
import type { AdPackage, CurrencyRate, RewardSettings, SubscriptionPlan } from '../../types';
import { api } from '../../lib/api';
import type { PackagePayload, PlanPayload } from '../../lib/backend';
import { CURRENCIES, DEFAULT_CURRENCY } from '../../lib/config';
import { formatMoney, formatUsd } from '../../lib/format';
import { calculatePackagePricing, type PackagePricingInput, type PackagePricingResult } from '../../lib/packagePricing';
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
  PageHeader,
  Select,
  Spinner,
  TextArea,
  TextInput,
} from '../../components/ui';

type Tab = 'plans' | 'packages' | 'rates';

const EMPTY_PLAN: PlanPayload & { features_text: string } = {
  code: '',
  name: '',
  description: '',
  price_usd: 25,
  period_months: 6,
  daily_start_cap: 50,
  ad_limit: 3,
  retention_pct: 50,
  priority: 0,
  max_stores: 1,
  features: [],
  features_text: '',
  is_active: true,
  is_featured: false,
};

const EMPTY_PACKAGE: PackagePayload & { price_text: string; reward_text: string } = {
  code: '',
  name: '',
  description: '',
  price_amount: 0,
  currency: DEFAULT_CURRENCY,
  total_views: 0,
  daily_views: 0,
  duration_days: 7,
  reward_per_view_usd: 0,
  price_text: '',
  reward_text: '',
  is_active: false,
  sort_order: 0,
};

export function AdminPlansPackages() {
  const { push } = useToast();
  const [searchParams] = useSearchParams();
  const [tab, setTab] = useState<Tab>(() => (searchParams.get('tab') === 'packages' ? 'packages' : 'plans'));
  const [plans, setPlans] = useState<SubscriptionPlan[] | null>(null);
  const [packages, setPackages] = useState<AdPackage[] | null>(null);
  const [rates, setRates] = useState<CurrencyRate[] | null>(null);
  const [rewardSettings, setRewardSettings] = useState<RewardSettings | null>(null);
  const [pricingAssistant, setPricingAssistant] = useState(true);
  const [marginPolicy, setMarginPolicy] = useState(true);
  const [rateDrafts, setRateDrafts] = useState<Record<string, string>>({});
  const [savingRate, setSavingRate] = useState<string | null>(null);
  const [rateError, setRateError] = useState('');
  const [planForm, setPlanForm] = useState({ ...EMPTY_PLAN });
  const [packageForm, setPackageForm] = useState({ ...EMPTY_PACKAGE });
  const [editingPlan, setEditingPlan] = useState<string | null>(null);
  const [editingPackage, setEditingPackage] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function reload() {
    const [planRows, packageRows, rateRows, rewardRow, marginEnforced] = await Promise.all([
      api.adminPlans(),
      api.adminPackages(),
      api.publicCurrencyRates(),
      api.rewardSettings().catch(() => null),
      api.packageMarginPolicy().catch(() => true),
    ]);
    setPlans(planRows);
    setPackages(packageRows);
    setRates(rateRows);
    setRewardSettings(rewardRow);
    setMarginPolicy(marginEnforced);
    setRateDrafts(Object.fromEntries(rateRows.map((row) => [row.currency, String(row.units_per_usd)])));
  }

  useEffect(() => {
    reload().catch(() => {
      setPlans([]);
      setPackages([]);
      setRates([]);
      setRewardSettings(null);
      setMarginPolicy(true);
    });
  }, []);

  async function toggleMarginPolicy() {
    const next = !marginPolicy;
    try {
      await api.setPackageMarginPolicy(next);
      setMarginPolicy(next);
      push(next ? 'Proteção de margem ativada.' : 'Proteção de margem desativada (auditado).', 'success');
    } catch (err) {
      push(err instanceof Error ? err.message : 'Não foi possível alterar a política de margem.', 'error');
    }
  }

  async function saveRate(currency: string) {
    const value = Number((rateDrafts[currency] ?? '').replace(',', '.'));
    setRateError('');
    if (!Number.isFinite(value) || value <= 0) {
      setRateError('Indique uma taxa positiva.');
      return;
    }
    setSavingRate(currency);
    try {
      await api.setCurrencyRate(currency, value);
      push(`Câmbio de ${currency} atualizado.`, 'success');
      await reload();
    } catch (err) {
      setRateError(err instanceof Error ? err.message : 'Não foi possível guardar o câmbio.');
    } finally {
      setSavingRate(null);
    }
  }

  function pricingFor(
    priceAmount: number,
    currency: string,
    totalViews: number,
    fallbackReward: number,
  ): PackagePricingResult {
    const rate = rates?.find((row) => row.currency === currency)?.units_per_usd ?? null;
    const input: PackagePricingInput = {
      priceAmount,
      unitsPerUsd: rate,
      totalViews,
      rewardPerViewUsd: rewardSettings ? rewardSettings.reward_per_complete_usd : fallbackReward,
      storeChargePerViewUsd: rewardSettings?.store_charge_per_complete_usd ?? 0,
      clientsVaultPct: rewardSettings?.store_vault_clients_pct ?? 60,
    };
    return calculatePackagePricing(input);
  }

  const packagePricing = useMemo(
    () =>
      pricingFor(
        Number(packageForm.price_text.replace(',', '.')) || 0,
        packageForm.currency,
        packageForm.total_views,
        Number(packageForm.reward_text.replace(',', '.')) || 0,
      ),
    [packageForm.price_text, packageForm.currency, packageForm.total_views, packageForm.reward_text, rates, rewardSettings],
  );

  function startPlan(plan?: SubscriptionPlan) {
    setEditingPlan(plan?.code ?? null);
    setPlanForm(
      plan
        ? { ...plan, features_text: plan.features.join(', ') }
        : { ...EMPTY_PLAN },
    );
    setError('');
    setOpen(true);
  }

  function startPackage(pack?: AdPackage) {
    setEditingPackage(pack?.id ?? null);
    setPackageForm(
      pack
        ? {
            ...pack,
            price_text: String(pack.price_amount),
            reward_text: String(pack.reward_per_view_usd),
          }
        : { ...EMPTY_PACKAGE },
    );
    setError('');
    setOpen(true);
  }

  async function savePlan(event: FormEvent) {
    event.preventDefault();
    setError('');
    setSaving(true);
    try {
      await api.savePlan({
        ...planForm,
        features: planForm.features_text
          .split(',')
          .map((item) => item.trim())
          .filter(Boolean),
      });
      push(editingPlan ? 'Plano atualizado.' : 'Plano criado.', 'success');
      setOpen(false);
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível guardar o plano.');
    } finally {
      setSaving(false);
    }
  }

  async function savePackage(event: FormEvent) {
    event.preventDefault();
    setError('');
    const priceAmount = Number(packageForm.price_text.replace(',', '.'));
    if (packageForm.is_active && marginPolicy && !packagePricing.safe) {
      setError(
        packagePricing.breakEvenPriceLocal === null
          ? 'Falta o câmbio desta moeda. Não é possível ativar o pacote sem câmbio.'
          : `Preço abaixo do mínimo seguro de ${formatMoney(
              packagePricing.breakEvenPriceLocal,
              packageForm.currency,
            )}. Para pacotes ativos, aumente o preço ou guarde o pacote como inativo.`,
      );
      return;
    }
    setSaving(true);
    try {
      await api.savePackage({
        ...packageForm,
        id: editingPackage ?? undefined,
        price_amount: priceAmount,
        reward_per_view_usd: rewardSettings?.reward_per_complete_usd
          ?? Number(packageForm.reward_text.replace(',', '.')),
        price_assistant: marginPolicy ? pricingAssistant : false,
      });
      push(editingPackage ? 'Pacote atualizado.' : 'Pacote criado.', 'success');
      setOpen(false);
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível guardar o pacote.');
    } finally {
      setSaving(false);
    }
  }

  if (!plans || !packages || !rates) {
    return (
      <Shell>
        <Spinner />
      </Shell>
    );
  }

  return (
    <Shell>
      <PageHeader
        eyebrow="Financeiro"
        title="Planos, pacotes e câmbios"
        description="O admin define os planos das lojas, o catálogo de pacotes e os câmbios usados nos preços."
        actions={
          tab === 'rates' ? undefined : (
            <Button onClick={() => (tab === 'plans' ? startPlan() : startPackage())}>
              <Plus className="h-4 w-4" /> {tab === 'plans' ? 'Novo plano' : 'Novo pacote'}
            </Button>
          )
        }
      />

      <div className="mt-5 inline-flex rounded-xl border border-line bg-white p-1">
        <button
          type="button"
          onClick={() => setTab('plans')}
          className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
            tab === 'plans' ? 'bg-navy-900 text-white' : 'text-slate-600 hover:text-navy-900'
          }`}
        >
          Planos de loja
        </button>
        <button
          type="button"
          onClick={() => setTab('packages')}
          className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
            tab === 'packages' ? 'bg-navy-900 text-white' : 'text-slate-600 hover:text-navy-900'
          }`}
        >
          Pacotes de anúncios
        </button>
        <button
          type="button"
          onClick={() => setTab('rates')}
          className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
            tab === 'rates' ? 'bg-navy-900 text-white' : 'text-slate-600 hover:text-navy-900'
          }`}
        >
          Câmbios
        </button>
      </div>

      {tab === 'packages' && (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-white p-4">
          <div>
            <p className="flex items-center gap-2 text-sm font-semibold text-navy-900">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              Assistente de preços
            </p>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-500">
              Ativo: calcula o preço mínimo que cobre recompensas e cobranças e avisa antes de guardar um pacote
              abaixo do custo. Desativado: esconde o cálculo e o aviso; a política de margem, se ativa, continua a
              impedir ativar um pacote abaixo do custo.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={pricingAssistant}
            aria-label="Assistente de preços"
            onClick={() => setPricingAssistant((value) => !value)}
            className={`inline-flex shrink-0 items-center gap-2 rounded-full border px-3 py-2 text-xs font-semibold transition ${
              pricingAssistant
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                : 'border-slate-200 bg-slate-50 text-slate-600'
            }`}
          >
            <span
              className={`relative h-5 w-9 rounded-full transition ${
                pricingAssistant ? 'bg-emerald-500' : 'bg-slate-300'
              }`}
            >
              <span
                className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition ${
                  pricingAssistant ? 'translate-x-4' : 'translate-x-0.5'
                }`}
              />
            </span>
            {pricingAssistant ? 'Ativo' : 'Desativado'}
          </button>
        </div>
      )}

      {tab === 'packages' && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-white p-4">
          <div>
            <p className="flex items-center gap-2 text-sm font-semibold text-navy-900">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              Política de margem dos pacotes
            </p>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-500">
              Ativa: o servidor impede ativar pacotes que não financiam a recompensa a partir dos 60% do cofre de clientes. Desativada: o admin pode
              ativar qualquer preço; a alteração fica registada na auditoria.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={marginPolicy}
            aria-label="Política de margem dos pacotes"
            onClick={() => void toggleMarginPolicy()}
            className={`inline-flex shrink-0 items-center gap-2 rounded-full border px-3 py-2 text-xs font-semibold transition ${
              marginPolicy
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                : 'border-amber-200 bg-amber-50 text-amber-700'
            }`}
          >
            <span
              className={`relative h-5 w-9 rounded-full transition ${
                marginPolicy ? 'bg-emerald-500' : 'bg-amber-500'
              }`}
            >
              <span
                className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition ${
                  marginPolicy ? 'translate-x-4' : 'translate-x-0.5'
                }`}
              />
            </span>
            {marginPolicy ? 'Ativa' : 'Desativada'}
          </button>
        </div>
      )}

      {tab === 'rates' ? (
        <Card className="mt-5 overflow-hidden">
          <div className="border-b border-line px-5 py-4">
            <h2 className="text-sm font-semibold text-navy-900">Câmbios publicados</h2>
            <p className="mt-1 text-xs text-slate-500">
              1 USD equivale ao valor indicado em cada moeda. Os preços da plataforma e os pedidos de adesão usam
              esta tabela.
            </p>
          </div>
          {rateError && (
            <div className="p-4">
              <Alert tone="danger">{rateError}</Alert>
            </div>
          )}
          <div className="max-h-[560px] divide-y divide-slate-100 overflow-y-auto">
            {rates.map((rate) => (
              <div key={rate.currency} className="flex flex-wrap items-center gap-3 px-5 py-3">
                <div className="w-16 font-mono text-sm font-semibold text-navy-900">{rate.currency}</div>
                <p className="text-xs text-slate-500">1 USD = {rate.units_per_usd}</p>
                <div className="ml-auto flex items-center gap-2">
                  <div className="w-32">
                    <TextInput
                      type="number"
                      min="0.000001"
                      step="any"
                      aria-label={`Câmbio de ${rate.currency}`}
                      value={rateDrafts[rate.currency] ?? ''}
                      onChange={(event) =>
                        setRateDrafts((current) => ({ ...current, [rate.currency]: event.target.value }))
                      }
                    />
                  </div>
                  <Button
                    size="sm"
                    loading={savingRate === rate.currency}
                    onClick={() => void saveRate(rate.currency)}
                  >
                    Guardar
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      ) : tab === 'plans' ? (
        plans.length === 0 ? (
          <div className="mt-6">
            <EmptyState
              title="Sem planos"
              description="Crie o primeiro plano de loja para definir preço, limites e retenção."
              action={<Button onClick={() => startPlan()}>Criar plano</Button>}
            />
          </div>
        ) : (
          <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {plans.map((plan) => (
              <Card key={plan.code} className="flex flex-col p-5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-navy-900">{plan.name}</p>
                    <p className="mt-1 font-mono text-[11px] text-slate-500">{plan.code}</p>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <Badge label={plan.is_active ? 'Ativo' : 'Oculto'} tone={plan.is_active ? 'success' : 'neutral'} />
                    {plan.is_featured && <Badge label="Destaque" tone="info" />}
                  </div>
                </div>
                <p className="mt-3 text-2xl font-extrabold text-navy-900">
                  {formatUsd(plan.price_usd)}
                  <span className="ml-1 text-xs font-normal text-slate-500">/ {plan.period_months} meses</span>
                </p>
                <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-slate-500">{plan.description || 'Sem descrição.'}</p>
                <dl className="mt-4 grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <dt className="text-slate-500">Anúncios</dt>
                    <dd className="font-semibold text-navy-900">{plan.ad_limit}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Inícios/dia</dt>
                    <dd className="font-semibold text-navy-900">{plan.daily_start_cap}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Retenção</dt>
                    <dd className="font-semibold text-navy-900">{plan.retention_pct}%</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Lojas</dt>
                    <dd className="font-semibold text-navy-900">{plan.max_stores}</dd>
                  </div>
                </dl>
                {plan.features.length > 0 && (
                  <ul className="mt-3 space-y-1 text-xs text-slate-600">
                    {plan.features.slice(0, 4).map((feature) => (
                      <li key={feature}>· {feature}</li>
                    ))}
                  </ul>
                )}
                <Button variant="secondary" size="sm" className="mt-auto pt-2" onClick={() => startPlan(plan)}>
                  <Pencil className="h-3.5 w-3.5" /> Editar
                </Button>
              </Card>
            ))}
          </div>
        )
      ) : packages.length === 0 ? (
        <div className="mt-6">
          <EmptyState
            title="Sem pacotes"
            description="Crie o primeiro pacote de anúncios para as lojas revenderem."
            action={<Button onClick={() => startPackage()}>Criar pacote</Button>}
          />
        </div>
      ) : (
        <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {packages.map((pack) => {
            const economics =
              pricingAssistant && rewardSettings
                ? pricingFor(pack.price_amount, pack.currency, pack.total_views, pack.reward_per_view_usd)
                : null;
            return (
              <Card key={pack.id} className="flex flex-col p-5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-navy-900">{pack.name}</p>
                    <p className="mt-1 font-mono text-[11px] text-slate-500">{pack.code}</p>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <Badge label={pack.is_active ? 'Ativo' : 'Rascunho'} tone={pack.is_active ? 'success' : 'neutral'} />
                    {economics && (
                      <Badge
                        label={economics.safe ? 'Preço seguro' : 'Abaixo do custo'}
                        tone={economics.safe ? 'success' : 'danger'}
                      />
                    )}
                  </div>
                </div>
                <p className="mt-3 text-2xl font-extrabold text-navy-900">{formatMoney(pack.price_amount, pack.currency)}</p>
                <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-slate-500">{pack.description || 'Sem descrição.'}</p>
                <dl className="mt-4 grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <dt className="text-slate-500">Duração</dt>
                    <dd className="font-semibold text-navy-900">{pack.duration_days} dias</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Visualizações</dt>
                    <dd className="font-semibold text-navy-900">
                      {pack.total_views || '—'}
                      {pack.daily_views ? ` · ${pack.daily_views}/dia` : ''}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Recompensa</dt>
                    <dd className="font-semibold text-navy-900">{formatUsd(pack.reward_per_view_usd)}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Ordem</dt>
                    <dd className="font-semibold text-navy-900">{pack.sort_order}</dd>
                  </div>
                </dl>
                <Button variant="secondary" size="sm" className="mt-auto pt-2" onClick={() => startPackage(pack)}>
                  <Pencil className="h-3.5 w-3.5" /> Editar
                </Button>
              </Card>
            );
          })}
        </div>
      )}

      <p className="mt-5 flex items-start gap-2 text-xs leading-relaxed text-slate-500">
        <Package className="mt-0.5 h-4 w-4 shrink-0" />
        Um pacote inativo não aparece para as lojas. Ativar um pacote permite que as lojas o incluam na sua oferta de
        revenda.
      </p>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={tab === 'plans' ? (editingPlan ? 'Editar plano' : 'Novo plano') : editingPackage ? 'Editar pacote' : 'Novo pacote'}
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" form={tab === 'plans' ? 'plan-form' : 'package-form'} loading={saving}>
              Guardar
            </Button>
          </>
        }
      >
        {error && <p className="mb-4 text-sm font-medium text-rose-700">{error}</p>}
        {tab === 'plans' ? (
          <form id="plan-form" className="space-y-4" onSubmit={savePlan}>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Código" htmlFor="plan-code">
                <TextInput
                  id="plan-code"
                  value={planForm.code}
                  disabled={Boolean(editingPlan)}
                  onChange={(event) => setPlanForm({ ...planForm, code: event.target.value })}
                  placeholder="loja_pro"
                />
              </Field>
              <Field label="Nome" htmlFor="plan-name">
                <TextInput
                  id="plan-name"
                  value={planForm.name}
                  onChange={(event) => setPlanForm({ ...planForm, name: event.target.value })}
                />
              </Field>
            </div>
            <Field label="Descrição" htmlFor="plan-description">
              <TextArea
                id="plan-description"
                value={planForm.description}
                onChange={(event) => setPlanForm({ ...planForm, description: event.target.value })}
              />
            </Field>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Preço base (USD)" htmlFor="plan-price">
                <TextInput
                  id="plan-price"
                  type="number"
                  min="0"
                  step="0.01"
                  value={planForm.price_usd}
                  onChange={(event) => setPlanForm({ ...planForm, price_usd: Number(event.target.value) })}
                />
              </Field>
              <Field label="Meses" htmlFor="plan-months">
                <TextInput
                  id="plan-months"
                  type="number"
                  min="1"
                  max="24"
                  value={planForm.period_months}
                  onChange={(event) => setPlanForm({ ...planForm, period_months: Number(event.target.value) })}
                />
              </Field>
              <Field label="Retenção (%)" htmlFor="plan-retention">
                <TextInput
                  id="plan-retention"
                  type="number"
                  min="0"
                  max="100"
                  step="0.01"
                  value={planForm.retention_pct}
                  onChange={(event) => setPlanForm({ ...planForm, retention_pct: Number(event.target.value) })}
                />
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Anúncios ativos" htmlFor="plan-ads">
                <TextInput
                  id="plan-ads"
                  type="number"
                  min="1"
                  value={planForm.ad_limit}
                  onChange={(event) => setPlanForm({ ...planForm, ad_limit: Number(event.target.value) })}
                />
              </Field>
              <Field label="Inícios por dia" htmlFor="plan-starts">
                <TextInput
                  id="plan-starts"
                  type="number"
                  min="1"
                  value={planForm.daily_start_cap}
                  onChange={(event) => setPlanForm({ ...planForm, daily_start_cap: Number(event.target.value) })}
                />
              </Field>
              <Field label="Máx. lojas" htmlFor="plan-stores">
                <TextInput
                  id="plan-stores"
                  type="number"
                  min="1"
                  value={planForm.max_stores}
                  onChange={(event) => setPlanForm({ ...planForm, max_stores: Number(event.target.value) })}
                />
              </Field>
            </div>
            <Field label="Privilégios" htmlFor="plan-features" hint="Separe por vírgulas.">
              <TextInput
                id="plan-features"
                value={planForm.features_text}
                onChange={(event) => setPlanForm({ ...planForm, features_text: event.target.value })}
                placeholder="3 anúncios, prioridade, relatórios"
              />
            </Field>
            <div className="flex flex-wrap gap-4 text-sm text-slate-700">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={planForm.is_active}
                  onChange={(event) => setPlanForm({ ...planForm, is_active: event.target.checked })}
                />
                Ativo
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={planForm.is_featured}
                  onChange={(event) => setPlanForm({ ...planForm, is_featured: event.target.checked })}
                />
                Destaque
              </label>
            </div>
          </form>
        ) : (
          <form id="package-form" className="space-y-4" onSubmit={savePackage}>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Código" htmlFor="package-code">
                <TextInput
                  id="package-code"
                  value={packageForm.code}
                  disabled={Boolean(editingPackage)}
                  onChange={(event) => setPackageForm({ ...packageForm, code: event.target.value })}
                  placeholder="starter"
                />
              </Field>
              <Field label="Nome" htmlFor="package-name">
                <TextInput
                  id="package-name"
                  value={packageForm.name}
                  onChange={(event) => setPackageForm({ ...packageForm, name: event.target.value })}
                />
              </Field>
            </div>
            <Field label="Descrição" htmlFor="package-description">
              <TextArea
                id="package-description"
                value={packageForm.description}
                onChange={(event) => setPackageForm({ ...packageForm, description: event.target.value })}
              />
            </Field>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Preço" htmlFor="package-price">
                <TextInput
                  id="package-price"
                  type="number"
                  min="0"
                  step="0.01"
                  value={packageForm.price_text}
                  onChange={(event) => setPackageForm({ ...packageForm, price_text: event.target.value })}
                />
              </Field>
              <Field label="Moeda" htmlFor="package-currency">
                <Select
                  id="package-currency"
                  value={packageForm.currency}
                  onChange={(event) => setPackageForm({ ...packageForm, currency: event.target.value })}
                >
                  {CURRENCIES.map((currency) => (
                    <option key={currency} value={currency}>
                      {currency}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Duração (dias)" htmlFor="package-days">
                <TextInput
                  id="package-days"
                  type="number"
                  min="1"
                  max="365"
                  value={packageForm.duration_days}
                  onChange={(event) => setPackageForm({ ...packageForm, duration_days: Number(event.target.value) })}
                />
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Total de visualizações" htmlFor="package-total">
                <TextInput
                  id="package-total"
                  type="number"
                  min="0"
                  value={packageForm.total_views}
                  onChange={(event) => setPackageForm({ ...packageForm, total_views: Number(event.target.value) })}
                />
              </Field>
              <Field label="Visualizações/dia" htmlFor="package-daily">
                <TextInput
                  id="package-daily"
                  type="number"
                  min="0"
                  value={packageForm.daily_views}
                  onChange={(event) => setPackageForm({ ...packageForm, daily_views: Number(event.target.value) })}
                />
              </Field>
              <Field
                label="Recompensa (USD)"
                htmlFor="package-reward"
                hint={rewardSettings ? 'Sincronizada com Distribuição.' : undefined}
              >
                <TextInput
                  id="package-reward"
                  type="number"
                  min="0"
                  step="0.0001"
                  value={rewardSettings ? String(rewardSettings.reward_per_complete_usd) : packageForm.reward_text}
                  readOnly={Boolean(rewardSettings)}
                  onChange={(event) => setPackageForm({ ...packageForm, reward_text: event.target.value })}
                />
              </Field>
            </div>

            {!pricingAssistant && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
                <span>Assistente oculto: o preço continua sujeito ao mínimo seguro para pacotes ativos.</span>
                <button
                  type="button"
                  onClick={() => setPricingAssistant(true)}
                  className="font-semibold text-navy-900 underline underline-offset-2"
                >
                  Ativar assistente
                </button>
              </div>
            )}

            {pricingAssistant && (
              <div className="rounded-2xl border border-line bg-slate-50 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="flex items-center gap-2 text-sm font-semibold text-navy-900">
                      <ShieldCheck className="h-4 w-4 text-emerald-600" />
                      Cálculo de segurança
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-slate-500">
                      Cenário base: revenda igual ao preço do pacote e comissão da loja de 0%. A recompensa efetiva é a
                      definida em Distribuição.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      disabled={packagePricing.recommendedPriceLocal === null}
                      onClick={() =>
                        setPackageForm((current) => ({
                          ...current,
                          price_text: String(packagePricing.recommendedPriceLocal),
                        }))
                      }
                    >
                      Usar preço recomendado
                    </Button>
                    <Button type="button" size="sm" variant="ghost" onClick={() => setPricingAssistant(false)}>
                      Ocultar assistente
                    </Button>
                  </div>
                </div>

                {!rewardSettings ? (
                  <div className="mt-3">
                    <Alert tone="warning">
                      Não foi possível ler a recompensa e a cobrança atuais. Guarde o pacote como inativo se ainda não tiver o câmbio.
                    </Alert>
                  </div>
                ) : (
                  <>
                    <dl className="mt-4 grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                      <div>
                        <dt className="text-slate-500">Mínimo seguro</dt>
                        <dd className="mt-0.5 font-semibold text-navy-900">
                          {packagePricing.breakEvenPriceLocal === null
                            ? 'Câmbio em falta'
                            : formatMoney(packagePricing.breakEvenPriceLocal, packageForm.currency)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-slate-500">Recomendado (+10%)</dt>
                        <dd className="mt-0.5 font-semibold text-navy-900">
                          {packagePricing.recommendedPriceLocal === null
                            ? '—'
                            : formatMoney(packagePricing.recommendedPriceLocal, packageForm.currency)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-slate-500">Custo de recompensas</dt>
                        <dd className="mt-0.5 font-semibold text-navy-900">{formatUsd(packagePricing.rewardCostUsd)}</dd>
                      </div>
                      <div>
                        <dt className="text-slate-500">Resultado estimado</dt>
                        <dd
                          className={`mt-0.5 font-semibold ${
                            packagePricing.safe ? 'text-emerald-700' : 'text-rose-700'
                          }`}
                        >
                          {packagePricing.netUsd === null ? '—' : formatUsd(packagePricing.netUsd)}
                        </dd>
                      </div>
                    </dl>
                    <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
                      Recompensa sincronizada com Distribuição: {formatUsd(rewardSettings.reward_per_complete_usd)} por
                      conclusão.
                    </p>
                    <div className="mt-3">
                      {packagePricing.safe ? (
                        <Alert tone="success">
                          O preço cobre a recompensa e a cobrança à loja. Margem estimada:{' '}
                          {packagePricing.marginPct === null ? '—' : `${packagePricing.marginPct}%`}.
                        </Alert>
                      ) : (
                        <Alert tone="danger">
                          Este preço não financia a recompensa a partir dos 60% do cofre de clientes. Use o preço recomendado, aumente o
                          preço ou guarde o pacote como inativo.
                        </Alert>
                      )}
                    </div>
                  </>
                )}
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Ordem" htmlFor="package-order">
                <TextInput
                  id="package-order"
                  type="number"
                  value={packageForm.sort_order}
                  onChange={(event) => setPackageForm({ ...packageForm, sort_order: Number(event.target.value) })}
                />
              </Field>
              <label className="flex items-end gap-2 pb-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={packageForm.is_active}
                  onChange={(event) => setPackageForm({ ...packageForm, is_active: event.target.checked })}
                />
                Ativo para revenda
              </label>
            </div>
          </form>
        )}
      </Modal>
    </Shell>
  );
}
