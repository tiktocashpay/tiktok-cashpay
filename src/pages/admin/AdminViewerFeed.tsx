import { useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, ExternalLink, Pencil, Plus, RotateCcw, XCircle } from 'lucide-react';
import type {
  PaidFeedSettings,
  ViewerPackage,
  ViewerPackageAdminPurchase,
  ViewerPackageInput,
} from '../../types';
import { api } from '../../lib/api';
import { formatDateTime, formatMoney } from '../../lib/format';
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
  Spinner,
  TextArea,
  TextInput,
} from '../../components/ui';

const EMPTY_PACKAGE: ViewerPackageInput = {
  code: '',
  name: '',
  description: '',
  price_amount: 500,
  currency: 'AOA',
  duration_days: 7,
  daily_paid_views: 10,
  reward_mode: 'cash',
  is_active: true,
  sort_order: 0,
};

function statusBadge(status: ViewerPackageAdminPurchase['status']) {
  if (status === 'active') return { tone: 'success' as const, label: 'Ativo' };
  if (status === 'rejected') return { tone: 'danger' as const, label: 'Rejeitado' };
  if (status === 'expired') return { tone: 'neutral' as const, label: 'Expirado' };
  if (status === 'proof_submitted') return { tone: 'warning' as const, label: 'Comprovativo' };
  return { tone: 'info' as const, label: 'Pedido' };
}

