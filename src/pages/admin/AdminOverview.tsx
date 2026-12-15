import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ClipboardCheck, CreditCard, Store, Wallet } from 'lucide-react';
import type { AdminOverview as OverviewData, Ad, JoinPayment } from '../../types';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { JOIN_STATUS, formatUsd, relativeTime } from '../../lib/format';
import { Shell } from '../../components/Shell';
import { Badge, Button, Card, SectionTitle, Spinner, Stat } from '../../components/ui';

export function AdminOverview() {
  const { user } = useAuth();
  const canFinance = Boolean(user?.roles.some((role) => role === 'admin' || role === 'finance'));
  const [data, setData] = useState<OverviewData | null>(null);
  const [payments, setPayments] = useState<JoinPayment[]>([]);
  const [queue, setQueue] = useState<Ad[]>([]);

  useEffect(() => {
    let active = true;
    Promise.all([
      api.adminOverview(),
      canFinance ? api.adminJoinPayments() : Promise.resolve([]),
      api.adminModerationQueue(),
    ]).then(([overview, rows, ads]) => {
      if (!active) return;
      setData(overview);
      setPayments(rows);
      setQueue(ads);
    });
    return () => {
      active = false;
    };
  }, [canFinance]);

  if (!data) {
    return (
      <Shell>
        <Spinner />
      </Shell>
    );
  }

  const pendingPayments = payments.filter((p) => ['proof_submitted', 'under_review'].includes(p.status)).slice(0, 4);

  return (
    <Shell>
      <h1 className="text-2xl font-bold text-navy-900">Resumo da plataforma</h1>
      <p className="mt-1 text-sm text-slate-600">Lojas, assinaturas, moderação e distribuição num só lugar.</p>

      <div className={`mt-6 grid gap-4 sm:grid-cols-2 ${canFinance ? 'lg:grid-cols-4' : 'lg:grid-cols-3'}`}>
        <Stat label="Lojas ativas" value={data.active_stores} hint={`${data.pending_stores} pedidos pendentes`} />
        <Stat label="Anúncios ativos" value={data.active_ads} hint={`${data.ads_in_review} em revisão`} />
        {canFinance && (
          <Stat label="Assinaturas confirmadas" value={formatUsd(data.join_confirmed_usd)} hint={`${data.pending_payments} por verificar`} />
        )}
        <Stat label="Distribuições 24h" value={data.distributions_24h} hint={`${data.open_complaints} reclamações acumuladas`} />
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        {canFinance && (
        <Card className="p-5">
          <SectionTitle
            title="Pagamentos por verificar"
            description="Confirmação exige evidência verificável."
            action={
              <Link to="/admin/pagamentos">
                <Button size="sm" variant="secondary">
                  Abrir fila
                </Button>
              </Link>
            }
          />
          {pendingPayments.length === 0 ? (
            <p className="text-sm text-slate-500">Sem pagamentos pendentes.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {pendingPayments.map((payment) => (
                <li key={payment.id} className="flex items-center justify-between gap-2 py-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-navy-900">{payment.store_name}</p>
                    <p className="text-xs text-slate-500">
                      {formatUsd(payment.amount_usd)} · {payment.reference || 'sem referência'} · {relativeTime(payment.created_at)}
                    </p>
                  </div>
                  <Badge label={JOIN_STATUS[payment.status].label} tone={JOIN_STATUS[payment.status].tone} />
                </li>
              ))}
            </ul>
          )}
        </Card>
        )}

        <Card className={`p-5${canFinance ? '' : ' lg:col-span-2'}`}>
          <SectionTitle
            title="Anúncios em moderação"
            description="Verifique link, reprodução e direitos de utilização."
            action={
              <Link to="/admin/moderacao">
                <Button size="sm" variant="secondary">
                  Abrir fila
                </Button>
              </Link>
            }
          />
          {queue.length === 0 ? (
            <p className="text-sm text-slate-500">Sem anúncios pendentes.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {queue.slice(0, 4).map((ad) => (
                <li key={ad.id} className="flex items-center justify-between gap-2 py-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-navy-900">{ad.title}</p>
                    <p className="text-xs text-slate-500">
                      {ad.store_name} · {ad.category}
                    </p>
                  </div>
                  <Badge label="Em revisão" tone="info" />
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <Link to="/admin/lojas" className="card flex items-center gap-3 p-4 hover:border-navy-300">
          <Store className="h-5 w-5 text-navy-800" />
          <span className="text-sm font-medium text-navy-900">Gerir lojas</span>
          <ArrowRight className="ml-auto h-4 w-4 text-slate-400" />
        </Link>
        {canFinance && (
          <Link to="/admin/pagamentos" className="card flex items-center gap-3 p-4 hover:border-navy-300">
            <CreditCard className="h-5 w-5 text-navy-800" />
            <span className="text-sm font-medium text-navy-900">Verificar assinaturas</span>
            <ArrowRight className="ml-auto h-4 w-4 text-slate-400" />
          </Link>
        )}
        {canFinance && (
          <Link to="/admin/financas" className="card flex items-center gap-3 p-4 hover:border-navy-300">
            <Wallet className="h-5 w-5 text-navy-800" />
            <span className="text-sm font-medium text-navy-900">Abrir finanças</span>
            <ArrowRight className="ml-auto h-4 w-4 text-slate-400" />
          </Link>
        )}
        <Link to="/admin/moderacao" className="card flex items-center gap-3 p-4 hover:border-navy-300">
          <ClipboardCheck className="h-5 w-5 text-navy-800" />
          <span className="text-sm font-medium text-navy-900">Moderar anúncios</span>
          <ArrowRight className="ml-auto h-4 w-4 text-slate-400" />
        </Link>
      </div>
    </Shell>
  );
}
