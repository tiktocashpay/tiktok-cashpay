import { Link, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './lib/auth';
import { I18nProvider } from './lib/i18n';
import { ToastProvider } from './lib/toast';
import { isConfigured, isDemoMode } from './lib/config';
import { resetDemoData } from './lib/localBackend';
import { RequireAdminRole, RequireAuth, RequireFinance, RequireModeration, RequireStaff } from './components/RequireAuth';
import { RequireVerified } from './components/RequireVerified';
import { RouteEffects } from './components/RouteEffects';
import { Button } from './components/ui';
import { Landing } from './pages/Landing';
import { Marketplace } from './pages/Marketplace';
import { StoresPage } from './pages/StoresPage';
import { StorePublic } from './pages/StorePublic';
import { AdDetail } from './pages/AdDetail';
import { BuyPackage } from './pages/BuyPackage';
import { HowItWorks } from './pages/HowItWorks';
import { Plans } from './pages/Plans';
import { Participation } from './pages/Participation';
import { PublicTables } from './pages/PublicTables';
import { Transparency } from './pages/Transparency';
import { AppPage } from './pages/AppPage';
import { Login } from './pages/Login';
import { Register } from './pages/Register';
import { ForgotPassword } from './pages/ForgotPassword';
import { ResetPassword } from './pages/ResetPassword';
import { TermsPage, PrivacyPage } from './pages/Legal';
import { Audience } from './pages/Audience';
import { Overview } from './pages/user/Overview';
import { OverviewDashboard } from './pages/user/OverviewDashboard';
import { CreateStore } from './pages/user/CreateStore';
import { JoinPayment } from './pages/user/JoinPayment';
import { ProfilePage } from './pages/user/ProfilePage';
import { SecurityPage } from './pages/user/SecurityPage';
import { KycPage } from './pages/user/KycPage';
import { Activity } from './pages/user/Activity';
import { MyPurchases } from './pages/user/MyPurchases';
import { ParticipationPage } from './pages/user/ParticipationPage';
import { WalletPage } from './pages/Wallet';
import { StoreDashboard } from './pages/store/StoreDashboard';
import { StoreAds } from './pages/store/StoreAds';
import { StoreSales } from './pages/store/StoreSales';
import { StorePayouts } from './pages/store/StorePayouts';
import { StoreUserPayments } from './pages/store/StoreUserPayments';
import { AffiliatePage } from './pages/user/AffiliatePage';
import { StoreReports } from './pages/store/StoreReports';
import { StoreFinance } from './pages/store/StoreFinance';
import { StorePackages } from './pages/store/StorePackages';
import { StorePackagePurchases } from './pages/store/StorePackagePurchases';
import { AdminOverview } from './pages/admin/AdminOverview';
import { AdminStores } from './pages/admin/AdminStores';
import { AdminPayments } from './pages/admin/AdminPayments';
import { AdminBanks } from './pages/admin/AdminBanks';
import { AdminPlansPackages } from './pages/admin/AdminPlansPackages';
import { AdminCommunityCoupons } from './pages/admin/AdminCommunityCoupons';
import { AdminParticipation } from './pages/admin/AdminParticipation';
import { AdminModeration } from './pages/admin/AdminModeration';
import { AdminDistribution } from './pages/admin/AdminDistribution';
import { AdminQuality } from './pages/admin/AdminQuality';
import { AdminAudit } from './pages/admin/AdminAudit';
import { AdminPayouts } from './pages/admin/AdminPayouts';
import { AdminWallet } from './pages/admin/AdminWallet';
import { AdminObligations } from './pages/admin/AdminObligations';
import { AdminFinanceReports } from './pages/admin/AdminFinanceReports';
import { AdminReports } from './pages/admin/AdminReports';
import { AdminUsers } from './pages/admin/AdminUsers';
import { AdminKyc } from './pages/admin/AdminKyc';
import { AdminSecurity } from './pages/admin/AdminSecurity';
import { AdminSiteContent } from './pages/admin/AdminSiteContent';
import { AdminVideos } from './pages/admin/AdminVideos';
import { AdminCompany } from './pages/admin/AdminCompany';
import { AdminExternalAds } from './pages/admin/AdminExternalAds';
import { ExternalAdsManager } from './pages/store/ExternalAdsManager';
import { ExternalAdPortal } from './pages/ExternalAdPortal';

function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 px-4 text-center">
      <p className="text-sm font-semibold uppercase tracking-widest text-slate-500">Erro 404</p>
      <h1 className="text-3xl font-bold text-navy-900">Página não encontrada</h1>
      <p className="max-w-md text-sm text-slate-600">
        O endereço não existe ou foi movido. Volte ao início ou explore o marketplace.
      </p>
      <div className="mt-2 flex gap-2">
        <Link to="/">
          <Button>Voltar ao início</Button>
        </Link>
        <Link to="/mercado">
          <Button variant="secondary">Marketplace</Button>
        </Link>
      </div>
    </div>
  );
}

