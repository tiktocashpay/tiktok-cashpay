import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { CircleDollarSign, Gift, ShieldCheck, Sparkles, Users } from 'lucide-react';
import type {
  PaidFeedSummary,
  PointLedgerEntry,
  PointSummary,
  ViewerPackageState,
} from '../types';
import { api } from '../lib/api';
import { formatDateTime, formatMoney } from '../lib/format';
import { useToast } from '../lib/toast';
import { Shell } from '../components/Shell';
import { Alert, Badge, Button, Card, EmptyState, Field, Progress, Spinner, TextInput } from '../components/ui';

const KIND_LABEL: Record<string, string> = {
  free_view: 'Visualização grátis',
  bonus_lock: 'Reserva de bónus',
  bonus_consume: 'Bónus pago',
  bonus_release: 'Devolução de bónus',
  reversal: 'Reversão',
  adjustment: 'Ajuste',
  expiry: 'Expiração',
};

const STATUS_LABEL: Record<string, string> = {
  pending: 'Pendente',
  available: 'Disponível',
  locked: 'Reservado',
  consumed: 'Consumido',
  reversed: 'Revertido',
  expired: 'Expirado',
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

export function PointsPage() {
  const { push } = useToast();
  const [summary, setSummary] = useState<PointSummary | null>(null);
  const [ledger, setLedger] = useState<PointLedgerEntry[]>([]);
  const [viewerPackage, setViewerPackage] = useState<ViewerPackageState | null>(null);
  const [paidFeed, setPaidFeed] = useState<PaidFeedSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [method, setMethod] = useState('Transferência bancária');
  const [details, setDetails] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  async function load() {
    setLoading(true);
    setError('');
    try {
      const [nextSummary, nextLedger, nextPackage, nextPaidFeed] = await Promise.all([
        api.myPoints(),
        api.myPointLedger(100),
        api.myViewerPackage(),
        api.myPaidFeedSummary(),
      ]);
      setSummary(nextSummary);
      setLedger(nextLedger);
      setViewerPackage(nextPackage);
      setPaidFeed(nextPaidFeed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível carregar os pontos.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function submitBonus(event: FormEvent) {
    event.preventDefault();
    setFormError('');
    setSaving(true);
    try {
      const result = await api.requestPointBonus(method, details);
      push(`Bónus pedido: ${formatMoney(result.total_amount, result.currency)}.`, 'success');
      setDetails('');
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Não foi possível pedir o bónus.');
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <Shell>
        <Spinner />
      </Shell>
    );
  }

  if (error || !summary) {
    return (
      <Shell>
        <Card className="p-6">
          <Alert tone="danger">{error || 'Não foi possível carregar os pontos.'}</Alert>
          <Button className="mt-4" variant="secondary" onClick={() => void load()}>
            Tentar novamente
          </Button>
        </Card>
      </Shell>
    );
  }

  const progress = Math.min(100, Math.round((summary.balance.available / summary.threshold) * 100));
  const affiliateProgress = Math.min(
    100,
    Math.round((summary.qualified_affiliates / summary.min_affiliates) * 100),
  );
  const kycBlocked = summary.kyc_status !== 'verified';

  return (
    <Shell>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">Pontos</h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">
            Os pontos do feed grátis não são dinheiro. Servem para qualificar o bónus base de 2.000 Kz e a comissão
            elegível dos afiliados.
          </p>
        </div>
        <Badge label={summary.currency} tone="neutral" />
      </div>

      <section className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Metric
          label="Disponíveis"
          value={`${summary.balance.available.toLocaleString('pt-PT')} pts`}
          hint={`${progress}% do limiar`}
        />
        <Metric label="Pendentes" value={`${summary.balance.pending.toLocaleString('pt-PT')} pts`} hint="Maturação de 24h" />
        <Metric label="Reservados" value={`${summary.balance.locked.toLocaleString('pt-PT')} pts`} hint="Em pedido de bónus" />
        <Metric label="Consumidos" value={`${summary.balance.consumed.toLocaleString('pt-PT')} pts`} hint="Já usados em bónus" />
      </section>

      <div className="mt-5 grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <div className="flex items-center justify-between gap-3">
            <p className="flex items-center gap-2 text-sm font-semibold text-navy-900">
              <Sparkles className="h-4 w-4" /> Progresso do bónus base
            </p>
            <Badge label={`${summary.balance.available.toLocaleString('pt-PT')}/${summary.threshold.toLocaleString('pt-PT')}`} tone="info" />
          </div>
          <div className="mt-4"><Progress value={progress} /></div>
          <p className="mt-2 text-xs text-slate-500">
            {summary.balance.available >= summary.threshold
              ? 'Já tem pontos suficientes para o bónus base.'
              : `Faltam ${(summary.threshold - summary.balance.available).toLocaleString('pt-PT')} pontos.`}
          </p>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between gap-3">
            <p className="flex items-center gap-2 text-sm font-semibold text-navy-900">
              <Users className="h-4 w-4" /> Afiliados qualificados
            </p>
            <Badge label={`${summary.qualified_affiliates}/${summary.min_affiliates}`} tone={summary.qualified_affiliates >= summary.min_affiliates ? 'success' : 'warning'} />
          </div>
          <div className="mt-4"><Progress value={affiliateProgress} /></div>
          <p className="mt-2 text-xs text-slate-500">
            {summary.qualified_affiliates >= summary.min_affiliates
              ? 'Requisito de afiliados cumprido.'
              : 'Cada afiliado precisa de um pacote pago ativo, mínimo semanal.'}
          </p>
        </Card>
      </div>

      <div className="mt-5 grid gap-4 lg:grid-cols-[1.1fr_1fr]">
        <Card className="p-5">
          <div className="flex items-center gap-2">
            <Gift className="h-4 w-4 text-navy-700" />
            <h2 className="text-sm font-semibold text-navy-900">Bónus de afiliados</h2>
          </div>
          <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-xl bg-slate-50 p-3">
              <dt className="text-xs text-slate-500">Base</dt>
              <dd className="mt-1 text-lg font-bold text-navy-900">{formatMoney(summary.base_amount, summary.currency)}</dd>
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              <dt className="text-xs text-slate-500">Comissão elegível</dt>
              <dd className="mt-1 text-lg font-bold text-emerald-700">{formatMoney(summary.affiliate_bonus, summary.currency)}</dd>
            </div>
          </dl>

          {kycBlocked ? (
            <Alert tone="warning" className="mt-4">
              A verificação de identidade tem de estar aprovada para pedir o bónus.
              <Link to="/app/verificacao" className="ml-1 font-semibold underline">
                Verificar agora
              </Link>
            </Alert>
          ) : !summary.can_request ? (
            <Alert tone="info" className="mt-4">
              O pedido fica disponível quando tiver {summary.threshold.toLocaleString('pt-PT')} pontos e{' '}
              {summary.min_affiliates} afiliados qualificados ativos.
            </Alert>
          ) : (
            <form className="mt-4 space-y-3" onSubmit={submitBonus}>
              {formError && <Alert tone="danger">{formError}</Alert>}
              <Field label="Método" htmlFor="points-method">
                <TextInput
                  id="points-method"
                  value={method}
                  onChange={(event) => setMethod(event.target.value)}
                />
              </Field>
              <Field label="Dados de pagamento" htmlFor="points-details">
                <TextInput
                  id="points-details"
                  value={details}
                  onChange={(event) => setDetails(event.target.value)}
                  placeholder="IBAN, conta ou carteira móvel"
                />
              </Field>
              <Button type="submit" className="w-full" loading={saving}>
                <CircleDollarSign className="h-4 w-4" /> Pedir bónus
              </Button>
            </form>
          )}

          {summary.last_request && (
            <div className="mt-4 rounded-xl border border-line p-3 text-xs text-slate-600">
              <p className="font-semibold text-navy-900">Último pedido</p>
              <p className="mt-1">
                {formatDateTime(summary.last_request.requested_at)} · {summary.last_request.status} ·{' '}
                {formatMoney(summary.last_request.total_amount, summary.last_request.currency)}
              </p>
            </div>
          )}
        </Card>

        <Card className="p-5">
          <p className="flex items-center gap-2 text-sm font-semibold text-navy-900">
            <ShieldCheck className="h-4 w-4" /> Feed pago
          </p>
          {viewerPackage?.active && viewerPackage.purchase ? (
            <div className="mt-3 text-sm text-slate-600">
              <p className="font-semibold text-navy-900">{viewerPackage.purchase.package_name}</p>
              <p className="mt-1 text-xs text-slate-500">
                Ativo até {viewerPackage.purchase.expires_at ? formatDateTime(viewerPackage.purchase.expires_at) : '—'} · {viewerPackage.remaining_today ?? 0}{' '}
                anúncios pagos restantes hoje
              </p>
            </div>
          ) : (
            <EmptyState
              title="Sem pacote de espectador"
              description="O pacote semanal ou mensal compra-se no marketplace de pacotes e desbloqueia o feed pago."
            />
          )}
          {paidFeed && paidFeed.earnings.length > 0 && (
            <div className="mt-4 border-t border-line pt-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Ganhos do feed pago</p>
              <ul className="mt-2 space-y-1 text-sm">
                {paidFeed.earnings.slice(0, 5).map((earning) => (
                  <li key={earning.id} className="flex items-center justify-between gap-2">
                    <span className="text-slate-600">{formatDateTime(earning.created_at)}</span>
                    <span className="font-semibold text-emerald-700">{formatMoney(earning.amount, earning.currency)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>
      </div>

      <Card className="mt-5 overflow-hidden">
        <div className="border-b border-line px-5 py-4">
          <h2 className="text-sm font-semibold text-navy-900">Movimentos de pontos</h2>
          <p className="mt-1 text-xs text-slate-500">Créditos, reservas, consumos e reversões.</p>
        </div>
        {ledger.length === 0 ? (
          <div className="p-5">
            <EmptyState title="Sem movimentos" description="Os pontos aparecem aqui depois de concluir anúncios." />
          </div>
        ) : (
          <div className="table-wrap">
            <table className="w-full min-w-[720px]">
              <thead className="bg-slate-50">
                <tr>
                  <th className="th">Data</th>
                  <th className="th">Tipo</th>
                  <th className="th">Estado</th>
                  <th className="th">Pontos</th>
                  <th className="th">Descrição</th>
                </tr>
              </thead>
              <tbody>
                {ledger.map((row) => (
                  <tr key={row.id}>
                    <td className="td text-xs text-slate-500">{formatDateTime(row.created_at)}</td>
                    <td className="td text-sm text-slate-700">{KIND_LABEL[row.kind] ?? row.kind}</td>
                    <td className="td text-xs text-slate-500">{STATUS_LABEL[row.status] ?? row.status}</td>
                    <td className={`td font-semibold ${row.points >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                      {row.points > 0 ? '+' : ''}
                      {row.points.toLocaleString('pt-PT')}
                    </td>
                    <td className="td text-xs text-slate-500">{row.description}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <p className="mt-4 text-center text-xs text-slate-500">
        Os pontos não são transferíveis nem convertidos automaticamente em dinheiro. O bónus e o feed pago exigem KYC.
      </p>
    </Shell>
  );
}
