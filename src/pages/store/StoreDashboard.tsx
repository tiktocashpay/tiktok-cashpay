import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, BarChart3, CalendarClock, Eye, Landmark, Megaphone, Plus, Receipt } from 'lucide-react';
import type { Ad, AdReview, Sale, StoreDashboard as Dashboard } from '../../types';
import { api } from '../../lib/api';
import { AD_STATUS, COMMUNITY_STATUS, PAYOUT_STATUS, SALE_STATUS, STORE_STATUS, formatDate, formatMoney } from '../../lib/format';
import { useMyStore } from '../../lib/useMyStore';
import { Shell } from '../../components/Shell';
import { Metric, QuickAction } from '../../components/AppWidgets';
import { Alert, Badge, Button, Card, EmptyState, Progress, Skeleton } from '../../components/ui';

export function StoreDashboard() {
  const { store, loading } = useMyStore();
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [ads, setAds] = useState<Ad[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [reviews, setReviews] = useState<AdReview[]>([]);

  useEffect(() => {
    if (!store) return;
    let active = true;
    Promise.all([
      api.storeDashboard(store.id),
      api.listStoreAds(store.id),
      api.listSales(store.id),
      api.myReviews(store.id),
    ]).then(([dash, adRows, saleRows, reviewRows]) => {
      if (!active) return;
      setDashboard(dash);
      setAds(adRows);
      setSales(saleRows);
      setReviews(reviewRows);
    });
    return () => {
      active = false;
    };
  }, [store]);

  if (loading) {
    return (
      <Shell>
        <div className="space-y-5" aria-busy="true">
          <div className="flex items-start justify-between gap-3">
            <div>
              <Skeleton className="h-3 w-20" />
              <Skeleton className="mt-2 h-8 w-44" />
              <Skeleton className="mt-2 h-5 w-32 rounded-full" />
            </div>
            <div className="flex gap-2">
              <Skeleton className="h-10 w-24" />
              <Skeleton className="h-10 w-32" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, index) => (
              <Skeleton key={index} className="h-28 rounded-2xl" />
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {Array.from({ length: 4 }).map((_, index) => (
              <Skeleton key={index} className="h-20 rounded-2xl" />
            ))}
          </div>
          <div className="grid gap-4 lg:grid-cols-[1.25fr_1fr]">
            <Skeleton className="h-64 rounded-2xl" />
            <Skeleton className="h-64 rounded-2xl" />
          </div>
        </div>
      </Shell>
    );
  }

  if (!store || !dashboard) {
    return (
      <Shell>
        <EmptyState
          title="Ainda não tem loja"
          description="Crie a sua loja para gerir anúncios, vendas e recebimentos."
          action={
            <Link to="/app/criar-loja">
              <Button>Criar loja</Button>
            </Link>
          }
        />
      </Shell>
    );
  }

  const usage = store.ad_limit ? (dashboard.ads_active / store.ad_limit) * 100 : 0;
  const recentAds = ads.slice(0, 3);
  const recentSales = sales.slice(0, 3);
  const recentReviews = reviews.slice(0, 3);
  const adsLabel = store.is_house ? 'Anúncios da plataforma' : 'Anúncios de empresas';

  const actions = [
    { to: '/app/loja/anuncios', label: adsLabel, icon: <Megaphone className="h-5 w-5" /> },
    { to: '/app/loja/vendas', label: 'Vendas', icon: <Receipt className="h-5 w-5" /> },
    { to: '/app/loja/recebimentos', label: 'Receber', icon: <Landmark className="h-5 w-5" /> },
    { to: '/app/loja/relatorios', label: 'Relatórios', icon: <BarChart3 className="h-5 w-5" /> },
  ];

  return (
    <Shell>
      <section className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Minha loja</p>
          <h1 className="mt-1 text-2xl font-bold text-navy-900">{store.name}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <Badge label={STORE_STATUS[store.status].label} tone={STORE_STATUS[store.status].tone} />
            {store.community_status && (
              <Badge
                label={`Comunidade: ${COMMUNITY_STATUS[store.community_status].label}`}
                tone={COMMUNITY_STATUS[store.community_status].tone}
              />
            )}
            <span>{store.country}</span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to={`/loja/${store.slug}`}>
            <Button variant="secondary" size="sm">
              <Eye className="h-4 w-4" /> Página
            </Button>
          </Link>
          <Link to="/app/loja/anuncios">
            <Button size="sm">
              <Plus className="h-4 w-4" /> {store.is_house ? 'Anúncio da plataforma' : 'Anúncio de empresa'}
            </Button>
          </Link>
        </div>
      </section>

      {store.status !== 'active' && (
        <div className="mt-4">
          <Alert tone="warning">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold">Loja {STORE_STATUS[store.status].label}</p>
              <Link to="/app/perfil">
                <Button size="sm" variant="secondary">
                  Ver estado
                </Button>
              </Link>
            </div>
            {store.community_status && store.community_status !== 'approved' && (
              <p className="mt-2 text-xs">
                Comunidade {COMMUNITY_STATUS[store.community_status].label.toLowerCase()}. A loja é ativada depois
                da verificação pela equipa.
              </p>
            )}
          </Alert>
        </div>
      )}

      {!dashboard.subscription_active && (
        <div className="mt-4">
          <Alert tone="danger">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold">Assinatura expirada</p>
              <Link to="/app/assinatura">
                <Button size="sm" variant="secondary">
                  Renovar
                </Button>
              </Link>
            </div>
          </Alert>
        </div>
      )}

      {dashboard.payout_status !== 'verified' && (
        <div className="mt-4">
          <Alert tone="info">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold">
                Recebimentos: {dashboard.payout_status ? PAYOUT_STATUS[dashboard.payout_status].label : 'Pendente'}
              </p>
              <Link to="/app/loja/recebimentos">
                <Button size="sm" variant="secondary">
                  Configurar
                </Button>
              </Link>
            </div>
          </Alert>
        </div>
      )}

      <section className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Metric
          label="Anúncios"
          value={`${dashboard.ads_active}/${store.ad_limit}`}
          hint={`${dashboard.ads_pending} em revisão`}
          icon={<Megaphone className="h-4 w-4" />}
        />
        <Metric
          label="Vendas"
          value={dashboard.sales_confirmed}
          hint={formatMoney(dashboard.sales_total, dashboard.currency)}
          icon={<Receipt className="h-4 w-4" />}
        />
        <Metric
          label="Receber"
          value={dashboard.payout_status ? PAYOUT_STATUS[dashboard.payout_status].label : 'Pendente'}
          hint="Conta da loja"
          icon={<Landmark className="h-4 w-4" />}
        />
        <Metric
          label="Assinatura"
          value={dashboard.subscription_active ? 'Ativa' : 'Expirada'}
          hint={dashboard.subscription_expires_at ? `Até ${formatDate(dashboard.subscription_expires_at)}` : 'Sem período'}
          icon={<CalendarClock className="h-4 w-4" />}
        />
      </section>

      <section className="mt-4">
        <h2 className="mb-2 text-sm font-semibold text-navy-900">Ações rápidas</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {actions.map((action) => (
            <QuickAction key={action.to} {...action} />
          ))}
        </div>
      </section>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1.25fr_1fr]">
        <Card className="p-4 sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-navy-900">Capacidade</h2>
            <Link to="/app/loja/anuncios" className="text-xs font-semibold text-navy-700 hover:underline">
              Gerir
            </Link>
          </div>
          <p className="mt-3 text-2xl font-extrabold text-navy-900">
            {dashboard.ads_active}
            <span className="text-sm font-medium text-slate-500"> / {store.ad_limit}</span>
          </p>
          <div className="mt-2">
            <Progress value={usage} />
          </div>
          {usage >= 100 ? (
            <p className="mt-2 flex items-center gap-1 text-xs font-medium text-[#be123c]">
              <AlertTriangle className="h-3.5 w-3.5" /> Limite atingido
            </p>
          ) : (
            <p className="mt-2 text-xs text-slate-500">{dashboard.ads_pending} em revisão</p>
          )}

          <div className="mt-4 border-t border-slate-100 pt-3">
            {recentAds.length === 0 ? (
              <p className="text-sm text-slate-500">Ainda não criou anúncios.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {recentAds.map((ad) => (
                  <li key={ad.id} className="flex items-center justify-between gap-3 py-2">
                    <p className="min-w-0 truncate text-sm font-medium text-navy-900">{ad.title}</p>
                    <Badge label={AD_STATUS[ad.status].label} tone={AD_STATUS[ad.status].tone} />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>

        <Card className="p-4 sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-navy-900">Vendas</h2>
            <Link to="/app/loja/vendas" className="text-xs font-semibold text-navy-700 hover:underline">
              Ver
            </Link>
          </div>
          {recentSales.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500">Sem vendas registadas.</p>
          ) : (
            <ul className="mt-2 divide-y divide-slate-100">
              {recentSales.map((sale) => (
                <li key={sale.id} className="py-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-sm font-medium text-navy-900">{sale.buyer_name}</p>
                    <Badge label={SALE_STATUS[sale.status].label} tone={SALE_STATUS[sale.status].tone} />
                  </div>
                  <p className="text-xs text-slate-500">
                    {formatMoney(sale.amount, sale.currency)} · {formatDate(sale.created_at)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {recentReviews.length > 0 && (
        <Card className="mt-4 p-4 sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-navy-900">Moderação</h2>
            <Link to="/app/loja/anuncios" className="text-xs font-semibold text-navy-700 hover:underline">
              {adsLabel}
            </Link>
          </div>
          <ul className="mt-2 divide-y divide-slate-100">
            {recentReviews.map((review) => (
              <li key={review.id} className="py-2 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-medium text-navy-900">{review.ad_title}</p>
                  <Badge
                    label={review.decision === 'approved' ? 'Aprovado' : review.decision === 'rejected' ? 'Rejeitado' : 'Alterações pedidas'}
                    tone={review.decision === 'approved' ? 'success' : review.decision === 'rejected' ? 'danger' : 'warning'}
                  />
                </div>
                <p className="mt-0.5 text-xs text-slate-500">
                  {formatDate(review.created_at)} · {review.reviewer_name} — {review.reason}
                </p>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </Shell>
  );
}
