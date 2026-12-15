import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Bell, Building2, CheckCircle2, Clock, FileText, History, Megaphone, Play, UserRound, Wallet } from 'lucide-react';
import type { JoinPayment, Store } from '../../types';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { JOIN_STATUS, STORE_STATUS, formatDate, formatUsd, relativeTime } from '../../lib/format';
import { Shell } from '../../components/Shell';
import { Alert, Badge, Button, Card, EmptyState, Progress, SectionTitle, Spinner, Stat } from '../../components/ui';

export function Overview() {
  const { user } = useAuth();
  const [stores, setStores] = useState<Store[]>([]);
  const [payments, setPayments] = useState<JoinPayment[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([api.myStores(), api.myJoinPayments()])
      .then(([storeRows, paymentRows]) => {
        if (!active) return;
        setStores(storeRows);
        setPayments(paymentRows);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const store = stores[0] ?? null;
  const payment = payments[0] ?? null;

  if (loading) {
    return (
      <Shell>
        <Spinner />
      </Shell>
    );
  }

  return (
    <Shell>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">
            Olá, {user?.full_name.trim().split(' ')[0] || user?.email.split('@')[0] || 'bem-vindo'}
          </h1>
          <p className="mt-1 text-sm text-slate-600">Acompanhe a sua conta, os pedidos de loja e a atividade recente.</p>
        </div>
        <Link to="/mercado">
          <Button variant="secondary" size="sm">
            Ver marketplace
          </Button>
        </Link>
      </div>

      {!store && (
        <Card className="mt-6 overflow-hidden">
          <div className="grid gap-6 p-6 sm:grid-cols-[1.4fr_1fr] sm:p-8">
            <div>
              <Badge label="Próximo passo" tone="info" />
              <h2 className="mt-3 text-xl font-bold text-navy-900">Abra a sua loja no marketplace</h2>
              <p className="mt-2 max-w-lg text-sm leading-relaxed text-slate-600">
                Cada loja gere a sua oferta, os seus clientes e as suas vendas. A assinatura semestral custa 25 USD e só é ativada
                depois de o pagamento ser confirmado pela equipa.
              </p>
              <ol className="mt-4 space-y-2 text-sm text-slate-600">
                <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-emerald-600" /> Preencha o pedido com nome, descrição e país.</li>
                <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-emerald-600" /> Transfira 25 USD (semestre) para a conta indicada.</li>
                <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-emerald-600" /> Envie o comprovativo e acompanhe a verificação.</li>
              </ol>
              <Link to="/app/criar-loja" className="mt-5 inline-block">
                <Button>
                  Criar loja <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
            </div>
            <div className="rounded-xl bg-slate-50 p-5">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Assinatura</p>
              <p className="mt-2 text-3xl font-extrabold text-navy-900">{formatUsd(25)}</p>
              <p className="mt-1 text-xs text-slate-500">Assinatura semestral de 25 USD. Pagamento por transferência.</p>
              <div className="mt-4 space-y-2 border-t border-slate-200 pt-4 text-xs text-slate-600">
                <p className="flex items-center gap-2"><Building2 className="h-4 w-4" /> Loja própria com vitrine pública</p>
                <p className="flex items-center gap-2"><Megaphone className="h-4 w-4" /> Anúncios com link de vídeo</p>
                <p className="flex items-center gap-2"><FileText className="h-4 w-4" /> Vendas pagas diretamente à loja</p>
              </div>
            </div>
          </div>
        </Card>
      )}

      {store && (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="Estado da loja" value={<Badge label={STORE_STATUS[store.status].label} tone={STORE_STATUS[store.status].tone} />} hint={store.name} />
          <Stat label="Anúncios ativos" value={`${store.active_ads}/${store.ad_limit}`} hint="Limite definido pela plataforma" />
          <Stat label="Pedidos de assinatura" value={payments.length} hint={payment ? JOIN_STATUS[payment.status].label : 'Sem pedidos'} />
          <Stat label="Membro desde" value={formatDate(store.created_at)} hint={store.country} />
        </div>
      )}

      {store && (
        <div className="mt-6 grid gap-4 lg:grid-cols-[1.5fr_1fr]">
          <Card className="p-5">
            <SectionTitle
              title="A sua loja"
              description="Capacidade de anúncios e atalhos de gestão."
              action={
                <Link to="/app/loja">
                  <Button size="sm" variant="secondary">
                    Abrir painel
                  </Button>
                </Link>
              }
            />
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span className="text-slate-600">Capacidade utilizada</span>
              <span className="font-semibold text-navy-900">
                {store.active_ads} de {store.ad_limit} anúncios ativos
              </span>
            </div>
            <div className="mt-2">
              <Progress value={store.ad_limit ? (store.active_ads / store.ad_limit) * 100 : 0} />
            </div>
            <div className="mt-5 grid gap-2 sm:grid-cols-3">
              <Link to="/app/loja/anuncios" className="rounded-lg border border-slate-200 p-3 text-sm hover:border-navy-300">
                <Megaphone className="h-4 w-4 text-navy-700" />
                <p className="mt-2 font-medium text-navy-900">Anúncios</p>
                <p className="text-xs text-slate-500">Criar e submeter</p>
              </Link>
              <Link to="/app/loja/vendas" className="rounded-lg border border-slate-200 p-3 text-sm hover:border-navy-300">
                <FileText className="h-4 w-4 text-navy-700" />
                <p className="mt-2 font-medium text-navy-900">Vendas</p>
                <p className="text-xs text-slate-500">Registar pedidos</p>
              </Link>
              <Link to="/app/loja/recebimentos" className="rounded-lg border border-slate-200 p-3 text-sm hover:border-navy-300">
                <Building2 className="h-4 w-4 text-navy-700" />
                <p className="mt-2 font-medium text-navy-900">Recebimentos</p>
                <p className="text-xs text-slate-500">Conta de recepção</p>
              </Link>
            </div>
          </Card>

          <Card className="p-5">
            <SectionTitle title="Atividade" description="Pedidos e verificações recentes." />
            {payments.length === 0 ? (
              <p className="text-sm text-slate-500">Sem atividade registada.</p>
            ) : (
              <ul className="space-y-3">
                {payments.slice(0, 4).map((item) => (
                  <li key={item.id} className="flex items-start gap-3 text-sm">
                    <Clock className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                    <div className="min-w-0">
                      <p className="font-medium text-navy-900">Assinatura — {JOIN_STATUS[item.status].label}</p>
                      <p className="text-xs text-slate-500">
                        {item.reference || 'Sem referência'} · {relativeTime(item.created_at)}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <Link to="/app/assinatura" className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-navy-800 hover:underline">
              Ver pedido de assinatura <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </Card>
        </div>
      )}

      {payment && payment.status !== 'confirmed' && (
        <div className="mt-6">
          <Alert tone={payment.status === 'rejected' ? 'danger' : 'warning'}>
            <p className="font-semibold">
              Pedido de assinatura: {JOIN_STATUS[payment.status].label}
            </p>
            <p className="mt-1">
              {payment.status === 'initiated'
                ? 'Falta enviar o comprovativo da transferência de 25 USD.'
                : payment.status === 'proof_submitted' || payment.status === 'under_review'
                  ? 'O comprovativo foi recebido e está em verificação pela equipa.'
                  : 'Consulte o motivo e reenvie o comprovativo corrigido.'}
            </p>
            <Link to="/app/assinatura" className="mt-2 inline-block">
              <Button size="sm" variant="secondary">
                {payment.status === 'initiated' ? 'Enviar comprovativo' : 'Ver detalhes'}
              </Button>
            </Link>
          </Alert>
        </div>
      )}

      <Card className="mt-6 p-5">
        <SectionTitle title="A sua conta" description="Descubra anúncios e acompanhe o que a plataforma registou." />
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <Link to="/mercado" className="rounded-lg border border-slate-200 p-3 text-sm hover:border-navy-300">
            <Play className="h-4 w-4 text-navy-700" />
            <p className="mt-2 font-medium text-navy-900">Explorar anúncios</p>
            <p className="text-xs text-slate-500">Procurar por categoria ou loja</p>
          </Link>
          <Link to="/app/atividade" className="rounded-lg border border-slate-200 p-3 text-sm hover:border-navy-300">
            <History className="h-4 w-4 text-navy-700" />
            <p className="mt-2 font-medium text-navy-900">Atividade</p>
            <p className="text-xs text-slate-500">Histórico de visualizações</p>
          </Link>
          <Link to="/app/perfil" className="rounded-lg border border-slate-200 p-3 text-sm hover:border-navy-300">
            <UserRound className="h-4 w-4 text-navy-700" />
            <p className="mt-2 font-medium text-navy-900">Perfil e suporte</p>
            <p className="text-xs text-slate-500">Dados da conta e sessão</p>
          </Link>
          <Link to="/app/carteira" className="rounded-lg border border-slate-200 p-3 text-sm hover:border-navy-300">
            <Wallet className="h-4 w-4 text-navy-700" />
            <p className="mt-2 font-medium text-navy-900">Carteira</p>
            <p className="text-xs text-slate-500">Saldo e levantamentos</p>
          </Link>
        </div>
      </Card>

      {!store && payments.length === 0 && (
        <div className="mt-6">
          <EmptyState
            icon={<Bell className="h-6 w-6" />}
            title="Sem pedidos pendentes"
            description="Quando criar uma loja, o estado da assinatura aparece aqui com o próximo passo indicado."
          />
        </div>
      )}
    </Shell>
  );
}