function DemoBanner() {
  if (!isDemoMode) return null;
  function reset() {
    resetDemoData();
    window.location.assign('/');
  }
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-amber-100 px-4 py-1.5 text-center text-xs font-medium text-amber-900">
      <span>
        Modo local de desenvolvimento: os dados ficam neste navegador e não são enviados para a plataforma.
      </span>
      <button type="button" className="rounded border border-amber-400 px-2 py-0.5 font-semibold hover:bg-amber-200" onClick={reset}>
        Limpar dados locais
      </button>
    </div>
  );
}

function ConfigurationError() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-slate-50 px-4 text-center">
      <p className="text-sm font-semibold uppercase tracking-widest text-rose-700">Configuração em falta</p>
      <h1 className="text-3xl font-bold text-navy-900">Plataforma não configurada</h1>
      <p className="max-w-lg text-sm leading-relaxed text-slate-600">
        Esta instalação não tem ligação ao serviço de dados. Defina{' '}
        <code className="font-mono">VITE_SUPABASE_URL</code> e{' '}
        <code className="font-mono">VITE_SUPABASE_PUBLISHABLE_KEY</code> no ambiente de construção e volte a publicar.
        Nenhum dado é apresentado enquanto a configuração estiver incompleta.
      </p>
    </div>
  );
}