export function AdminViewerFeed() {
  const { push } = useToast();
  const [packages, setPackages] = useState<ViewerPackage[] | null>(null);
  const [purchases, setPurchases] = useState<ViewerPackageAdminPurchase[] | null>(null);
  const [settings, setSettings] = useState<PaidFeedSettings | null>(null);
  const [form, setForm] = useState<ViewerPackageInput>({ ...EMPTY_PACKAGE });
  const [editing, setEditing] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [reviewing, setReviewing] = useState<ViewerPackageAdminPurchase | null>(null);
  const [reviewReason, setReviewReason] = useState('');
  const [reviewingSaving, setReviewingSaving] = useState(false);

  async function reload() {
    const [nextPackages, nextPurchases, nextSettings] = await Promise.all([
      api.adminViewerPackages(),
      api.adminViewerPackagePurchases(),
      api.adminPaidFeedSettings(),
    ]);
    setPackages(nextPackages);
    setPurchases(nextPurchases);
    setSettings(nextSettings);
  }

  useEffect(() => {
    void reload().catch((err) => {
      push(err instanceof Error ? err.message : 'Não foi possível carregar o feed pago.', 'error');
      setPackages([]);
      setPurchases([]);
    });
  }, [push]);

  function startNew() {
    setEditing(null);
    setForm({ ...EMPTY_PACKAGE, sort_order: (packages?.length ?? 0) * 10 });
    setError('');
    setOpen(true);
  }

  function startEdit(pack: ViewerPackage) {
    setEditing(pack.id);
    setForm({ ...pack, reward_mode: 'cash' });
    setError('');
    setOpen(true);
  }

  async function savePackage(event: FormEvent) {
    event.preventDefault();
    setError('');
    setSaving(true);
    try {
      await api.adminSaveViewerPackage({ ...form, id: editing ?? undefined });
      push(editing ? 'Pacote atualizado.' : 'Pacote criado.', 'success');
      setOpen(false);
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível guardar o pacote.');
    } finally {
      setSaving(false);
    }
  }

  async function saveSettings(patch: Partial<PaidFeedSettings>) {
    if (!settings) return;
    try {
      setSettings(await api.adminSavePaidFeedSettings({ ...settings, ...patch }));
      push('Configuração do feed pago guardada.', 'success');
    } catch (err) {
      push(err instanceof Error ? err.message : 'Não foi possível guardar a configuração.', 'error');
    }
  }

  async function review(decision: 'active' | 'rejected', reason: string) {
    if (!reviewing) return;
    setReviewingSaving(true);
    try {
      await api.adminReviewViewerPackagePurchase(reviewing.id, decision, reason);
      push(decision === 'active' ? 'Pacote ativado.' : 'Compra rejeitada.', 'success');
      setReviewing(null);
      setReviewReason('');
      await reload();
    } catch (err) {
      push(err instanceof Error ? err.message : 'Não foi possível rever a compra.', 'error');
    } finally {
      setReviewingSaving(false);
    }
  }

  async function openProof(purchase: ViewerPackageAdminPurchase) {
    if (!purchase.proof_path) return;
    const url = await api.packageProofUrl(purchase.proof_path);
    if (!url) {
      push('Comprovativo indisponível.', 'error');
      return;
    }
    const link = document.createElement('a');
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.click();
  }

  if (!packages || !purchases || !settings) {
    return (
      <Shell>
        <Spinner />
      </Shell>
    );
  }

  const pending = purchases.filter((row) => row.status === 'proof_submitted' || row.status === 'requested');

  return (
    <Shell>
      <PageHeader
        eyebrow="Financeiro"
        title="Feed pago"
        description="Catálogo de pacotes de espectador, validação de comprovativos, limites diários e ativação do feed remunerado."
        actions={
          <Button onClick={startNew}>
            <Plus className="h-4 w-4" /> Novo pacote
          </Button>
        }
      />

      <Card className="mt-5 p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-navy-900">Estado do feed pago</p>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-500">
              Quando ativo, utilizadores com pacote de espectador recebem anúncios pagos no feed principal. Os
              ganhos são fechados diariamente e creditados na carteira.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings.paid_feed_enabled}
            aria-label="Ativar feed pago"
            onClick={() => void saveSettings({ paid_feed_enabled: !settings.paid_feed_enabled })}
            className={`inline-flex shrink-0 items-center gap-2 rounded-full border px-3 py-2 text-xs font-semibold transition ${
              settings.paid_feed_enabled
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                : 'border-slate-200 bg-slate-50 text-slate-600'
            }`}
          >
            <span className={`relative h-5 w-9 rounded-full transition ${settings.paid_feed_enabled ? 'bg-emerald-500' : 'bg-slate-300'}`}>
              <span
                className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition ${
                  settings.paid_feed_enabled ? 'left-[1.15rem]' : 'left-0.5'
                }`}
              />
            </span>
            {settings.paid_feed_enabled ? 'Feed pago ativo' : 'Feed pago inativo'}
          </button>
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label="Recompensa por visualização (AOA)" htmlFor="paid-feed-reward">
            <TextInput
              id="paid-feed-reward"
              type="number"
              min={0}
              step="0.01"
              value={String(settings.paid_feed_reward_per_view_aoa)}
              onChange={(event) => setSettings({ ...settings, paid_feed_reward_per_view_aoa: Number(event.target.value) })}
              onBlur={() => void saveSettings({ paid_feed_reward_per_view_aoa: settings.paid_feed_reward_per_view_aoa })}
            />
          </Field>
          <Field label="Limite diário global" htmlFor="paid-feed-limit" hint="O limite do pacote nunca ultrapassa este valor.">
            <TextInput
              id="paid-feed-limit"
              type="number"
              min={1}
              max={1000}
              value={String(settings.paid_feed_daily_limit)}
              onChange={(event) => setSettings({ ...settings, paid_feed_daily_limit: Number(event.target.value) })}
              onBlur={() => void saveSettings({ paid_feed_daily_limit: settings.paid_feed_daily_limit })}
            />
          </Field>
        </div>
      </Card>

      <div className="mt-5 flex items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-navy-900">Catálogo de pacotes</h2>
        <Badge label={`${packages.length} pacotes`} tone="info" />
      </div>
      {packages.length === 0 ? (
        <EmptyState title="Sem pacotes" description="Crie o primeiro pacote de espectador para abrir o feed pago." />
      ) : (
        <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {packages.map((pack) => (
            <Card key={pack.id} className="p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold text-navy-900">{pack.name}</p>
                  <p className="mt-1 font-mono text-[10px] text-slate-400">{pack.code}</p>
                </div>
                <Badge label={pack.is_active ? 'Ativo' : 'Inativo'} tone={pack.is_active ? 'success' : 'neutral'} />
              </div>
              <p className="mt-3 text-xl font-extrabold text-navy-900">{formatMoney(pack.price_amount, pack.currency)}</p>
              <p className="mt-1 text-xs text-slate-500">
                {pack.duration_days} dias · {pack.daily_paid_views} por dia
              </p>
              <p className="mt-2 line-clamp-2 text-xs text-slate-500">{pack.description}</p>
              <Button variant="secondary" className="mt-3 w-full" onClick={() => startEdit(pack)}>
                <Pencil className="h-4 w-4" /> Editar
              </Button>
            </Card>
          ))}
        </div>
      )}

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-navy-900">Compras de espectador</h2>
          <p className="text-xs text-slate-500">{pending.length} comprovativos a aguardar decisão.</p>
        </div>
        <Button variant="ghost" onClick={() => void reload()}>
          <RotateCcw className="h-4 w-4" /> Atualizar
        </Button>
      </div>
      {purchases.length === 0 ? (
        <EmptyState title="Sem compras" description="As compras de pacotes aparecem aqui depois do comprovativo." />
      ) : (
        <div className="mt-3 space-y-3">
          {purchases.map((purchase) => {
            const badge = statusBadge(purchase.status);
            const isPending = purchase.status === 'proof_submitted' || purchase.status === 'requested';
            return (
              <Card key={purchase.id} className="p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold text-navy-900">
                      {purchase.user_name || purchase.user_email} · {purchase.package_name}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {purchase.user_email} · ref. {purchase.reference} · {formatMoney(purchase.amount, purchase.currency)}
                    </p>
                    <p className="mt-1 text-xs text-slate-400">
                      Pago em {purchase.paid_on ?? '—'} · submetido em {formatDateTime(purchase.created_at)}
                    </p>
                  </div>
                  <Badge label={badge.label} tone={badge.tone} />
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {purchase.proof_path && (
                    <Button variant="ghost" onClick={() => void openProof(purchase)}>
                      <ExternalLink className="h-4 w-4" /> Ver comprovativo
                    </Button>
                  )}
                  {isPending && (
                    <>
                      <Button onClick={() => void review('active', 'Comprovativo validado pela equipa.')} loading={reviewingSaving}>
                        <CheckCircle2 className="h-4 w-4" /> Aprovar
                      </Button>
                      <Button variant="danger" onClick={() => { setReviewing(purchase); setReviewReason(''); }}>
                        <XCircle className="h-4 w-4" /> Rejeitar
                      </Button>
                    </>
                  )}
                </div>
                {purchase.review_reason && <p className="mt-2 text-xs text-slate-500">Motivo: {purchase.review_reason}</p>}
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? 'Editar pacote de espectador' : 'Novo pacote de espectador'}
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancelar</Button>
            <Button type="submit" form="viewer-package-form" loading={saving}>Guardar</Button>
          </>
        }
      >
        <form id="viewer-package-form" className="space-y-4" onSubmit={savePackage}>
          {error && <Alert tone="danger">{error}</Alert>}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Código" htmlFor="viewer-package-code">
              <TextInput id="viewer-package-code" value={form.code} onChange={(event) => setForm({ ...form, code: event.target.value.toUpperCase() })} />
            </Field>
            <Field label="Nome" htmlFor="viewer-package-name">
              <TextInput id="viewer-package-name" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
            </Field>
          </div>
          <Field label="Descrição" htmlFor="viewer-package-description">
            <TextArea id="viewer-package-description" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Preço" htmlFor="viewer-package-price">
              <TextInput id="viewer-package-price" type="number" min={1} step="0.01" value={String(form.price_amount)} onChange={(event) => setForm({ ...form, price_amount: Number(event.target.value) })} />
            </Field>
            <Field label="Moeda" htmlFor="viewer-package-currency">
              <TextInput id="viewer-package-currency" value={form.currency} onChange={(event) => setForm({ ...form, currency: event.target.value.toUpperCase() })} />
            </Field>
            <Field label="Duração (dias)" htmlFor="viewer-package-duration">
              <TextInput id="viewer-package-duration" type="number" min={7} max={365} value={String(form.duration_days)} onChange={(event) => setForm({ ...form, duration_days: Number(event.target.value) })} />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Anúncios por dia" htmlFor="viewer-package-daily">
              <TextInput id="viewer-package-daily" type="number" min={1} max={1000} value={String(form.daily_paid_views)} onChange={(event) => setForm({ ...form, daily_paid_views: Number(event.target.value) })} />
            </Field>
            <Field label="Ordem" htmlFor="viewer-package-sort">
              <TextInput id="viewer-package-sort" type="number" value={String(form.sort_order)} onChange={(event) => setForm({ ...form, sort_order: Number(event.target.value) })} />
            </Field>
            <Field label="Estado" htmlFor="viewer-package-active">
              <label className="flex h-11 items-center gap-2 text-sm text-slate-700">
                <input id="viewer-package-active" type="checkbox" checked={form.is_active} onChange={(event) => setForm({ ...form, is_active: event.target.checked })} />
                Publicado
              </label>
            </Field>
          </div>
          <p className="text-xs text-slate-500">
            O modo de recompensa é dinheiro na carteira. O modo points_cash ainda não está disponível.
          </p>
        </form>
      </Modal>

      <Modal
        open={reviewing !== null}
        onClose={() => setReviewing(null)}
        title="Rejeitar comprovativo"
        footer={
          <>
            <Button variant="ghost" onClick={() => setReviewing(null)}>Cancelar</Button>
            <Button
              variant="danger"
              loading={reviewingSaving}
              onClick={() => void review('rejected', reviewReason)}
              disabled={reviewReason.trim().length < 3}
            >
              Rejeitar compra
            </Button>
          </>
        }
      >
        <Field label="Motivo da rejeição" htmlFor="viewer-package-review-reason">
          <TextArea
            id="viewer-package-review-reason"
            value={reviewReason}
            onChange={(event) => setReviewReason(event.target.value)}
            placeholder="Ex.: comprovativo ilegível ou valor diferente do pacote."
          />
        </Field>
      </Modal>
    </Shell>
  );
}
