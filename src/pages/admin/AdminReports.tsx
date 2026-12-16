import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BarChart3, Clock3, PlayCircle, RefreshCw, Store as StoreIcon } from 'lucide-react';
import type { AdminReports } from '../../types';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { canFinance as userCanFinance } from '../../lib/permissions';
import { formatUsd } from '../../lib/format';
import { Shell } from '../../components/Shell';
import { PageHeader, Alert, Button, Card, SectionTitle, Spinner, Stat } from '../../components/ui';

function plural(count: number, singular: string, pluralForm: string) {
  return `${count} ${count === 1 ? singular : pluralForm}`;
}

function Row({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="flex items-center justify-between border-b border-slate-100 py-2 text-sm last:border-0">
      <span className="text-slate-600">{label}</span>
      <span className="font-semibold text-navy-900">{value}</span>
    </div>
  );
}

export function AdminReports() {
  const { user } = useAuth();
  const canFinance = userCanFinance(user?.roles ?? []);
  const [reports, setReports] = useState<AdminReports | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function load() {
    setLoading(true);
    setError('');
    try {
      setReports(await api.adminReports());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível carregar os indicadores.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  if (!reports) {
    return (
      <Shell>
        {error ? <Alert tone="danger">{error}</Alert> : <Spinner />}
      </Shell>
    );
  }

  return (
    <Shell>
      <PageHeader
        eyebrow="Sistema"
        title="Relatórios"
        description="Indicadores operacionais calculados a partir de registos observáveis. Sem estimativas."
        actions={
          <Button variant="secondary" size="sm" onClick={load} loading={loading}>
            <RefreshCw className="h-4 w-4" /> Atualizar
          </Button>
        }
      />

      {error && (
        <div className="mt-4">
          <Alert tone="danger">{error}</Alert>
        </div>
      )}

      <div className={`mt-6 grid grid-cols-2 gap-3 sm:gap-4 ${canFinance ? 'lg:grid-cols-4' : 'lg:grid-cols-3'}`}>
        <Stat label="Lojas ativas" value={reports.stores.active} hint={`${plural(reports.stores.total, 'loja', 'lojas')} no total`} />
        <Stat label="Pedidos de loja" value={reports.stores.pending} hint="À espera de decisão" />
        {canFinance && (
          <Stat label="Assinaturas confirmadas (USD)" value={formatUsd(reports.joins.confirmed_usd)} hint={plural(reports.joins.confirmed_count, 'pagamento', 'pagamentos')} />
        )}
        <Stat label="Inícios de anúncio 24h" value={reports.distribution.starts_24h} hint={`${reports.distribution.starts_7d} nos últimos 7 dias`} />
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <SectionTitle
            title="Lojas"
            description="Estado atual da rede de lojas."
            action={
              <Link to="/admin/lojas" className="text-sm font-semibold text-navy-800 hover:underline">
                Gerir
              </Link>
            }
          />
          <Row label="Ativas" value={reports.stores.active} />
          <Row label="Pendentes de decisão" value={reports.stores.pending} />
          <Row label="Suspensas" value={reports.stores.suspended} />
          <Row label="Rejeitadas" value={reports.stores.rejected} />
          <Row label="Total" value={reports.stores.total} />
        </Card>

        {canFinance && (
          <Card className="p-5">
            <SectionTitle
              title="Assinaturas"
              description="Assinatura semestral por loja, cobrada na moeda local."
              action={
                <Link to="/admin/pagamentos" className="text-sm font-semibold text-navy-800 hover:underline">
                  Verificar
                </Link>
              }
            />
            <Row label="Confirmadas" value={reports.joins.confirmed_count} />
            <Row label="Valor confirmado (USD)" value={formatUsd(reports.joins.confirmed_usd)} />
            <Row label="Por verificar" value={reports.joins.pending_count} />
            <Row label="Rejeitadas" value={reports.joins.rejected_count} />
          </Card>
        )}

        <Card className="p-5">
          <SectionTitle
            title="Anúncios"
            description="Inventário em cada fase."
            action={
              <Link to="/admin/moderacao" className="text-sm font-semibold text-navy-800 hover:underline">
                Moderar
              </Link>
            }
          />
          <Row label="Em revisão" value={reports.ads.in_review} />
          <Row label="Aprovados (sem ativação)" value={reports.ads.approved} />
          <Row label="Ativos" value={reports.ads.active} />
          <Row label="Pausados" value={reports.ads.paused} />
          <Row label="Rejeitados" value={reports.ads.rejected} />
        </Card>

        <Card className="p-5">
          <SectionTitle
            title="Distribuição (24 horas)"
            description="Eventos registados pelos players."
            action={
              <Link to="/admin/distribuicao" className="text-sm font-semibold text-navy-800 hover:underline">
                Regras
              </Link>
            }
          />
          <Row label="Inícios" value={reports.distribution.starts_24h} />
          <Row label="Conclusões" value={reports.distribution.completes_24h} />
          <Row label="Abandonos" value={reports.distribution.abandons_24h} />
          <Row label="Reclamações" value={reports.distribution.complaints_24h} />
          <Row label="Tempo médio visto" value={`${reports.distribution.avg_watched_seconds_24h}s`} />
        </Card>
      </div>

      <Card className="mt-4 p-5">
        <SectionTitle
          title={canFinance ? 'Qualidade e recebimentos' : 'Atividade'}
          description={canFinance ? 'Verificações pendentes e contas validadas.' : 'Distribuição dos últimos dias.'}
        />
        <div className={`grid gap-4 ${canFinance ? 'sm:grid-cols-3' : 'sm:grid-cols-1'}`}>
          {canFinance && (
            <div className="flex items-center gap-3 rounded-lg bg-slate-50 p-3">
              <StoreIcon className="h-5 w-5 text-navy-700" />
              <div>
                <p className="text-lg font-bold text-navy-900">{reports.payouts.verified}</p>
                <p className="text-xs text-slate-500">Contas verificadas</p>
              </div>
            </div>
          )}
          {canFinance && (
            <div className="flex items-center gap-3 rounded-lg bg-slate-50 p-3">
              <Clock3 className="h-5 w-5 text-navy-700" />
              <div>
                <p className="text-lg font-bold text-navy-900">{reports.payouts.pending}</p>
                <p className="text-xs text-slate-500">Recebimentos em verificação</p>
              </div>
            </div>
          )}
          <div className="flex items-center gap-3 rounded-lg bg-slate-50 p-3">
            <PlayCircle className="h-5 w-5 text-navy-700" />
            <div>
              <p className="text-lg font-bold text-navy-900">{reports.distribution.starts_7d}</p>
              <p className="text-xs text-slate-500">Inícios em 7 dias</p>
            </div>
          </div>
        </div>
        <p className="mt-4 flex items-center gap-2 text-xs text-slate-500">
          <BarChart3 className="h-4 w-4" /> Os valores vêm diretamente da base de dados; estados vazios refletem a
          operação real.
        </p>
      </Card>
    </Shell>
  );
}
