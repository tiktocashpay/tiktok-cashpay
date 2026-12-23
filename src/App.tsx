import { Suspense } from 'react';
import { Link, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './lib/auth';
import { I18nProvider, useI18n } from './lib/i18n';
import { ToastProvider } from './lib/toast';
import { isConfigured, isDemoMode } from './lib/config';
import { resetDemoData } from './lib/localBackend';
import { RequireAdminRole, RequireAuth, RequireFinance, RequireModeration, RequireStaff } from './components/RequireAuth';
import { RouteEffects } from './components/RouteEffects';
import { RouteFallback } from './components/RouteFallback';
import { RoutePrefetch } from './components/RoutePrefetch';
import { Button } from './components/ui';
import { appPageLoaders, lazyPage, publicPageLoaders } from './lib/lazyPages';

const Landing = lazyPage(publicPageLoaders['/'], 'Landing');
const Marketplace = lazyPage(publicPageLoaders['/mercado'], 'Marketplace');
const StoresPage = lazyPage(publicPageLoaders['/lojas'], 'StoresPage');
const StorePublic = lazyPage(publicPageLoaders['/loja'], 'StorePublic');
const AdDetail = lazyPage(publicPageLoaders['/anuncio'], 'AdDetail');
const ExternalAdPortal = lazyPage(publicPageLoaders['/publicidade'], 'ExternalAdPortal');
const PublicTables = lazyPage(publicPageLoaders['/tabelas'], 'PublicTables');
const Transparency = lazyPage(publicPageLoaders['/transparencia'], 'Transparency');
const HowItWorks = lazyPage(publicPageLoaders['/como-funciona'], 'HowItWorks');
const Plans = lazyPage(publicPageLoaders['/planos'], 'Plans');
const Participation = lazyPage(publicPageLoaders['/participacao'], 'Participation');
const AppPage = lazyPage(publicPageLoaders['/aplicativo'], 'AppPage');
const CompanyPage = lazyPage(publicPageLoaders['/empresa'], 'CompanyPage');
const Login = lazyPage(publicPageLoaders['/entrar'], 'Login');
const Register = lazyPage(publicPageLoaders['/registar'], 'Register');
const ForgotPassword = lazyPage(publicPageLoaders['/recuperar-password'], 'ForgotPassword');
const ResetPassword = lazyPage(publicPageLoaders['/redefinir-password'], 'ResetPassword');
const TermsPage = lazyPage(publicPageLoaders['/termos'], 'TermsPage');
const PrivacyPage = lazyPage(publicPageLoaders['/privacidade'], 'PrivacyPage');
const PaymentPolicyPage = lazyPage(publicPageLoaders['/politica-pagamentos'], 'PaymentPolicyPage');
const PaymentDemoPage = lazyPage(publicPageLoaders['/demonstracao-pagamentos'], 'PaymentDemoPage');
const Audience = lazyPage(publicPageLoaders['/ver'], 'Audience');

const Overview = lazyPage(appPageLoaders['/app'], 'Overview');
const OverviewDashboard = lazyPage(appPageLoaders['/app/visao-geral'], 'OverviewDashboard');
const CreateStore = lazyPage(appPageLoaders['/app/criar-loja'], 'CreateStore');
const JoinPayment = lazyPage(appPageLoaders['/app/assinatura'], 'JoinPayment');
const ProfilePage = lazyPage(appPageLoaders['/app/perfil'], 'ProfilePage');
const SecurityPage = lazyPage(appPageLoaders['/app/seguranca'], 'SecurityPage');
const KycPage = lazyPage(appPageLoaders['/app/verificacao'], 'KycPage');
const Activity = lazyPage(appPageLoaders['/app/atividade'], 'Activity');
const MyPurchases = lazyPage(appPageLoaders['/app/compras'], 'MyPurchases');
const ParticipationPage = lazyPage(appPageLoaders['/app/participacao'], 'ParticipationPage');
const WalletPage = lazyPage(appPageLoaders['/app/carteira'], 'WalletPage');
const PointsPage = lazyPage(appPageLoaders['/app/pontos'], 'PointsPage');
const AffiliatePage = lazyPage(appPageLoaders['/app/afiliados'], 'AffiliatePage');
const BuyPackage = lazyPage(appPageLoaders['/pacotes'], 'BuyPackage');
const StoreDashboard = lazyPage(appPageLoaders['/app/loja'], 'StoreDashboard');
const StoreAds = lazyPage(appPageLoaders['/app/loja/anuncios'], 'StoreAds');
const StoreSales = lazyPage(appPageLoaders['/app/loja/vendas'], 'StoreSales');
const StorePayouts = lazyPage(appPageLoaders['/app/loja/recebimentos'], 'StorePayouts');
const StoreUserPayments = lazyPage(appPageLoaders['/app/loja/pagar-utilizadores'], 'StoreUserPayments');
const StoreReports = lazyPage(appPageLoaders['/app/loja/relatorios'], 'StoreReports');
const StorePackages = lazyPage(appPageLoaders['/app/loja/pacotes'], 'StorePackages');
const StorePackagePurchases = lazyPage(appPageLoaders['/app/loja/compras'], 'StorePackagePurchases');
const StoreFinance = lazyPage(appPageLoaders['/app/loja/financas'], 'StoreFinance');
const ExternalAdsManager = lazyPage(appPageLoaders['/app/publicidade-externa'], 'ExternalAdsManager');
const AdminOverview = lazyPage(appPageLoaders['/admin'], 'AdminOverview');
const AdminStores = lazyPage(appPageLoaders['/admin/lojas'], 'AdminStores');
const AdminPayments = lazyPage(appPageLoaders['/admin/pagamentos'], 'AdminPayments');
const AdminBanks = lazyPage(appPageLoaders['/admin/bancos'], 'AdminBanks');
const AdminPlansPackages = lazyPage(appPageLoaders['/admin/planos'], 'AdminPlansPackages');
const AdminViewerFeed = lazyPage(appPageLoaders['/admin/feed-pago'], 'AdminViewerFeed');
const AdminCommunityCoupons = lazyPage(appPageLoaders['/admin/comunidade-cupoes'], 'AdminCommunityCoupons');
const AdminParticipation = lazyPage(appPageLoaders['/admin/participacao'], 'AdminParticipation');
const AdminModeration = lazyPage(appPageLoaders['/admin/moderacao'], 'AdminModeration');
const AdminDistribution = lazyPage(appPageLoaders['/admin/distribuicao'], 'AdminDistribution');
const AdminQuality = lazyPage(appPageLoaders['/admin/qualidade'], 'AdminQuality');
const AdminAudit = lazyPage(appPageLoaders['/admin/auditoria'], 'AdminAudit');
const AdminPayouts = lazyPage(appPageLoaders['/admin/recebimentos'], 'AdminPayouts');
const AdminWallet = lazyPage(appPageLoaders['/admin/carteira'], 'AdminWallet');
const AdminObligations = lazyPage(appPageLoaders['/admin/obrigacoes'], 'AdminObligations');
const AdminFinanceReports = lazyPage(appPageLoaders['/admin/relatorios-financeiros'], 'AdminFinanceReports');
const AdminReports = lazyPage(appPageLoaders['/admin/relatorios'], 'AdminReports');
const AdminUsers = lazyPage(appPageLoaders['/admin/utilizadores'], 'AdminUsers');
const AdminKyc = lazyPage(appPageLoaders['/admin/kyc'], 'AdminKyc');
const AdminRisk = lazyPage(appPageLoaders['/admin/risco'], 'AdminRisk');
const AdminSecurity = lazyPage(appPageLoaders['/admin/seguranca'], 'AdminSecurity');
const AdminSiteContent = lazyPage(appPageLoaders['/admin/site'], 'AdminSiteContent');
const AdminVideos = lazyPage(appPageLoaders['/admin/videos'], 'AdminVideos');
const AdminAdBank = lazyPage(appPageLoaders['/admin/banco-anuncios'], 'AdminAdBank');
const AdminCompany = lazyPage(appPageLoaders['/admin/empresa'], 'AdminCompany');
const AdminExternalAds = lazyPage(appPageLoaders['/admin/publicidade-externa'], 'AdminExternalAds');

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
  const { t } = useI18n();
  if (!isDemoMode) return null;
  function reset() {
    resetDemoData();
    window.location.assign('/');
  }
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-b border-[#fe2c55]/20 bg-[#161823] px-4 py-2 text-center text-xs text-white/75">
      <span>
        <span className="font-semibold text-white">{t('app.demoTitle')}</span> — {t('app.demoBanner')}
      </span>
      <button type="button" className="rounded-full border border-[#fe2c55]/40 bg-[#fe2c55]/10 px-3 py-1 font-semibold text-[#fe2c55] transition hover:bg-[#fe2c55]/20" onClick={reset}>
        {t('app.clearLocal')}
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
        <RoutePrefetch />
        <DemoBanner />
        <Suspense fallback={<RouteFallback />}>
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
          <Route path="/empresa" element={<CompanyPage />} />
            <Route path="/entrar" element={<Login />} />
            <Route path="/registar" element={<Register />} />
            <Route path="/recuperar-password" element={<ForgotPassword />} />
            <Route path="/redefinir-password" element={<ResetPassword />} />
            <Route path="/termos" element={<TermsPage />} />
            <Route path="/privacidade" element={<PrivacyPage />} />
            <Route path="/politica-pagamentos" element={<PaymentPolicyPage />} />
            <Route path="/demonstracao-pagamentos" element={<PaymentDemoPage />} />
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
                    <CreateStore />
                </RequireAuth>
              }
            />
            <Route
              path="/app/assinatura"
              element={
                <RequireAuth>
                    <JoinPayment />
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
                    <MyPurchases />
                </RequireAuth>
              }
            />
            <Route path="/pacotes" element={<Navigate to="/lojas" replace />} />
            <Route
              path="/pacotes/:slug/:packageId"
              element={
                <RequireAuth>
                    <BuyPackage />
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
              path="/app/pontos"
              element={
                <RequireAuth>
                  <PointsPage />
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
                    <ExternalAdsManager />
                </RequireAuth>
              }
            />
            <Route
              path="/app/loja"
              element={
                <RequireAuth>
                    <StoreDashboard />
                </RequireAuth>
              }
            />
            <Route
              path="/app/loja/anuncios"
              element={
                <RequireAuth>
                  <StoreAds />
                </RequireAuth>
              }
            />
            <Route
              path="/app/loja/vendas"
              element={
                <RequireAuth>
                    <StoreSales />
                </RequireAuth>
              }
            />
            <Route
              path="/app/loja/recebimentos"
              element={
                <RequireAuth>
                    <StorePayouts />
                </RequireAuth>
              }
            />
            <Route
              path="/app/loja/pagar-utilizadores"
              element={
                <RequireAuth>
                    <StoreUserPayments />
                </RequireAuth>
              }
            />
            <Route
              path="/app/loja/relatorios"
              element={
                <RequireAuth>
                    <StoreReports />
                </RequireAuth>
              }
            />
            <Route
              path="/app/loja/pacotes"
              element={
                <RequireAuth>
                    <StorePackages />
                </RequireAuth>
              }
            />
            <Route
              path="/app/loja/compras"
              element={
                <RequireAuth>
                    <StorePackagePurchases />
                </RequireAuth>
              }
            />
            <Route
              path="/app/loja/financas"
              element={
                <RequireAuth>
                    <StoreFinance />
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
              path="/admin/banco-anuncios"
              element={
                <RequireAdminRole>
                  <AdminAdBank />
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
              path="/admin/feed-pago"
              element={
                <RequireFinance>
                  <AdminViewerFeed />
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
              path="/admin/risco"
              element={
                <RequireFinance>
                  <AdminRisk />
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
        </Suspense>
        </ToastProvider>
      </AuthProvider>
    </I18nProvider>
  );
}
