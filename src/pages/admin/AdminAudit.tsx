import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import type { AuditLog } from '../../types';
import { api } from '../../lib/api';
import { formatDateTime } from '../../lib/format';
import { Shell } from '../../components/Shell';
import { Badge, Card, Spinner, TextInput } from '../../components/ui';

export function AdminAudit() {
  const [logs, setLogs] = useState<AuditLog[] | null>(null);
  const [query, setQuery] = useState('');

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
        <Spinner />
      </Shell>
    );
  }

  const term = query.trim().toLowerCase();
  const filtered = logs.filter((log) => {
    if (!term) return true;
    return (
      log.action.toLowerCase().includes(term) ||
      log.entity.toLowerCase().includes(term) ||
      log.actor_name.toLowerCase().includes(term) ||
      (log.reason ?? '').toLowerCase().includes(term)
    );
  });

  return (
    <Shell>
      <h1 className="text-2xl font-bold text-navy-900">Auditoria</h1>
      <p className="mt-1 text-sm text-slate-600">
        Registo de operações sensíveis: ator, ação, entidade, motivo e antes/depois.
      </p>

      <div className="relative mt-5 max-w-md">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <TextInput
          className="pl-9"
          placeholder="Pesquisar por ação, entidade, ator ou motivo"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          aria-label="Pesquisar auditoria"
        />
      </div>

      <Card className="mt-6 overflow-hidden">
        <div className="table-wrap">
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
        {filtered.length === 0 && <p className="px-5 py-6 text-sm text-slate-500">Sem registos para a pesquisa.</p>}
      </Card>
    </Shell>
  );
}
