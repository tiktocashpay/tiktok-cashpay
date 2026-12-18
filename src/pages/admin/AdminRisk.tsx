import { useEffect, useState, type FormEvent } from 'react';
import { Plus, RefreshCw, ShieldAlert, ShieldCheck } from 'lucide-react';
import type { AdminRiskOverview, FraudRiskLevel, FraudWatchAccount } from '../../types';
import { api } from '../../lib/api';
import { COUNTRY_OPTIONS, CURRENCIES, DEFAULT_COUNTRY, DEFAULT_CURRENCY } from '../../lib/config';
import { countryName } from '../../lib/countries';
import { formatUsd } from '../../lib/format';
import { useI18n } from '../../lib/i18n';
import { useToast } from '../../lib/toast';
import { evaluateFraudRisk, RISK_LEVEL_LABEL, RISK_LEVEL_TONE } from '../../lib/risk';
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

const EMPTY = {
  label: '',
  bank_name: '',
  country: DEFAULT_COUNTRY,
  currency: DEFAULT_CURRENCY,
  account_number: '',
  risk_level: 'high' as FraudRiskLevel,
  notes: '',
};

async function hashAccount(value: string) {
  if (!globalThis.crypto?.subtle) {
    throw new Error('O navegador precisa de HTTPS para calcular o hash da conta.');
  }
  const normalized = value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(normalized));
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

function maskedAccount(value: string) {
  const compact = value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  return compact.length <= 4 ? compact : `•••• ${compact.slice(-4)}`;
}

