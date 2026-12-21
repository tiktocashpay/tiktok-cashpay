import { useEffect, useMemo, useState } from 'react';
import { Copy, ExternalLink, FileText, Link2, Plus, Sparkles, Trash2, Wallet } from 'lucide-react';
import type {
  AdImportResult,
  ExternalAdRequest,
  ExternalManagerData,
  ExternalPayoutMethod,
  ExternalPayoutMethodType,
} from '../../types';
import { api } from '../../lib/api';
import { DEFAULT_CURRENCY, publicUrl as siteUrl, supabaseConfig } from '../../lib/config';
import { formatDate, formatMoney } from '../../lib/format';
import { useMyStore } from '../../lib/useMyStore';
import { isProofPurged, proofStatusLabel } from '../../lib/proofs';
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

const METHOD_LABEL: Record<ExternalPayoutMethodType, string> = {
  bank_transfer: 'Transferência bancária',
  paypal: 'PayPal',
  redotpay: 'RedotPay',
  visa: 'Visa Direct',
};

const PAYMENT_TONE: Record<ExternalAdRequest['payment_status'], 'neutral' | 'warning' | 'success' | 'danger'> = {
  pending: 'neutral',
  declared: 'warning',
  confirmed: 'success',
  rejected: 'danger',
};

const PAYMENT_LABEL: Record<ExternalAdRequest['payment_status'], string> = {
  pending: 'Sem pagamento',
  declared: 'Aguarda confirmação',
  confirmed: 'Pagamento confirmado',
  rejected: 'Pagamento rejeitado',
};

const AD_LABEL: Record<ExternalAdRequest['ad_status'], string> = {
  pending: 'Em moderação',
  approved: 'Aprovado',
  rejected: 'Rejeitado',
};

type MethodForm = {
  id?: string;
  method: ExternalPayoutMethodType;
  label: string;
  account_holder: string;
  account_number: string;
  bank_name: string;
  country: string;
  currency: string;
  is_default: boolean;
};

function emptyMethod(country: string, currency: string): MethodForm {
  return {
    method: 'bank_transfer',
    label: '',
    account_holder: '',
    account_number: '',
    bank_name: '',
    country,
    currency,
    is_default: false,
  };
}

