import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowRight, CheckCircle2, ClipboardCheck, CreditCard, Landmark, Package, Store } from 'lucide-react';
import type { AdminOverview as OverviewData, Ad, AdPackage, JoinPayment, LaunchReadiness, PlatformBankAccount } from '../../types';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { canFinance as userCanFinance, canModerate, canViewModeration } from '../../lib/permissions';
import { JOIN_STATUS, formatMoney, formatUsd, relativeTime } from '../../lib/format';
import { Shell } from '../../components/Shell';
import { Badge, Button, Card, PageHeader, SectionTitle, Spinner, Stat } from '../../components/ui';

export function AdminOverview() {
  const { user } = useAuth();
  const canFinance = userCanFinance(user?.roles ?? []);
  const canModerateView = canViewModeration(user?.roles ?? []);
  const canDecideModeration = canModerate(user?.roles ?? []);
  const [data, setData] = useState<OverviewData | null>(null);
  const [payments, setPayments] = useState<JoinPayment[]>([]);
  const [queue, setQueue] = useState<Ad[]>([]);
  const [banks, setBanks] = useState<PlatformBankAccount[]>([]);
  const [packages, setPackages] = useState<AdPackage[]>([]);
  const [readiness, setReadiness] = useState<LaunchReadiness | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      api.adminOverview(),
      canFinance ? api.adminJoinPayments() : Promise.resolve([]),
      canModerateView ? api.adminModerationQueue() : Promise.resolve([]),
      canFinance ? api.adminBankAccounts() : Promise.resolve([]),
      canFinance ? api.adminPackages() : Promise.resolve([]),
      api.platformLaunchReadiness().catch(() => null),
    ]).then(([overview, rows, ads, bankRows, packageRows, ready]) => {
      if (!active) return;
      setData(overview);
      setPayments(rows);
      setQueue(ads);
      setBanks(bankRows);
      setPackages(packageRows);
      setReadiness(ready);
    });
    return () => {
      active = false;
    };
  }, [canFinance, canModerateView]);

  if (!data) {
    return (
      <Shell>
        <Spinner />
      </Shell>
    );
  }

  const launchReady = Boolean(
    readiness?.ready_for_store_adhesion && readiness?.ready_for_withdrawals && readiness?.company_legal_complete && readiness?.pending_kyc === 0 && readiness?.ready_for_admin_operations,
  );
  const pendingPayments = payments.filter((p) => ['proof_submitted', 'under_review'].includes(p.status)).slice(0, 4);
  const activeBanks = banks.filter((bank) => bank.status === 'active');
  const activePackages = packages.filter((pack) => pack.is_active && pack.total_views > 0);

  return (
    <Shell>
      <PageHeader
        eyebrow="Administração"
        title="Resumo da plataforma"
        description="Lojas, assinaturas, moderação e distribuição num só lugar."
      />

      {readiness && (
        <Card className={`mt-6 p-5 ${launchReady ? 'border-emerald-200 bg-emerald-50' : 'border-amber-200 bg-amber-50'}`}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              {launchReady ? <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" /> : <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />}
              <div>
                <p className={`font-semibold ${launchReady ? 'text-emerald-900' : 'text-amber-900'}`}>
                  {launchReady ? 'Pronto para lançamento' : 'Lançamento bloqueado por pendências'}
                </p>
                <p className={`mt-1 text-sm ${launchReady ? 'text-emerald-800' : 'text-amber-800'}`}>
                  Email confirmado, {readiness.active_bank_accounts} conta(s) bancária(s), {readiness.reserve_funded_currencies} reserva(s) com saldo, {readiness.pending_kyc} KYC pendente(s), {readiness.admins_without_mfa} admin(s) sem MFA.
                </p>
              </div>
            </div>
            <Link to="/admin/seguranca"><Button size="sm" variant="secondary">Abrir checklist</Button></Link>
          </div>
        </Card>
      )}

      <div className={`mt-6 grid gap-4 sm:grid-cols-2 ${canFinance ? 'lg:grid-cols-4' : 'lg:grid-cols-3'}`}>
        <Stat label="Lojas ativas" value={data.active_stores} hint={`${data.pending_stores} pedidos pendentes`} />
        <Stat label="Anúncios ativos" value={data.active_ads} hint={`${data.ads_in_review} em revisão`} />
        {canFinance && (
          <Stat label="Assinaturas confirmadas (USD)" value={formatUsd(data.join_confirmed_usd)} hint={`${data.pending_payments} por verificar`} />
        )}
        <Stat label="Distribuições 24h" value={data.distributions_24h} hint={`${data.open_complaints} reclamações acumuladas`} />
      </div>

      {canFinance && (
        <Card className="mt-6 p-5">
          <SectionTitle
            title="Configuração inicial"
            description="Dados operacionais definidos pelo administrador. Nada é preenchido automaticamente."
          />
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <Link
              to="/admin/bancos"
              className="flex items-start gap-3 rounded-xl border border-line p-4 transition hover:border-navy-300"
            >
              <Landmark className="mt-0.5 h-5 w-5 shrink-0 text-navy-800" />
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-navy-900">Conta bancária de adesão</span>
                  <Badge
                    label={activeBanks.length > 0 ? 'Configurada' : 'Por configurar'}
                    tone={activeBanks.length > 0 ? 'success' : 'warning'}
                  />
                </span>
                <span className="mt-1 block text-xs leading-relaxed text-slate-500">
                  {activeBanks.length > 0
                    ? `${activeBanks.length} conta(s) ativa(s) para receber a assinatura das lojas (preço na moeda local).`
                    : 'Sem conta ativa, uma loja não consegue submeter o comprovativo de adesão.'}
                </span>
              </span>
              <ArrowRight className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
            </Link>
            <Link
              to="/admin/planos"
              className="flex items-start gap-3 rounded-xl border border-line p-4 transition hover:border-navy-300"
            >
              <Package className="mt-0.5 h-5 w-5 shrink-0 text-navy-800" />
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-navy-900">Pacotes de visualizações</span>
                  <Badge
                    label={activePackages.length > 0 ? 'Ativo' : 'Por configurar'}
                    tone={activePackages.length > 0 ? 'success' : 'warning'}
                  />
                </span>
                <span className="mt-1 block text-xs leading-relaxed text-slate-500">
                  {activePackages.length > 0
                    ? `${activePackages.length} pacote(s) ativo(s) com visualizações configuradas.`
                    : 'Defina visualizações e recompensa antes de ativar um pacote para venda.'}
                </span>
              </span>
              <ArrowRight className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
            </Link>
          </div>
          {activeBanks.length === 0 && (
            <p className="mt-3 flex items-start gap-2 text-xs text-amber-800">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              A adesão de lojas fica indisponível até existir uma conta ativa para o país/moeda.
            </p>
          )}
          {activeBanks.length > 0 && activePackages.length > 0 && (
            <p className="mt-3 flex items-start gap-2 text-xs text-emerald-800">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              Adesão e pacotes prontos para operação.
            </p>
          )}
        </Card>
      )}

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        {canFinance && (
        <Card className={`p-5${canModerateView ? '' : ' lg:col-span-2'}`}>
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
                      {payment.amount_local != null && payment.local_currency
                        ? formatMoney(payment.amount_local, payment.local_currency)
                        : formatUsd(payment.amount_usd)}{' '}
                      · {payment.reference || 'sem referência'} · {relativeTime(payment.created_at)}
                    </p>
                  </div>
                  <Badge label={JOIN_STATUS[payment.status].label} tone={JOIN_STATUS[payment.status].tone} />
                </li>
              ))}
            </ul>
          )}
        </Card>
        )}

        {canModerateView && (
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
        )}
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <Link to="/admin/lojas" className="card flex items-center gap-3 p-4 hover:border-navy-300">
          <Store className="h-5 w-5 text-navy-800" />
          <span className="text-sm font-medium text-navy-900">Gerir lojas</span>
          <ArrowRight className="ml-auto h-4 w-4 text-slate-500" />
        </Link>
        {canFinance && (
          <Link to="/admin/pagamentos" className="card flex items-center gap-3 p-4 hover:border-navy-300">
            <CreditCard className="h-5 w-5 text-navy-800" />
            <span className="text-sm font-medium text-navy-900">Verificar assinaturas</span>
            <ArrowRight className="ml-auto h-4 w-4 text-slate-500" />
          </Link>
        )}
        {canModerateView && (
          <Link to="/admin/moderacao" className="card flex items-center gap-3 p-4 hover:border-navy-300">
            <ClipboardCheck className="h-5 w-5 text-navy-800" />
            <span className="text-sm font-medium text-navy-900">{canDecideModeration ? 'Moderar anúncios' : 'Ver moderação'}</span>
            <ArrowRight className="ml-auto h-4 w-4 text-slate-500" />
          </Link>
        )}
      </div>
    </Shell>
  );
}