export function AdminRisk() {
  const { push } = useToast();
  const { lang } = useI18n();
  const [overview, setOverview] = useState<AdminRiskOverview | null>(null);
  const [accounts, setAccounts] = useState<FraudWatchAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<FraudWatchAccount | null>(null);
  const [form, setForm] = useState({ ...EMPTY });
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  async function load(showSpinner = false) {
    if (showSpinner) setRefreshing(true);
    try {
      const [nextOverview, nextAccounts] = await Promise.all([
        api.adminRiskOverview(30),
        api.adminFraudWatchAccounts(),
      ]);
      setOverview(nextOverview);
      setAccounts(nextAccounts);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível carregar o radar de risco.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  const assessment = overview ? evaluateFraudRisk(overview) : null;

  function startCreate() {
    setEditing(null);
    setForm({ ...EMPTY });
    setFormError('');
    setOpen(true);
  }

  function startEdit(account: FraudWatchAccount) {
    setEditing(account);
    setForm({
      label: account.label,
      bank_name: account.bank_name,
      country: account.country || DEFAULT_COUNTRY,
      currency: account.currency || DEFAULT_CURRENCY,
      account_number: '',
      risk_level: account.risk_level,
      notes: account.notes,
    });
    setFormError('');
    setOpen(true);
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError('');
    const raw = form.account_number.trim();
    if (!form.label.trim()) {
      setFormError('Indique um nome para identificar a conta.');
      return;
    }
    if (!editing && !raw) {
      setFormError('Introduza o número de conta ou carteira a vigiar.');
      return;
    }
    setSaving(true);
    try {
      const accountHash = raw ? await hashAccount(raw) : editing?.account_hash;
      const accountMasked = raw ? maskedAccount(raw) : editing?.account_masked;
      if (!accountHash || !accountMasked) {
        setFormError('Introduza o número de conta ou carteira a vigiar.');
        return;
      }
      await api.saveFraudWatchAccount({
        id: editing?.id,
        label: form.label,
        bank_name: form.bank_name,
        country: form.country,
        currency: form.currency,
        account_hash: accountHash,
        account_masked: accountMasked,
        risk_level: form.risk_level,
        notes: form.notes,
      });
      push(editing ? 'Conta sob vigilância atualizada.' : 'Conta sob vigilância adicionada.', 'success');
      setOpen(false);
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Não foi possível guardar.');
    } finally {
      setSaving(false);
    }
  }

  async function toggle(account: FraudWatchAccount) {
    try {
      await api.setFraudWatchAccountStatus(account.id, account.status === 'active' ? 'inactive' : 'active');
      push('Estado da vigilância atualizado.', 'success');
      await load();
    } catch (err) {
      push(err instanceof Error ? err.message : 'Operação não concluída.', 'error');
    }
  }

  if (loading) {
    return (
      <Shell>
        <Spinner label="A calcular o radar de risco…" />
      </Shell>
    );
  }

  const barTone =
    assessment?.level === 'critical'
      ? 'bg-rose-600'
      : assessment?.level === 'high'
        ? 'bg-[#fe2c55]'
        : assessment?.level === 'medium'
          ? 'bg-sky-500'
          : 'bg-emerald-500';

  return (
    <Shell>
      <PageHeader
        eyebrow="Financeiro"
        title="Radar de risco e fraude"
        description="Vigia contas de destino e mede a pressão de liquidez antes de a reserva chegar a zero. As contas são guardadas apenas como hash SHA-256."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => void load(true)} loading={refreshing}>
              <RefreshCw className="h-4 w-4" /> Atualizar
            </Button>
            <Button onClick={startCreate}>
              <Plus className="h-4 w-4" /> Nova conta
            </Button>
          </div>
        }
      />

      {error && (
        <div className="mt-5">
          <Alert tone="danger">{error}</Alert>
        </div>
      )}

      {assessment && overview && (
        <>
          <div className="mt-6 grid gap-5 lg:grid-cols-[1.2fr_1fr]">
            <Card className="p-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500">Pontuação de risco</p>
                  <div className="mt-2 flex items-end gap-3">
                    <span className="font-display text-5xl leading-none text-navy-900">{assessment.score}</span>
                    <span className="pb-1 text-sm text-slate-500">/ 100</span>
                    <Badge label={RISK_LEVEL_LABEL[assessment.level]} tone={RISK_LEVEL_TONE[assessment.level]} />
                  </div>
                </div>
                <div className="flex items-center gap-2 text-sm text-slate-600">
                  {assessment.level === 'low' ? (
                    <ShieldCheck className="h-5 w-5 text-emerald-600" />
                  ) : (
                    <ShieldAlert className="h-5 w-5 text-rose-600" />
                  )}
                  {assessment.level === 'low' ? 'Fluxo dentro do esperado' : 'Revisão recomendada'}
                </div>
              </div>
              <div className="mt-5 h-3 w-full overflow-hidden rounded-full bg-slate-200">
                <div className={`h-full rounded-full ${barTone}`} style={{ width: `${assessment.score}%` }} />
              </div>
              <div className="mt-5 grid gap-3 sm:grid-cols-3">
                <Metric label="Rácio entradas/saídas" value={assessment.entries_exits_ratio.toFixed(2)} />
                <Metric label="Pressão 24h" value={assessment.pressure_ratio.toFixed(2)} />
                <Metric
                  label="Runway estimado"
                  value={assessment.runway_days === null ? 'Caixa a crescer' : `${assessment.runway_days} dias`}
                />
              </div>
              <p className="mt-4 text-xs leading-relaxed text-slate-500">
                Entradas contam apenas pagamentos confirmados e receita externa. Saídas incluem levantamentos pagos,
                obrigações de loja e retornos de participação. O desvio estimado é de 15%.
              </p>
            </Card>

            <Card className="p-6">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500">Liquidez e alertas</p>
              <div className="mt-4 grid grid-cols-2 gap-3">
                <Metric label="Entradas 24h" value={formatUsd(overview.entries_24h_usd)} />
                <Metric label="Saídas 24h" value={formatUsd(overview.exits_24h_usd)} />
                <Metric label="Pedidos pendentes" value={formatUsd(overview.pending_withdrawals_usd)} />
                <Metric label="Reserva disponível" value={formatUsd(overview.reserve_balance_usd)} />
                <Metric label="Contas vigiadas" value={String(overview.active_watch_accounts)} />
                <Metric label="Alertas de contas" value={String(overview.watchlist_hits)} />
              </div>
              <div className="mt-4 space-y-2">
                {assessment.alerts.length === 0 ? (
                  <Alert tone="success">Sem alertas ativos. Mantenha a revisão manual dos levantamentos.</Alert>
                ) : (
                  assessment.alerts.map((alert) => (
                    <div key={alert.code} className="rounded-lg border border-slate-200 px-3 py-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-navy-900">{alert.code}</span>
                        <Badge label={RISK_LEVEL_LABEL[alert.severity]} tone={RISK_LEVEL_TONE[alert.severity]} />
                      </div>
                      <p className="mt-1 text-xs text-slate-600">{alert.label}</p>
                    </div>
                  ))
                )}
              </div>
            </Card>
          </div>

          <Card className="mt-5 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-semibold text-navy-900">Últimos 7 dias</h2>
                <p className="text-xs text-slate-500">Série usada para calcular o rácio e a tendência de recrutamento.</p>
              </div>
              <span className="text-xs text-slate-500">
                Atualizado em {new Date(overview.generated_at).toLocaleString('pt-PT')}
              </span>
            </div>
            <div className="mt-4 overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
                    <th className="py-2 pr-4 font-semibold">Dia</th>
                    <th className="py-2 pr-4 font-semibold">Entradas</th>
                    <th className="py-2 pr-4 font-semibold">Saídas</th>
                    <th className="py-2 pr-4 font-semibold">Novos utilizadores</th>
                    <th className="py-2 font-semibold">Contas de destino</th>
                  </tr>
                </thead>
                <tbody>
                  {overview.days.slice(-7).reverse().map((day) => (
                    <tr key={day.day} className="border-b border-slate-100 last:border-0">
                      <td className="py-2 pr-4 text-slate-700">{new Date(`${day.day}T00:00:00`).toLocaleDateString('pt-PT')}</td>
                      <td className="py-2 pr-4 text-slate-700">{formatUsd(day.entries_usd)}</td>
                      <td className="py-2 pr-4 text-slate-700">{formatUsd(day.exits_usd)}</td>
                      <td className="py-2 pr-4 text-slate-700">{day.new_users}</td>
                      <td className="py-2 text-slate-700">{day.unique_recipients}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}

      <div className="mt-8 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-navy-900">Contas sob vigilância</h2>
          <p className="mt-1 text-sm text-slate-600">
            O número completo nunca é guardado. O sistema compara o hash com os dados de levantamento para sinalizar
            reutilização de contas.
          </p>
        </div>
      </div>

      {accounts.length === 0 ? (
        <div className="mt-4">
          <EmptyState
            title="Sem contas sob vigilância"
            description="Adicione uma conta bancária ou carteira móvel usada em denúncias, chargebacks ou levantamentos suspeitos."
            action={<Button onClick={startCreate}>Adicionar conta</Button>}
          />
        </div>
      ) : (
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {accounts.map((account) => (
            <Card key={account.id} className="p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-semibold text-navy-900">{account.label}</p>
                  <p className="mt-1 font-mono text-xs text-slate-600">{account.account_masked}</p>
                  <p className="mt-1 text-xs text-slate-500">
                    {[account.bank_name, account.country, account.currency].filter(Boolean).join(' · ')}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <Badge label={RISK_LEVEL_LABEL[account.risk_level]} tone={RISK_LEVEL_TONE[account.risk_level]} />
                  <Badge
                    label={account.status === 'active' ? 'Em vigilância' : 'Inativa'}
                    tone={account.status === 'active' ? 'success' : 'neutral'}
                  />
                </div>
              </div>
              {account.notes && <p className="mt-3 text-xs leading-relaxed text-slate-600">{account.notes}</p>}
              <div className="mt-4 flex gap-2">
                <Button size="sm" variant="secondary" onClick={() => startEdit(account)}>
                  Editar
                </Button>
                <Button size="sm" variant="ghost" onClick={() => void toggle(account)}>
                  {account.status === 'active' ? 'Desativar' : 'Ativar'}
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <p className="mt-4 text-xs leading-relaxed text-slate-500">
        Este módulo sinaliza e organiza a revisão. Não bloqueia pagamentos automaticamente: um administrador ou o
        financeiro decide sempre no fluxo de levantamentos.
      </p>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? 'Editar conta sob vigilância' : 'Nova conta sob vigilância'}
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" form="risk-account-form" loading={saving}>
              Guardar
            </Button>
          </>
        }
      >
        <form id="risk-account-form" className="space-y-4" onSubmit={onSubmit}>
          {formError && <Alert tone="danger">{formError}</Alert>}
          <Field label="Nome ou motivo" htmlFor="risk-label">
            <TextInput
              id="risk-label"
              value={form.label}
              onChange={(event) => setForm({ ...form, label: event.target.value })}
              placeholder="Ex.: Conta indicada em denúncia #12"
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Banco ou carteira" htmlFor="risk-bank">
              <TextInput
                id="risk-bank"
                value={form.bank_name}
                onChange={(event) => setForm({ ...form, bank_name: event.target.value })}
                placeholder="Ex.: BFA, Multicaixa, RedotPay"
              />
            </Field>
            <Field label="País" htmlFor="risk-country">
              <Select
                id="risk-country"
                value={form.country}
                onChange={(event) => setForm({ ...form, country: event.target.value })}
              >
                {COUNTRY_OPTIONS.map((item) => (
                  <option key={item.code} value={item.name}>
                    {countryName(item.code, lang)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Moeda" htmlFor="risk-currency">
              <Select
                id="risk-currency"
                value={form.currency}
                onChange={(event) => setForm({ ...form, currency: event.target.value })}
              >
                {CURRENCIES.map((currency) => (
                  <option key={currency} value={currency}>
                    {currency}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Nível de risco" htmlFor="risk-level">
              <Select
                id="risk-level"
                value={form.risk_level}
                onChange={(event) => setForm({ ...form, risk_level: event.target.value as FraudRiskLevel })}
              >
                {(['low', 'medium', 'high', 'critical'] as FraudRiskLevel[]).map((level) => (
                  <option key={level} value={level}>
                    {RISK_LEVEL_LABEL[level]}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Field
            label={editing ? 'Novo número (opcional)' : 'Número de conta ou carteira'}
            htmlFor="risk-account"
            hint="O número é convertido em hash SHA-256 neste navegador. Só os últimos 4 caracteres ficam visíveis."
          >
            <TextInput
              id="risk-account"
              value={form.account_number}
              onChange={(event) => setForm({ ...form, account_number: event.target.value })}
              placeholder={editing ? editing.account_masked : 'IBAN, número de conta ou carteira'}
              autoComplete="off"
            />
          </Field>
          <Field label="Notas internas" htmlFor="risk-notes">
            <TextArea
              id="risk-notes"
              value={form.notes}
              onChange={(event) => setForm({ ...form, notes: event.target.value })}
              placeholder="Contexto da denúncia, referência do caso ou instruções de revisão."
            />
          </Field>
        </form>
      </Modal>
    </Shell>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-slate-50 px-3 py-2">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-1 text-sm font-semibold text-navy-900">{value}</p>
    </div>
  );
}