export function ExternalAdsManager() {
  const { store, loading } = useMyStore();
  const { push } = useToast();
  const [data, setData] = useState<ExternalManagerData | null>(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [methodForm, setMethodForm] = useState<MethodForm | null>(null);
  const [review, setReview] = useState<{ row: ExternalAdRequest; decision: 'confirmed' | 'rejected' } | null>(null);
  const [reason, setReason] = useState('');
  const [form, setForm] = useState({
    headline: '',
    description: '',
    benefits: '',
    price_amount: '',
    currency: DEFAULT_CURRENCY,
    payment_instructions: '',
    is_active: false,
  });
  const [importOpen, setImportOpen] = useState(false);
  const [importUrl, setImportUrl] = useState('');
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<AdImportResult | null>(null);
  const [importError, setImportError] = useState('');
  const aiImportEnabled = Boolean(supabaseConfig.url && supabaseConfig.key);
  const importData = importResult?.extracted;
  const hasImportData = Boolean(
    importData &&
      (importData.company_name ||
        importData.company_description ||
        importData.products_description ||
        importData.benefits.length),
  );

  async function reload(storeId = store?.id) {
    if (!storeId) return;
    const row = await api.myExternalAds(storeId);
    setData(row);
    if (row.settings) {
      setForm({
        headline: row.settings.headline,
        description: row.settings.description,
        benefits: row.settings.benefits.join('\n'),
        price_amount: String(row.settings.price_amount),
        currency: row.settings.currency,
        payment_instructions: row.settings.payment_instructions,
        is_active: row.settings.is_active,
      });
    } else if (row.store) {
      setForm((current) => ({
        ...current,
        headline: current.headline || 'Publicidade com alcance real',
        currency: current.currency || DEFAULT_CURRENCY,
      }));
    }
    return row;
  }

  useEffect(() => {
    if (!store) return;
    let active = true;
    reload(store.id)
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Não foi possível carregar o painel.');
      })
      .finally(() => undefined);
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store?.id]);

  const pending = useMemo(
    () => (data?.requests ?? []).filter((row) => row.payment_status === 'declared'),
    [data],
  );
  const overdue = useMemo(
    () =>
      (data?.requests ?? []).filter(
        (row) => row.payment_status !== 'rejected' && (row.overdue_payment || row.overdue_review),
      ),
    [data],
  );

  async function copyLink() {
    if (!data) return;
    const url = `${siteUrl}${data.link_path}`;
    try {
      await navigator.clipboard.writeText(url);
      push('Link copiado.', 'success');
    } catch {
      push('Não foi possível copiar. Selecione o link manualmente.', 'error');
    }
  }

  function openImport() {
    setImportUrl('');
    setImportResult(null);
    setImportError('');
    setImportOpen(true);
  }

  async function runImport() {
    setImportError('');
    setImportResult(null);
    if (!importUrl.trim()) {
      setImportError('Indique o URL da página da empresa.');
      return;
    }
    setImporting(true);
    try {
      const result = await api.importAdFromUrl(importUrl.trim());
      setImportResult(result);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Não foi possível analisar a página.');
    } finally {
      setImporting(false);
    }
  }

  function applyImport() {
    if (!importData) return;
    const description = [importData.company_description, importData.products_description]
      .filter(Boolean)
      .join('\n\n');
    setForm((current) => ({
      ...current,
      headline: importData.company_name || current.headline,
      description: description || current.description,
      benefits: importData.benefits.length ? importData.benefits.join('\n') : current.benefits,
    }));
    setImportOpen(false);
    push('Dados importados. Reveja e guarde a oferta.', 'success');
  }

  async function saveSettings() {
    if (!store) return;
    setError('');
    setSaving(true);
    try {
      await api.saveExternalManagerSettings({
        store_id: store.id,
        headline: form.headline,
        description: form.description,
        benefits: form.benefits.split('\n').map((row) => row.trim()).filter(Boolean),
        price_amount: Number(form.price_amount.replace(',', '.')) || 0,
        currency: form.currency,
        payment_instructions: form.payment_instructions,
        is_active: form.is_active,
      });
      await reload(store.id);
      push('Configuração do portal guardada.', 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível guardar a configuração.');
    } finally {
      setSaving(false);
    }
  }

  function startMethod(method?: ExternalPayoutMethod) {
    if (!data?.store) return;
    setMethodForm(
      method
        ? {
            id: method.id,
            method: method.method,
            label: method.label,
            account_holder: method.account_holder,
            account_number: method.account_number,
            bank_name: method.bank_name,
            country: method.country,
            currency: method.currency,
            is_default: method.is_default,
          }
        : emptyMethod(data.store.country, form.currency || DEFAULT_CURRENCY),
    );
  }

  async function saveMethod() {
    if (!store || !methodForm) return;
    setSaving(true);
    try {
      await api.saveExternalPayoutMethod({ ...methodForm, store_id: store.id });
      setMethodForm(null);
      await reload(store.id);
      push('Método de recebimento guardado.', 'success');
    } catch (err) {
      push(err instanceof Error ? err.message : 'Não foi possível guardar o método.', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function removeMethod(method: ExternalPayoutMethod) {
    if (!store) return;
    if (!window.confirm(`Remover ${method.label}?`)) return;
    try {
      await api.deleteExternalPayoutMethod(method.id);
      await reload(store.id);
      push('Método removido.', 'success');
    } catch (err) {
      push(err instanceof Error ? err.message : 'Não foi possível remover.', 'error');
    }
  }

  async function openProof(row: ExternalAdRequest) {
    if (!row.proof_path) return;
    if (isProofPurged(row.proof_path)) {
      push('Comprovativo eliminado após 3 dias por política de retenção. O histórico permanece disponível.', 'error');
      return;
    }
    try {
      const url = await api.externalAdProofUrl(row.proof_path);
      if (!url) {
        push('Pré-visualização disponível apenas com armazenamento configurado.', 'error');
        return;
      }
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      push(err instanceof Error ? err.message : 'Não foi possível abrir o comprovativo.', 'error');
    }
  }

  async function submitReview() {
    if (!review) return;
    setSaving(true);
    try {
      await api.managerReviewExternalPayment(review.row.id, review.decision, reason);
      setReview(null);
      setReason('');
      await reload(store?.id);
      push(
        review.decision === 'confirmed'
          ? 'Pagamento externo confirmado.'
          : 'Pagamento externo rejeitado. O anúncio foi pausado.',
        'success',
      );
    } catch (err) {
      push(err instanceof Error ? err.message : 'Não foi possível concluir.', 'error');
    } finally {
      setSaving(false);
    }
  }

  if (loading || (!data && !error)) {
    return (
      <Shell>
        <Spinner />
      </Shell>
    );
  }

  if (!store) {
    return (
      <Shell>
        <EmptyState title="Sem loja ativa" description="Precisa de uma loja ativa para gerir publicidade externa." />
      </Shell>
    );
  }

  if (error && !data) {
    return (
      <Shell>
        <Alert tone="danger">{error}</Alert>
      </Shell>
    );
  }

  if (!data?.available) {
    return (
      <Shell>
        <PageHeader
          eyebrow="Publicidade externa"
          title="Gestão de publicidade externa"
          description="Receba pedidos de empresas externas e acompanhe pagamentos e aprovações."
        />
        <div className="mt-6">
          <Alert tone="warning">
            {data?.reason ?? 'Este plano não inclui gestão de publicidade externa.'} A funcionalidade está disponível
            do Plano 2 em diante. Pode alterar o plano em <a className="font-semibold underline" href="/app/assinatura">Assinatura</a>.
          </Alert>
        </div>
      </Shell>
    );
  }

  const shareUrl = `${siteUrl}${data.link_path}`;

  return (
    <Shell>
      <PageHeader
        eyebrow="Publicidade externa"
        title="Gestão de publicidade externa"
        description="O seu link público recebe pedidos de empresas. Aprove pagamentos e acompanhe o tráfego dos anúncios."
      />

      {error && (
        <div className="mt-4">
          <Alert tone="danger">{error}</Alert>
        </div>
      )}
      {data.suspended && (
        <div className="mt-4">
          <Alert tone="danger">
            A conta está suspensa para publicidade externa. Contacte a administração para regularizar a situação.
          </Alert>
        </div>
      )}
      {form.is_active && data.methods.length === 0 && (
        <div className="mt-4">
          <Alert tone="warning">
            Adicione pelo menos um método de recebimento. Sem um método ativo, o portal público não aceita pedidos.
          </Alert>
        </div>
      )}
      {overdue.length > 0 && (
        <div className="mt-4">
          <Alert tone="warning">
            {overdue.length} pedido(s) com prazo ultrapassado. Confirme os pagamentos e acompanhe a moderação.
          </Alert>
        </div>
      )}

      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">O seu link de gestor</p>
          <div className="mt-2 flex flex-col gap-2 sm:flex-row">
            <div className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-line bg-slate-50 px-3 py-2 text-sm text-slate-700">
              <Link2 className="h-4 w-4 shrink-0 text-navy-700" />
              <span className="truncate">{shareUrl}</span>
            </div>
            <Button variant="secondary" onClick={copyLink}>
              <Copy className="h-4 w-4" /> Copiar
            </Button>
          </div>
          <p className="mt-2 text-xs text-slate-500">
            Divulgue este link nas redes sociais. Cada pedido fica identificado com o seu código de gestor.
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Anúncios externos</p>
          <p className="mt-2 text-3xl font-bold text-navy-900">
            {data.usage.used}
            <span className="text-base font-medium text-slate-500"> / {data.usage.limit}</span>
          </p>
          <p className="mt-1 text-sm text-slate-600">Limite do plano {data.plan?.name ?? ''}.</p>
        </Card>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Card className="p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-semibold text-navy-900">Oferta pública</h2>
              <p className="text-sm text-slate-600">É isto que a empresa vê antes de preencher o formulário.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {aiImportEnabled && (
                <Button size="sm" variant="secondary" onClick={openImport}>
                  <Sparkles className="h-4 w-4" /> Importar com IA
                </Button>
              )}
              <Badge label={form.is_active ? 'Ativa' : 'Inativa'} tone={form.is_active ? 'success' : 'neutral'} />
            </div>
          </div>
          <div className="mt-4 space-y-4">
            <Field label="Título" htmlFor="external-headline">
              <TextInput
                id="external-headline"
                value={form.headline}
                onChange={(event) => setForm({ ...form, headline: event.target.value })}
              />
            </Field>
            <Field label="Descrição" htmlFor="external-description">
              <TextArea
                id="external-description"
                rows={3}
                value={form.description}
                onChange={(event) => setForm({ ...form, description: event.target.value })}
              />
            </Field>
            <Field label="Benefícios" htmlFor="external-benefits" hint="Um benefício por linha.">
              <TextArea
                id="external-benefits"
                rows={4}
                value={form.benefits}
                onChange={(event) => setForm({ ...form, benefits: event.target.value })}
              />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Preço" htmlFor="external-price">
                <TextInput
                  id="external-price"
                  inputMode="decimal"
                  value={form.price_amount}
                  onChange={(event) => setForm({ ...form, price_amount: event.target.value })}
                />
              </Field>
              <Field label="Moeda" htmlFor="external-currency">
                <TextInput
                  id="external-currency"
                  maxLength={3}
                  value={form.currency}
                  onChange={(event) => setForm({ ...form, currency: event.target.value.toUpperCase() })}
                />
              </Field>
            </div>
            <Field label="Instruções de pagamento" htmlFor="external-instructions">
              <TextArea
                id="external-instructions"
                rows={3}
                value={form.payment_instructions}
                onChange={(event) => setForm({ ...form, payment_instructions: event.target.value })}
              />
            </Field>
            <label className="flex items-center gap-2 text-sm font-medium text-navy-900">
              <input
                type="checkbox"
                checked={form.is_active}
                onChange={(event) => setForm({ ...form, is_active: event.target.checked })}
              />
              Portal ativo para receber pedidos
            </label>
            <Button onClick={saveSettings} loading={saving}>
              Guardar oferta
            </Button>
          </div>
        </Card>

        <Card className="p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-semibold text-navy-900">Métodos de recebimento</h2>
              <p className="text-sm text-slate-600">A empresa escolhe um destes métodos ao pagar.</p>
            </div>
            <Button size="sm" onClick={() => startMethod()}>
              <Plus className="h-4 w-4" /> Adicionar
            </Button>
          </div>
          <div className="mt-4 space-y-3">
            {data.methods.length === 0 ? (
              <EmptyState
                title="Sem métodos"
                description="Adicione uma transferência bancária, PayPal, RedotPay ou Visa Direct."
              />
            ) : (
              data.methods.map((method) => (
                <div key={method.id} className="rounded-xl border border-line p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Wallet className="h-4 w-4 text-navy-700" />
                      <span className="font-semibold text-navy-900">{method.label}</span>
                      {method.is_default && <Badge label="Predefinido" tone="info" />}
                    </div>
                    <div className="flex gap-1">
                      <Button size="sm" variant="secondary" onClick={() => startMethod(method)}>
                        Editar
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => removeMethod(method)}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                  <p className="mt-1 text-sm text-slate-600">
                    {method.account_holder || 'Titular não indicado'} · {method.account_number}
                  </p>
                  <p className="text-xs text-slate-500">
                    {method.bank_name ? `${method.bank_name} · ` : ''}
                    {method.currency}
                  </p>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>

      <Card className="mt-6 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-5">
          <div>
            <h2 className="font-semibold text-navy-900">Pedidos recebidos</h2>
            <p className="text-sm text-slate-600">
              {pending.length} pagamento(s) por confirmar. O anúncio é publicado após aprovação da moderação.
            </p>
          </div>
        </div>
        {data.requests.length === 0 ? (
          <div className="p-5">
            <EmptyState title="Sem pedidos" description="Partilhe o seu link para começar a receber empresas." />
          </div>
        ) : (
          <div className="divide-y divide-line">
            {data.requests.map((row) => (
              <div key={row.id} className="grid gap-4 p-5 lg:grid-cols-[1.2fr_0.8fr_0.8fr]">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-navy-900">{row.company_name}</span>
                    <Badge label={PAYMENT_LABEL[row.payment_status]} tone={PAYMENT_TONE[row.payment_status]} />
                    <Badge
                      label={AD_LABEL[row.ad_status]}
                      tone={row.ad_status === 'approved' ? 'success' : row.ad_status === 'rejected' ? 'danger' : 'warning'}
                    />
                    {row.overdue_payment && <Badge label="Pagamento em atraso" tone="danger" />}
                  </div>
                  <p className="mt-1 text-sm text-slate-600">{row.products_description}</p>
                  <p className="mt-1 text-xs text-slate-500">
                    {row.code} · {row.contact_name} · {row.contact_email} · {row.location}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <a
                      href={row.video_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-navy-800 underline"
                    >
                      <ExternalLink className="h-3.5 w-3.5" /> Ver anúncio
                    </a>
                    {row.proof_path && !isProofPurged(row.proof_path) ? (
                      <button
                        type="button"
                        onClick={() => openProof(row)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-navy-800 underline"
                      >
                        <FileText className="h-3.5 w-3.5" /> Comprovativo
                      </button>
                    ) : row.proof_path ? (
                      <span className="text-xs text-slate-500">{proofStatusLabel(row.proof_path)}</span>
                    ) : null}
                    {row.ad_id && (
                      <a
                        href={`/anuncio/${row.ad_id}`}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-navy-800 underline"
                      >
                        Abrir anúncio
                      </a>
                    )}
                  </div>
                </div>
                <div className="text-sm">
                  <p className="font-semibold text-navy-900">{formatMoney(row.amount, row.currency)}</p>
                  <p className="text-slate-600">{row.payment_reference ?? 'Sem referência'}</p>
                  <p className="text-xs text-slate-500">
                    {row.paid_on ? `Pago em ${formatDate(row.paid_on)}` : 'Pagamento não declarado'}
                  </p>
                  {row.payment_confirm_due_at && (
                    <p className="text-xs text-slate-500">Confirmar até {formatDate(row.payment_confirm_due_at)}</p>
                  )}
                </div>
                <div className="flex flex-col gap-2">
                  {row.payment_status === 'declared' ? (
                    <>
                      <Button
                        size="sm"
                        onClick={() => {
                          setReason('');
                          setReview({ row, decision: 'confirmed' });
                        }}
                      >
                        Confirmar pagamento
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setReason('');
                          setReview({ row, decision: 'rejected' });
                        }}
                      >
                        Rejeitar
                      </Button>
                    </>
                  ) : (
                    <p className="text-xs text-slate-500">
                      {row.payment_status === 'confirmed'
                        ? `Confirmado em ${row.manager_confirmed_at ? formatDate(row.manager_confirmed_at) : '—'}`
                        : row.manager_rejection_reason ?? 'Aguardando pagamento'}
                    </p>
                  )}
                  {row.admin_rejection_reason && (
                    <p className="text-xs text-rose-700">Moderação: {row.admin_rejection_reason}</p>
                  )}
                  <p className="text-xs text-slate-500">
                    Tráfego: {row.metrics.impressions} impressões · {row.metrics.starts} inícios
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Modal
        open={Boolean(methodForm)}
        onClose={() => setMethodForm(null)}
        title={methodForm?.id ? 'Editar método' : 'Adicionar método'}
      >
        {methodForm && (
          <div className="space-y-4">
            <Field label="Método" htmlFor="method-type">
              <Select
                id="method-type"
                value={methodForm.method}
                onChange={(event) =>
                  setMethodForm({ ...methodForm, method: event.target.value as ExternalPayoutMethodType })
                }
              >
                {Object.entries(METHOD_LABEL).map(([value, label]) => (
                  <option key={value} value={value} disabled={value === 'redotpay' && !data.plan?.external_redotpay}>
                    {label}
                    {value === 'redotpay' && !data.plan?.external_redotpay ? ' (último plano)' : ''}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Nome do método" htmlFor="method-label" hint="Opcional.">
              <TextInput
                id="method-label"
                value={methodForm.label}
                onChange={(event) => setMethodForm({ ...methodForm, label: event.target.value })}
              />
            </Field>
            <Field label="Titular" htmlFor="method-holder">
              <TextInput
                id="method-holder"
                value={methodForm.account_holder}
                onChange={(event) => setMethodForm({ ...methodForm, account_holder: event.target.value })}
              />
            </Field>
            <Field
              label={methodForm.method === 'paypal' ? 'Email PayPal' : methodForm.method === 'visa' ? 'Identificador Visa Direct' : 'Conta / identificador'}
              htmlFor="method-account"
              hint={methodForm.method === 'visa' ? 'Não introduza o número completo do cartão.' : undefined}
            >
              <TextInput
                id="method-account"
                value={methodForm.account_number}
                onChange={(event) => setMethodForm({ ...methodForm, account_number: event.target.value })}
              />
            </Field>
            {methodForm.method === 'bank_transfer' && (
              <Field label="Banco" htmlFor="method-bank">
                <TextInput
                  id="method-bank"
                  value={methodForm.bank_name}
                  onChange={(event) => setMethodForm({ ...methodForm, bank_name: event.target.value })}
                />
              </Field>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="País" htmlFor="method-country">
                <TextInput
                  id="method-country"
                  value={methodForm.country}
                  onChange={(event) => setMethodForm({ ...methodForm, country: event.target.value })}
                />
              </Field>
              <Field label="Moeda" htmlFor="method-currency">
                <TextInput
                  id="method-currency"
                  maxLength={3}
                  value={methodForm.currency}
                  onChange={(event) => setMethodForm({ ...methodForm, currency: event.target.value.toUpperCase() })}
                />
              </Field>
            </div>
            <label className="flex items-center gap-2 text-sm font-medium text-navy-900">
              <input
                type="checkbox"
                checked={methodForm.is_default}
                onChange={(event) => setMethodForm({ ...methodForm, is_default: event.target.checked })}
              />
              Método predefinido
            </label>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setMethodForm(null)}>
                Cancelar
              </Button>
              <Button onClick={saveMethod} loading={saving}>
                Guardar
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={importOpen}
        onClose={() => {
          if (!importing) setImportOpen(false);
        }}
        title="Importar dados com IA"
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            Cole o URL do site da empresa. A IA lê a página e propõe título, descrição e benefícios. Confirme sempre
            os dados antes de guardar.
          </p>
          <Field label="URL da página" htmlFor="import-url" hint="Página pública com informação sobre a empresa.">
            <TextInput
              id="import-url"
              type="url"
              placeholder="https://..."
              value={importUrl}
              onChange={(event) => setImportUrl(event.target.value)}
              disabled={importing}
            />
          </Field>
          {importError && <Alert tone="danger">{importError}</Alert>}
          {importResult && (
            <div className="rounded-xl border border-line bg-slate-50 p-4 text-sm">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Pré-visualização</p>
              <p className="mt-1 font-semibold text-navy-900">
                {importResult.extracted.company_name || 'Sem nome identificado'}
              </p>
              {importResult.extracted.company_description && (
                <p className="mt-1 text-slate-600">{importResult.extracted.company_description}</p>
              )}
              {importResult.extracted.products_description && (
                <p className="mt-2 text-slate-600">{importResult.extracted.products_description}</p>
              )}
              {importResult.extracted.benefits.length > 0 && (
                <ul className="mt-2 list-disc space-y-1 pl-5 text-slate-600">
                  {importResult.extracted.benefits.map((benefit) => (
                    <li key={benefit}>{benefit}</li>
                  ))}
                </ul>
              )}
              {importResult.extracted.location && (
                <p className="mt-2 text-xs text-slate-500">Localização: {importResult.extracted.location}</p>
              )}
              {importResult.extracted.risk_flags.length > 0 && (
                <p className="mt-2 text-xs font-semibold text-amber-700">
                  Sinais a rever: {importResult.extracted.risk_flags.join(', ')}
                </p>
              )}
              {!hasImportData && (
                <p className="mt-2 text-xs font-semibold text-amber-700">
                  A IA não encontrou dados suficientes. Tente outro URL ou preencha manualmente.
                </p>
              )}
            </div>
          )}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setImportOpen(false)} disabled={importing}>
              Cancelar
            </Button>
            {importResult ? (
              <Button onClick={applyImport} disabled={!hasImportData}>
                Usar estes dados
              </Button>
            ) : (
              <Button onClick={runImport} loading={importing}>
                Analisar página
              </Button>
            )}
          </div>
        </div>
      </Modal>

      <Modal
        open={Boolean(review)}
        onClose={() => setReview(null)}
        title={review?.decision === 'confirmed' ? 'Confirmar pagamento' : 'Rejeitar pagamento'}
      >
        {review && (
          <div className="space-y-4">
            <p className="text-sm text-slate-600">
              {review.decision === 'confirmed'
                ? `Confirma que recebeu ${formatMoney(review.row.amount, review.row.currency)} de ${review.row.company_name}?`
                : 'O anúncio será pausado e a empresa ficará com o pagamento rejeitado.'}
            </p>
            <Field label="Motivo / observação" htmlFor="review-reason">
              <TextArea
                id="review-reason"
                rows={3}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
              />
            </Field>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setReview(null)}>
                Cancelar
              </Button>
              <Button onClick={submitReview} loading={saving} variant={review.decision === 'rejected' ? 'danger' : 'primary'}>
                Confirmar
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </Shell>
  );
}
