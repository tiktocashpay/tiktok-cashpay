import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Flag } from 'lucide-react';
import type { DistributionEventRow } from '../../types';
import { api } from '../../lib/api';
import { qualityFromCounts } from '../../lib/domain';
import { formatDateTime } from '../../lib/format';
import { Shell } from '../../components/Shell';
import { Alert, Badge, Button, Card, EmptyState, PageHeader, SectionTitle, Stat, TableSkeleton } from '../../components/ui';

interface Aggregated {
  ad_id: string;
  ad_title: string;
  store_name: string;
  starts: number;
  completes: number;
  abandons: number;
  complaints: number;
}

export function AdminQuality() {
  const [events, setEvents] = useState<DistributionEventRow[] | null>(null);

  useEffect(() => {
    let active = true;
    api
      .adminDistributions(500)
      .then((rows) => {
        if (active) setEvents(rows);
      })
      .catch(() => setEvents([]));
    return () => {
      active = false;
    };
  }, []);

  if (events === null) {
    return (
      <Shell>
        <TableSkeleton columns={6} rows={5} />
      </Shell>
    );
  }

  const map = new Map<string, Aggregated>();
  for (const event of events) {
    const entry =
      map.get(event.ad_id) ??
      {
        ad_id: event.ad_id,
        ad_title: event.ad_title,
        store_name: event.store_name,
        starts: 0,
        completes: 0,
        abandons: 0,
        complaints: 0,
      };
    if (event.event === 'start') entry.starts += 1;
    if (event.event === 'complete') entry.completes += 1;
    if (event.event === 'abandon') entry.abandons += 1;
    if (event.event === 'complaint') entry.complaints += 1;
    map.set(event.ad_id, entry);
  }
  const rows = [...map.values()].sort((a, b) => b.starts - a.starts);
  const complaints = events.filter((event) => event.event === 'complaint').slice(0, 10);
  const totalStarts = rows.reduce((sum, row) => sum + row.starts, 0);
  const cappedCompletes = rows.reduce((sum, row) => sum + (row.starts > 0 ? Math.min(row.completes, row.starts) : 0), 0);

  return (
    <Shell>
      <PageHeader
        eyebrow="Operação"
        title="Qualidade"
        description="Retenção e reclamações observáveis. Anúncios abaixo da qualidade mínima perdem prioridade na distribuição."
      />

      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
        <Stat label="Inícios observados" value={totalStarts} />
        <Stat
          label="Taxa de conclusão"
          value={totalStarts ? `${Math.round((cappedCompletes / totalStarts) * 100)}%` : '—'}
          hint="Conclusões / inícios"
        />
        <div className="col-span-2 sm:col-span-1">
          <Stat label="Reclamações" value={events.filter((event) => event.event === 'complaint').length} />
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="mt-6">
          <EmptyState
            title="Sem dados de distribuição"
            description="Os indicadores aparecem quando existirem eventos do player."
            action={
              <Link to="/admin/distribuicao">
                <Button variant="secondary">Configurar distribuição</Button>
              </Link>
            }
          />
        </div>
      ) : (
        <Card className="mt-6 overflow-hidden">
          <div className="px-5 pt-5">
            <SectionTitle title="Por anúncio" description="Calculado a partir dos eventos registados." />
          </div>
          <div className="hidden md:block table-wrap">
            <table className="w-full min-w-[720px]">
              <thead className="bg-slate-50">
                <tr>
                  <th className="th">Anúncio</th>
                  <th className="th">Loja</th>
                  <th className="th">Inícios</th>
                  <th className="th">Conclusões</th>
                  <th className="th">Abandono</th>
                  <th className="th">Reclamações</th>
                  <th className="th">Qualidade</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const score = qualityFromCounts(row.starts, row.completes, row.complaints);
                  return (
                    <tr key={row.ad_id}>
                      <td className="td max-w-[240px] truncate font-medium">{row.ad_title}</td>
                      <td className="td">{row.store_name}</td>
                      <td className="td">{row.starts}</td>
                      <td className="td">{row.completes}</td>
                      <td className="td">{row.abandons}</td>
                      <td className="td">{row.complaints}</td>
                      <td className="td">
                        <Badge
                          label={score.toFixed(2)}
                          tone={score >= 0.35 ? 'success' : 'warning'}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="divide-y divide-slate-100 md:hidden">
            {rows.map((row) => {
              const score = qualityFromCounts(row.starts, row.completes, row.complaints);
              return (
                <div key={row.ad_id} className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-navy-900">{row.ad_title}</p>
                      <p className="truncate text-xs text-slate-500">{row.store_name}</p>
                    </div>
                    <Badge label={score.toFixed(2)} tone={score >= 0.35 ? 'success' : 'warning'} />
                  </div>
                  <dl className="mt-3 grid grid-cols-4 gap-2 text-xs">
                    <div>
                      <dt className="text-slate-500">Inícios</dt>
                      <dd className="mt-1 font-semibold text-navy-900">{row.starts}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Conclusões</dt>
                      <dd className="mt-1 font-semibold text-navy-900">{row.completes}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Abandono</dt>
                      <dd className="mt-1 font-semibold text-navy-900">{row.abandons}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Reclamações</dt>
                      <dd className="mt-1 font-semibold text-navy-900">{row.complaints}</dd>
                    </div>
                  </dl>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      <Card className="mt-6 p-5">
        <SectionTitle title="Reclamações recentes" description="Sinalizações da audiência para revisão." />
        {complaints.length === 0 ? (
          <p className="text-sm text-slate-500">Sem reclamações registadas.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {complaints.map((event) => (
              <li key={event.id} className="flex items-start gap-2 py-2 text-sm">
                <Flag className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <div>
                  <p className="font-medium text-navy-900">{event.ad_title}</p>
                  <p className="text-xs text-slate-500">
                    {event.store_name} · {formatDateTime(event.created_at)}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <div className="mt-4">
        <Alert tone="info">
          Métricas refletem apenas eventos tecnicamente observáveis. Não representam alcance real nem garantia de
          resultados.
        </Alert>
      </div>
    </Shell>
  );
}
