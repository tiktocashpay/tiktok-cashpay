import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  CalendarClock,
  CreditCard,
  History,
  Landmark,
  Megaphone,
  Receipt,
  ShoppingBag,
  Store as StoreIcon,
  UserRound,
} from 'lucide-react';
import type { JoinPayment, Store, StoreDashboard } from '../../types';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { countryOption } from '../../lib/config';
import {
  JOIN_STATUS,
  PAYOUT_STATUS,
  STORE_STATUS,
  formatDate,
  formatMoney,
  relativeTime,
} from '../../lib/format';
import { usePricing } from '../../lib/pricing';
import { Shell } from '../../components/Shell';
import { Metric, QuickAction } from '../../components/AppWidgets';
import { Alert, Button, Card, Progress, Skeleton } from '../../components/ui';

export function OverviewDashboard() {
  const { user } = useAuth();
  const { format: formatLocalPrice } = usePricing();
  const selectedCountry = countryOption(user?.country ?? '');
  const [stores, setStores] = useState<Store[]>([]);
  const [payments, setPayments] = useState<JoinPayment[]>([]);
  const [dashboard, setDashboard] = useState<StoreDashboard | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      const [storeRows, paymentRows] = await Promise.all([api.myStores(), api.myJoinPayments()]);
      const firstStore = storeRows[0] ?? null;
      const dash = firstStore ? await api.storeDashboard(firstStore.id).catch(() => null) : null;
      if (!active) return;
      setStores(storeRows);
      setPayments(paymentRows);
      setDashboard(dash);
    }
    void load().catch(() => undefined).finally(() => {
      if (active) setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <Shell>
        <div className="space-y-5" aria-busy="true">
          <div>
            <Skeleton className="h-3 w-16" />
            <Skeleton className="mt-2 h-8 w-48" />
            <Skeleton className="mt-2 h-4 w-64" />
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {Array.from({ length: 4 }).map((_, index) => (
              <Skeleton key={index} className="h-20 rounded-2xl" />
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, index) => (
              <Skeleton key={index} className="h-28 rounded-2xl" />
            ))}
          </div>
          <div className="grid gap-4 lg:grid-cols-[1.25fr_1fr]">
            <Skeleton className="h-56 rounded-2xl" />
            <Skeleton className="h-56 rounded-2xl" />
          </div>
        </div>
      </Shell>
    );
  }

  const store = stores[0] ?? null;
  const payment = payments[0] ?? null;
  const firstName = user?.full_name.trim().split(' ')[0] || user?.email.split('@')[0] || 'bem-vindo';
  const pendingPayment = payment && payment.status !== 'confirmed' ? payment : null;

  const actions = store
    ? [
        { to: '/app/loja/anuncios', label: store.is_house ? 'Anúncios da plataforma' : 'Anúncios de empresas', icon: <Megaphone className="h-5 w-5" /> },
        { to: '/app/loja/vendas', label: 'Vendas', icon: <Receipt className="h-5 w-5" /> },
        { to: '/app/loja/recebimentos', label: 'Receber', icon: <Landmark className="h-5 w-5" /> },
        { to: '/app/loja/relatorios', label: 'Relatórios', icon: <BarChart3 className="h-5 w-5" /> },
      ]
    : [
        { to: '/app/assinatura', label: 'Assinatura', icon: <CreditCard className="h-5 w-5" /> },
        { to: '/app/atividade', label: 'Atividade', icon: <History className="h-5 w-5" /> },
        { to: '/mercado', label: 'Marketplace', icon: <ShoppingBag className="h-5 w-5" /> },
        { to: '/app/perfil', label: 'Perfil', icon: <UserRound className="h-5 w-5" /> },
      ];

  return (
    <Shell>
      <section className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Visão geral</p>
          <h1 className="mt-1 text-2xl font-bold text-navy-900">Olá, {firstName}</h1>
          <p className="mt-1 text-sm text-slate-500">
            {store ? `${store.name} · ${STORE_STATUS[store.status].label}` : 'A sua conta TikTok CashPay'}
            {selectedCountry ? ` · ${selectedCountry.flag} ${selectedCountry.code} ${selectedCountry.name} · ${user?.currency ?? selectedCountry.currency}` : ''}
          </p>
        </div>
        {store && (
          <Link to="/app/loja">
            <Button size="sm">
              <StoreIcon className="h-4 w-4" /> Painel
            </Button>
          </Link>
        )}
      </section>

      {pendingPayment && (
        <div className="mt-4">
          <Alert tone={pendingPayment.status === 'rejected' ? 'danger' : 'warning'}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold">Assinatura: {JOIN_STATUS[pendingPayment.status].label}</p>
              <Link to="/app/assinatura">
                <Button size="sm" variant="secondary">
                  Resolver
                </Button>
              </Link>
            </div>
          </Alert>
        </div>
      )}

      <section className="mt-5">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-navy-900">Ações rápidas</h2>
          <Link to="/app/atividade" className="text-xs font-semibold text-navy-700 hover:underline">
            Atividade
          </Link>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {actions.map((action) => (
            <QuickAction key={action.to} {...action} />
          ))}
        </div>
      </section>

      {!store && (
        <Card className="mt-5 overflow-hidden border-0 bg-[#050507] p-5 text-white">
          <div className="flex items-center justify-between gap-3">
            <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-xs font-semibold text-[#25f4ee]">Ativar loja</span>
            <span className="text-xs text-slate-300">6 meses</span>
          </div>
          <p className="mt-3 text-3xl font-extrabold">{formatLocalPrice(25)}</p>
          <div className="mt-3 grid grid-cols-3 gap-2 text-[11px] font-medium text-slate-300">
            <span>1. Pedido</span>
            <span>2. Pagamento</span>
            <span>3. Comprovativo</span>
          </div>
          <Link to="/app/criar-loja" className="mt-4 block">
            <Button className="w-full bg-[#fe2c55] text-white hover:bg-[#ff3d63]">
              Começar pedido <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
        </Card>
      )}

      {store && dashboard && (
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
      )}

      {store && (
        <div className="mt-4 grid gap-4 lg:grid-cols-[1.25fr_1fr]">
          <Card className="p-4 sm:p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-navy-900">Capacidade</h2>
              <Link to="/app/loja/anuncios" className="text-xs font-semibold text-navy-700 hover:underline">
                Gerir
              </Link>
            </div>
            <p className="mt-3 text-2xl font-extrabold text-navy-900">
              {dashboard?.ads_active ?? store.active_ads}
              <span className="text-sm font-medium text-slate-500"> / {store.ad_limit}</span>
            </p>
            <div className="mt-2">
              <Progress
                value={store.ad_limit ? ((dashboard?.ads_active ?? store.active_ads) / store.ad_limit) * 100 : 0}
              />
            </div>
            <p className="mt-2 text-xs text-slate-500">{dashboard?.ads_pending ?? 0} em revisão</p>
          </Card>

          <Card className="p-4 sm:p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-navy-900">Atividade</h2>
              <Link to="/app/atividade" className="text-xs font-semibold text-navy-700 hover:underline">
                Ver
              </Link>
            </div>
            {payments.length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">Sem novidades.</p>
            ) : (
              <ul className="mt-2 divide-y divide-slate-100">
                {payments.slice(0, 3).map((item) => (
                  <li key={item.id} className="flex items-center justify-between gap-2 py-2 text-xs">
                    <span className="truncate text-slate-600">{JOIN_STATUS[item.status].label}</span>
                    <span className="shrink-0 text-slate-500">{relativeTime(item.created_at)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}
    </Shell>
  );
}
