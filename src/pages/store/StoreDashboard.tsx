import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowRight, Eye, Megaphone, Receipt, Wallet } from 'lucide-react';
import type { Ad, AdReview, Sale, StoreDashboard as Dashboard } from '../../types';
import { api } from '../../lib/api';
import { AD_STATUS, PAYOUT_STATUS, SALE_STATUS, STORE_STATUS, formatDate, formatMoney } from '../../lib/format';
import { useMyStore } from '../../lib/useMyStore';
import { Shell } from '../../components/Shell';
import { Alert, Badge, Button, Card, EmptyState, Progress, SectionTitle, Spinner, Stat } from '../../components/ui';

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
        <Spinner />
      </Shell>
    );
  }

  if (!store || !dashboard) {
    return (
      <Shell>
        <EmptyState
          title="Ainda não tem loja"
          description="Crie a sua loja para aceder ao painel de anúncios, vendas e recebimentos."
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
  const recentAds = ads.slice(0, 4);
  const recentSales = sales.slice(0, 4);

  return (
    <Shell>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">{store.name}</h1>
          <p className="mt-1 flex items-center gap-2 text-sm text-slate-600">
            <Badge label={STORE_STATUS[store.status].label} tone={STORE_STATUS[store.status].tone} />
            {store.country}
          </p>
        </div>
        <Link to={`/loja/${store.slug}`}>
          <Button variant="secondary" size="sm">
            <Eye className="h-4 w-4" /> Ver página pública
          </Button>
        </Link>
      </div>

      {store.status !== 'active' && (
        <div className="mt-4">
          <Alert tone="warning">
            <p className="font-semibold">Loja não está ativa</p>
            <p className="mt-1">
              {store.status === 'under_review'
                ? 'A assinatura está em verificação. Só depois da confirmação poderá criar e ativar anúncios.'
                : 'Regularize o estado da loja com a administração para voltar a publicar.'}
            </p>
          </Alert>
        </div>
      )}

      {!dashboard.subscription_active && (
        <div className="mt-4">
          <Alert tone="danger">
            <p className="font-semibold">Assinatura expirada</p>
            <p className="mt-1">
              A loja mantém o histórico, mas não pode ativar novos anúncios até a assinatura ser renovada.
              Contacte a administração para renovar o semestre.
            </p>
          </Alert>
        </div>
      )}

      {dashboard.payout_status !== 'verified' && (
        <div className="mt-4">
          <Alert tone="info">
            <p className="flex items-center gap-2 font-semibold">
              <Wallet className="h-4 w-4" /> Conta de recepção{' '}
              {dashboard.payout_status ? PAYOUT_STATUS[dashboard.payout_status].label : 'não submetida'}
            </p>
            <p className="mt-1">As vendas são pagas diretamente à loja. Verifique a conta de recepção.</p>
            <Link to="/app/loja/recebimentos" className="mt-2 inline-block">
              <Button size="sm" variant="secondary">
                Configurar recebimentos
              </Button>
            </Link>
          </Alert>
        </div>
      )}

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Anúncios ativos" value={`${dashboard.ads_active}/${store.ad_limit}`} hint={`${dashboard.ads_pending} em revisão`} />
        <Stat label="Vendas confirmadas" value={dashboard.sales_confirmed} hint={formatMoney(dashboard.sales_total, dashboard.currency)} />
        <Stat label="Conta de recepção" value={dashboard.payout_status ? PAYOUT_STATUS[dashboard.payout_status].label : 'Pendente'} hint="Verificação da plataforma" />
        <Stat
          label="Assinatura"
          value={
            dashboard.subscription_expires_at
              ? dashboard.subscription_active
                ? 'Ativa'
                : 'Expirada'
              : 'Não aplicável'
          }
          hint={dashboard.subscription_expires_at ? `Até ${formatDate(dashboard.subscription_expires_at)}` : 'Sem período definido'}
        />
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <Card className="p-5">
          <SectionTitle
            title="Capacidade"
            description="O limite é aplicado no servidor ao ativar anúncios."
            action={
              <Link to="/app/loja/anuncios">
                <Button size="sm" variant="secondary">
                  Gerir anúncios
                </Button>
              </Link>
            }
          />
          <div className="flex items-center justify-between text-sm">
            <span className="text-slate-600">{dashboard.ads_active} anúncios ativos</span>
            <span className="font-semibold text-navy-900">{store.ad_limit} máximo</span>
          </div>
          <div className="mt-2">
            <Progress value={usage} />
          </div>
          {usage >= 100 && (
            <p className="mt-2 flex items-center gap-1 text-xs font-medium text-amber-700">
              <AlertTriangle className="h-3.5 w-3.5" /> Limite atingido. Pause um anúncio ou peça aumento.
            </p>
          )}

          <div className="mt-6">
            <p className="text-sm font-semibold text-navy-900">Anúncios recentes</p>
            {recentAds.length === 0 ? (
              <p className="mt-2 text-sm text-slate-500">Ainda não criou anúncios.</p>
            ) : (
              <ul className="mt-2 divide-y divide-slate-100">
                {recentAds.map((ad) => (
                  <li key={ad.id} className="flex items-center justify-between gap-3 py-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-navy-900">{ad.title}</p>
                      <p className="text-xs text-slate-500">
                        {ad.category} · {formatMoney(ad.price, ad.currency)}
                      </p>
                    </div>
                    <Badge label={AD_STATUS[ad.status].label} tone={AD_STATUS[ad.status].tone} />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>

        <Card className="p-5">
          <SectionTitle title="Vendas" description="Registo para auditoria." />
          {recentSales.length === 0 ? (
            <p className="text-sm text-slate-500">Sem vendas registadas.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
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
          <Link to="/app/loja/vendas" className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-navy-800 hover:underline">
            Ver todas as vendas <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </Card>
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <Link to="/app/loja/anuncios" className="card flex items-center gap-3 p-4 hover:border-navy-300">
          <Megaphone className="h-5 w-5 text-navy-800" />
          <span className="text-sm font-medium text-navy-900">Criar anúncio</span>
          <ArrowRight className="ml-auto h-4 w-4 text-slate-400" />
        </Link>
        <Link to="/app/loja/vendas" className="card flex items-center gap-3 p-4 hover:border-navy-300">
          <Receipt className="h-5 w-5 text-navy-800" />
          <span className="text-sm font-medium text-navy-900">Registar venda</span>
          <ArrowRight className="ml-auto h-4 w-4 text-slate-400" />
        </Link>
        <Link to="/app/loja/recebimentos" className="card flex items-center gap-3 p-4 hover:border-navy-300">
          <Wallet className="h-5 w-5 text-navy-800" />
          <span className="text-sm font-medium text-navy-900">Conta de recepção</span>
          <ArrowRight className="ml-auto h-4 w-4 text-slate-400" />
        </Link>
      </div>

      {reviews.length > 0 && (
        <Card className="mt-6 p-5">
          <SectionTitle title="Histórico de moderação" description="Decisões da revisão central." />
          <ul className="divide-y divide-slate-100">
            {reviews.map((review) => (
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
