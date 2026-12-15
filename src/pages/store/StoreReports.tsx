import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { StoreMetrics } from '../../types';
import { api } from '../../lib/api';
import { AD_STATUS } from '../../lib/format';
import { useMyStore } from '../../lib/useMyStore';
import { Shell } from '../../components/Shell';
import { Badge, Button, Card, EmptyState, SectionTitle, Spinner, Stat } from '../../components/ui';

export function StoreReports() {
  const { store, loading } = useMyStore();
  const [rows, setRows] = useState<StoreMetrics[]>([]);

  useEffect(() => {
    if (!store) return;
    let active = true;
    api.storeMetrics(store.id).then((data) => {
      if (active) setRows(data);
    });
    return () => {
      active = false;
    };
  }, [store]);

  if (loading) {
    return (
      <Shell>
        <Spinner />
      </Shell>
    );
  }

  if (!store) {
    return (
      <Shell>
        <EmptyState
          title="Sem loja"
          description="Crie a sua loja para consultar relatórios."
          action={
            <Link to="/app/criar-loja">
              <Button>Criar loja</Button>
            </Link>
          }
        />
      </Shell>
    );
  }

  const totals = rows.reduce(
    (acc, row) => ({
      impressions: acc.impressions + row.impressions,
      starts: acc.starts + row.starts,
      completions: acc.completions + row.completions,
      abandonments: acc.abandonments + row.abandonments,
      complaints: acc.complaints + row.complaints,
    }),
    { impressions: 0, starts: 0, completions: 0, abandonments: 0, complaints: 0 },
  );

  const completionRate = totals.starts > 0 ? Math.round((totals.completions / totals.starts) * 100) : 0;
  const abandonmentRate = totals.starts > 0 ? Math.round((totals.abandonments / totals.starts) * 100) : 0;

  return (
    <Shell>
      <h1 className="text-2xl font-bold text-navy-900">Relatórios</h1>
      <p className="mt-1 text-sm text-slate-600">
        Métricas observáveis por anúncio. Não exibimos estimativas nem métricas fictícias.
      </p>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Inícios" value={totals.starts} hint="Eventos de reprodução registados" />
        <Stat label="Conclusões" value={totals.completions} hint={`${completionRate}% dos inícios`} />
        <Stat label="Abandono" value={totals.abandonments} hint={`${abandonmentRate}% dos inícios`} />
        <Stat label="Reclamações" value={totals.complaints} hint="Reportadas pela audiência" />
      </div>

      {rows.length === 0 ? (
        <div className="mt-6">
          <EmptyState
            title="Sem métricas"
            description="As métricas aparecem quando os anúncios entram na distribuição. Crie e ative um anúncio aprovado."
            action={
              <Link to="/app/loja/anuncios">
                <Button variant="secondary">Gerir anúncios</Button>
              </Link>
            }
          />
        </div>
      ) : (
        <Card className="mt-6 overflow-hidden">
          <div className="px-5 pt-5">
            <SectionTitle title="Desempenho por anúncio" description="Dados acumulados desde a criação." />
          </div>
          <div className="table-wrap">
            <table className="w-full min-w-[760px]">
              <thead className="bg-slate-50">
                <tr>
                  <th className="th">Anúncio</th>
                  <th className="th">Estado</th>
                  <th className="th">Inícios</th>
                  <th className="th">Conclusões</th>
                  <th className="th">Conclusão</th>
                  <th className="th">Abandono</th>
                  <th className="th">Reclamações</th>
                  <th className="th">Tempo médio</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const rate = row.starts > 0 ? Math.round((row.completions / row.starts) * 100) : 0;
                  return (
                    <tr key={row.ad_id}>
                      <td className="td max-w-[240px] truncate font-medium">{row.ad_title}</td>
                      <td className="td">
                        <Badge label={AD_STATUS[row.status].label} tone={AD_STATUS[row.status].tone} />
                      </td>
                      <td className="td">{row.starts}</td>
                      <td className="td">{row.completions}</td>
                      <td className="td">{rate}%</td>
                      <td className="td">{row.abandonments}</td>
                      <td className="td">{row.complaints}</td>
                      <td className="td">{row.avg_watched_seconds}s</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="border-t border-slate-100 px-5 py-3 text-xs text-slate-500">
            Origem: eventos do player (início, conclusão, abandono) e reclamações da audiência. Tempos são aproximados ao
            segundo.
          </p>
        </Card>
      )}
    </Shell>
  );
}