export default function App() {
  if (!isConfigured) return <ConfigurationError />;
  return (
    <I18nProvider>
      <AuthProvider>
        <ToastProvider>
        <RouteEffects />
        <DemoBanner />
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/mercado" element={<Marketplace />} />
          <Route path="/lojas" element={<StoresPage />} />
          <Route path="/loja/:slug" element={<StorePublic />} />
          <Route path="/publicidade/:slug" element={<ExternalAdPortal />} />
          <Route path="/anuncio/:id" element={<AdDetail />} />
          <Route path="/tabelas" element={<PublicTables />} />
          <Route path="/transparencia" element={<Transparency />} />
          <Route path="/como-funciona" element={<HowItWorks />} />
          <Route path="/planos" element={<Plans />} />
          <Route path="/participacao" element={<Participation />} />
          <Route path="/aplicativo" element={<AppPage />} />
            <Route path="/entrar" element={<Login />} />
            <Route path="/registar" element={<Register />} />
            <Route path="/recuperar-password" element={<ForgotPassword />} />
            <Route path="/redefinir-password" element={<ResetPassword />} />
            <Route path="/termos" element={<TermsPage />} />
            <Route path="/privacidade" element={<PrivacyPage />} />
            <Route path="/ver" element={<Audience />} />

            <Route
              path="/app"
              element={
                <RequireAuth>
                  <Overview />
                </RequireAuth>
              }
            />
            <Route
              path="/app/visao-geral"
              element={
                <RequireAuth>
                  <OverviewDashboard />
                </RequireAuth>
              }
            />
            <Route
              path="/app/criar-loja"
              element={
                <RequireAuth>
                  <RequireVerified>
                    <CreateStore />
                  </RequireVerified>
                </RequireAuth>
              }
            />
            <Route
              path="/app/assinatura"
              element={
                <RequireAuth>
                  <RequireVerified>
                    <JoinPayment />
                  </RequireVerified>
                </RequireAuth>
              }
            />
            <Route path="/app/adesao" element={<Navigate to="/app/assinatura" replace />} />
            <Route
              path="/app/atividade"
              element={
                <RequireAuth>
                  <Activity />
                </RequireAuth>
              }
            />
            <Route
              path="/app/compras"
              element={
                <RequireAuth>
                  <RequireVerified>
                    <MyPurchases />
                  </RequireVerified>
                </RequireAuth>
              }
            />
            <Route
              path="/pacotes/:slug/:packageId"
              element={
                <RequireAuth>
                  <RequireVerified>
                    <BuyPackage />
                  </RequireVerified>
                </RequireAuth>
              }
            />
            <Route
              path="/app/participacao"
              element={
                <RequireAuth>
                  <ParticipationPage />
                </RequireAuth>
              }
            />
            <Route
              path="/app/carteira"
              element={
                <RequireAuth>
                  <WalletPage />
                </RequireAuth>
              }
            />
            <Route
              path="/app/afiliados"
              element={
                <RequireAuth>
                  <AffiliatePage />
                </RequireAuth>
              }
            />
            <Route
              path="/app/perfil"
              element={
                <RequireAuth>
                  <ProfilePage />
                </RequireAuth>
              }
            />
            <Route
              path="/app/seguranca"
              element={
                <RequireAuth>
                  <SecurityPage />
                </RequireAuth>
              }
            />
            <Route
              path="/app/verificacao"
              element={
                <RequireAuth>
                  <KycPage />
                </RequireAuth>
              }
            />
            <Route
              path="/app/publicidade-externa"
              element={
                <RequireAuth>
                  <RequireVerified>
                    <ExternalAdsManager />
                  </RequireVerified>
                </RequireAuth>
              }
            />
            <Route
              path="/app/loja"
              element={
                <RequireAuth>
                  <RequireVerified>
                    <StoreDashboard />
                  </RequireVerified>
                </RequireAuth>
              }
            />
            <Route
              path="/app/loja/anuncios"
              element={
                <RequireAuth>
                  <RequireVerified advertiser>
                    <StoreAds />
                  </RequireVerified>
                </RequireAuth>
              }
            />
            <Route
              path="/app/loja/vendas"
              element={
                <RequireAuth>
                  <RequireVerified>
                    <StoreSales />
                  </RequireVerified>
                </RequireAuth>
              }
            />
            <Route
              path="/app/loja/recebimentos"
              element={
                <RequireAuth>
                  <RequireVerified>
                    <StorePayouts />
                  </RequireVerified>
                </RequireAuth>
              }
            />
            <Route
              path="/app/loja/pagar-utilizadores"
              element={
                <RequireAuth>
                  <RequireVerified>
                    <StoreUserPayments />
                  </RequireVerified>
                </RequireAuth>
              }
            />
            <Route
              path="/app/loja/relatorios"
              element={
                <RequireAuth>
                  <RequireVerified>
                    <StoreReports />
                  </RequireVerified>
                </RequireAuth>
              }
            />
            <Route
              path="/app/loja/pacotes"
              element={
                <RequireAuth>
                  <RequireVerified>
                    <StorePackages />
                  </RequireVerified>
                </RequireAuth>
              }
            />
            <Route
              path="/app/loja/compras"
              element={
                <RequireAuth>
                  <RequireVerified>
                    <StorePackagePurchases />
                  </RequireVerified>
                </RequireAuth>
              }
            />
            <Route
              path="/app/loja/financas"
              element={
                <RequireAuth>
                  <RequireVerified>
                    <StoreFinance />
                  </RequireVerified>
                </RequireAuth>
              }
            />

            <Route
              path="/admin"
              element={
                <RequireStaff>
                  <AdminOverview />
                </RequireStaff>
              }
            />
            <Route
              path="/admin/site"
              element={
                <RequireAdminRole>
                  <AdminSiteContent />
                </RequireAdminRole>
              }
            />
            <Route
              path="/admin/videos"
              element={
                <RequireAdminRole>
                  <AdminVideos />
                </RequireAdminRole>
              }
            />
            <Route
              path="/admin/empresa"
              element={
                <RequireStaff>
                  <AdminCompany />
                </RequireStaff>
              }
            />
            <Route
              path="/admin/publicidade-externa"
              element={
                <RequireStaff>
                  <AdminExternalAds />
                </RequireStaff>
              }
            />
            <Route
              path="/admin/lojas"
              element={
                <RequireStaff>
                  <AdminStores />
                </RequireStaff>
              }
            />
            <Route
              path="/admin/pagamentos"
              element={
                <RequireFinance>
                  <AdminPayments />
                </RequireFinance>
              }
            />
            <Route
              path="/admin/bancos"
              element={
                <RequireFinance>
                  <AdminBanks />
                </RequireFinance>
              }
            />
            <Route
              path="/admin/planos"
              element={
                <RequireFinance>
                  <AdminPlansPackages />
                </RequireFinance>
              }
            />
            <Route
              path="/admin/comunidade-cupoes"
              element={
                <RequireFinance>
                  <AdminCommunityCoupons />
                </RequireFinance>
              }
            />
            <Route
              path="/admin/participacao"
              element={
                <RequireFinance>
                  <AdminParticipation />
                </RequireFinance>
              }
            />
            <Route
              path="/admin/moderacao"
              element={
                <RequireModeration>
                  <AdminModeration />
                </RequireModeration>
              }
            />
            <Route
              path="/admin/distribuicao"
              element={
                <RequireAdminRole>
                  <AdminDistribution />
                </RequireAdminRole>
              }
            />
            <Route
              path="/admin/qualidade"
              element={
                <RequireStaff>
                  <AdminQuality />
                </RequireStaff>
              }
            />
            <Route
              path="/admin/auditoria"
              element={
                <RequireStaff>
                  <AdminAudit />
                </RequireStaff>
              }
            />
            <Route
              path="/admin/recebimentos"
              element={
                <RequireFinance>
                  <AdminPayouts />
                </RequireFinance>
              }
            />
            <Route
              path="/admin/carteira"
              element={
                <RequireFinance>
                  <AdminWallet />
                </RequireFinance>
              }
            />
            <Route
              path="/admin/obrigacoes"
              element={
                <RequireFinance>
                  <AdminObligations />
                </RequireFinance>
              }
            />
            <Route
              path="/admin/relatorios-financeiros"
              element={
                <RequireFinance>
                  <AdminFinanceReports />
                </RequireFinance>
              }
            />
            <Route
              path="/admin/relatorios"
              element={
                <RequireStaff>
                  <AdminReports />
                </RequireStaff>
              }
            />
            <Route
              path="/admin/utilizadores"
              element={
                <RequireAdminRole>
                  <AdminUsers />
                </RequireAdminRole>
              }
            />
            <Route
              path="/admin/kyc"
              element={
                <RequireFinance>
                  <AdminKyc />
                </RequireFinance>
              }
            />
            <Route
              path="/admin/seguranca"
              element={
                <RequireAdminRole>
                  <AdminSecurity />
                </RequireAdminRole>
              }
            />

          <Route path="*" element={<NotFound />} />
          </Routes>
        </ToastProvider>
      </AuthProvider>
    </I18nProvider>
  );
}
