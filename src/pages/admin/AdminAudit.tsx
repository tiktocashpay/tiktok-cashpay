import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import type { AuditLog } from '../../types';
import { api } from '../../lib/api';
import { formatDateTime } from '../../lib/format';
import { Shell } from '../../components/Shell';
import { Badge, Card, PageHeader, Select, TableSkeleton, TextInput } from '../../components/ui';

export function AdminAudit() {
  const [logs, setLogs] = useState<AuditLog[] | null>(null);
  const [query, setQuery] = useState('');
  const [entity, setEntity] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  useEffect(() => {
    let active = true;
    api
      .adminAudit()
      .then((rows) => {
        if (active) setLogs(rows);
      })
      .catch(() => setLogs([]));
    return () => {
      active = false;
    };
  }, []);

  if (logs === null) {
    return (
      <Shell>
        <TableSkeleton columns={7} rows={5} />
      </Shell>
    );
  }

  const term = query.trim().toLowerCase();
  const entities = [...new Set(logs.map((log) => log.entity))].sort();
  const filtered = logs.filter((log) => {
    if (entity && log.entity !== entity) return false;
    if (from && log.created_at.slice(0, 10) < from) return false;
    if (to && log.created_at.slice(0, 10) > to) return false;
    if (!term) return true;
    return (
      log.action.toLowerCase().includes(term) ||
      log.entity.toLowerCase().includes(term) ||
      log.actor_name.toLowerCase().includes(term) ||
      (log.entity_id ?? '').toLowerCase().includes(term) ||
      (log.reason ?? '').toLowerCase().includes(term)
    );
  });

  return (
    <Shell>
      <PageHeader
        eyebrow="Sistema"
        title="Auditoria"
        description="Registo de operações sensíveis: ator, ação, entidade, motivo e antes/depois."
      />

      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-[1.6fr_1fr_1fr_1fr]">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <TextInput
            className="pl-9"
            placeholder="Ação, ator, motivo ou identificador"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            aria-label="Pesquisar auditoria"
          />
        </div>
        <Select value={entity} onChange={(event) => setEntity(event.target.value)} aria-label="Entidade">
          <option value="">Todas as entidades</option>
          {entities.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </Select>
        <TextInput
          type="date"
          value={from}
          onChange={(event) => setFrom(event.target.value)}
          aria-label="Data inicial"
        />
        <TextInput type="date" value={to} onChange={(event) => setTo(event.target.value)} aria-label="Data final" />
      </div>
      {(query || entity || from || to) && (
        <button
          type="button"
          onClick={() => {
            setQuery('');
            setEntity('');
            setFrom('');
            setTo('');
          }}
          className="mt-2 text-sm font-medium text-navy-800 hover:underline"
        >
          Limpar filtros
        </button>
      )}

      <Card className="mt-6 overflow-hidden">
        <div className="hidden md:block table-wrap">
          <table className="w-full min-w-[880px]">
            <thead className="bg-slate-50">
              <tr>
                <th className="th">Quando</th>
                <th className="th">Ator</th>
                <th className="th">Ação</th>
                <th className="th">Entidade</th>
                <th className="th">Motivo</th>
                <th className="th">Alteração</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((log) => (
                <tr key={log.id}>
                  <td className="td text-slate-500">{formatDateTime(log.created_at)}</td>
                  <td className="td">{log.actor_name}</td>
                  <td className="td">
                    <Badge label={log.action} tone="info" />
                  </td>
                  <td className="td text-xs text-slate-600">{log.entity}</td>
                  <td className="td max-w-[260px] whitespace-normal text-xs text-slate-600">{log.reason ?? '—'}</td>
                  <td className="td text-xs text-slate-500">
                    <details>
                      <summary className="cursor-pointer text-navy-800">ver</summary>
                      <pre className="mt-1 max-w-xs overflow-x-auto rounded bg-slate-50 p-2 text-[11px]">
                        {JSON.stringify({ before: log.before, after: log.after }, null, 2)}
                      </pre>
                    </details>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="divide-y divide-slate-100 md:hidden">
          {filtered.map((log) => (
            <div key={log.id} className="p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate font-semibold text-navy-900">{log.actor_name}</p>
                  <p className="mt-0.5 text-xs text-slate-500">{formatDateTime(log.created_at)}</p>
                </div>
                <Badge label={log.action} tone="info" />
              </div>
              <p className="mt-2 font-mono text-xs text-slate-600">{log.entity}</p>
              <p className="mt-1 text-sm leading-relaxed text-slate-600">{log.reason ?? '—'}</p>
              <details className="mt-3 border-t border-slate-100 pt-3">
                <summary className="cursor-pointer text-xs font-semibold text-navy-800">Ver alteração</summary>
                <pre className="mt-2 max-w-full overflow-x-auto rounded bg-slate-50 p-2 text-[11px]">
                  {JSON.stringify({ before: log.before, after: log.after }, null, 2)}
                </pre>
              </details>
            </div>
          ))}
        </div>
        {filtered.length === 0 && <p className="px-5 py-6 text-sm text-slate-500">Sem registos para a pesquisa.</p>}
      </Card>
    </Shell>
  );
}
