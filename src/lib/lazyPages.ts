import { lazy, type ComponentType } from 'react';

type PageModule = Record<string, unknown>;
type PageLoader = () => Promise<PageModule>;

export function lazyPage(loader: PageLoader, exportName: string) {
  return lazy(async () => ({
    default: (await loader())[exportName] as ComponentType,
  }));
}

// Rotas autenticadas e administrativas ficam fora do pacote inicial do site.
// O prefetch abaixo carrega os pedaços em segundo plano quando o utilizador
// mostra intenção de navegar, para a transição não esperar pela rede.
export const appPageLoaders: Record<string, PageLoader> = {
  '/app': () => import('../pages/user/Overview'),
  '/app/visao-geral': () => import('../pages/user/OverviewDashboard'),
  '/app/criar-loja': () => import('../pages/user/CreateStore'),
  '/app/assinatura': () => import('../pages/user/JoinPayment'),
  '/app/atividade': () => import('../pages/user/Activity'),
  '/app/compras': () => import('../pages/user/MyPurchases'),
  '/pacotes': () => import('../pages/BuyPackage'),
  '/app/participacao': () => import('../pages/user/ParticipationPage'),
  '/app/carteira': () => import('../pages/Wallet'),
  '/app/pontos': () => import('../pages/Points'),
  '/app/afiliados': () => import('../pages/user/AffiliatePage'),
  '/app/perfil': () => import('../pages/user/ProfilePage'),
  '/app/seguranca': () => import('../pages/user/SecurityPage'),
  '/app/verificacao': () => import('../pages/user/KycPage'),
  '/app/publicidade-externa': () => import('../pages/store/ExternalAdsManager'),
  '/app/loja': () => import('../pages/store/StoreDashboard'),
  '/app/loja/anuncios': () => import('../pages/store/StoreAds'),
  '/app/loja/vendas': () => import('../pages/store/StoreSales'),
  '/app/loja/recebimentos': () => import('../pages/store/StorePayouts'),
  '/app/loja/pagar-utilizadores': () => import('../pages/store/StoreUserPayments'),
  '/app/loja/relatorios': () => import('../pages/store/StoreReports'),
  '/app/loja/pacotes': () => import('../pages/store/StorePackages'),
  '/app/loja/compras': () => import('../pages/store/StorePackagePurchases'),
  '/app/loja/financas': () => import('../pages/store/StoreFinance'),
  '/admin': () => import('../pages/admin/AdminOverview'),
  '/admin/site': () => import('../pages/admin/AdminSiteContent'),
  '/admin/videos': () => import('../pages/admin/AdminVideos'),
  '/admin/banco-anuncios': () => import('../pages/admin/AdminAdBank'),
  '/admin/empresa': () => import('../pages/admin/AdminCompany'),
  '/admin/publicidade-externa': () => import('../pages/admin/AdminExternalAds'),
  '/admin/lojas': () => import('../pages/admin/AdminStores'),
  '/admin/pagamentos': () => import('../pages/admin/AdminPayments'),
  '/admin/bancos': () => import('../pages/admin/AdminBanks'),
  '/admin/planos': () => import('../pages/admin/AdminPlansPackages'),
  '/admin/feed-pago': () => import('../pages/admin/AdminViewerFeed'),
  '/admin/comunidade-cupoes': () => import('../pages/admin/AdminCommunityCoupons'),
  '/admin/participacao': () => import('../pages/admin/AdminParticipation'),
  '/admin/moderacao': () => import('../pages/admin/AdminModeration'),
  '/admin/distribuicao': () => import('../pages/admin/AdminDistribution'),
  '/admin/qualidade': () => import('../pages/admin/AdminQuality'),
  '/admin/auditoria': () => import('../pages/admin/AdminAudit'),
  '/admin/recebimentos': () => import('../pages/admin/AdminPayouts'),
  '/admin/carteira': () => import('../pages/admin/AdminWallet'),
  '/admin/obrigacoes': () => import('../pages/admin/AdminObligations'),
  '/admin/relatorios-financeiros': () => import('../pages/admin/AdminFinanceReports'),
  '/admin/relatorios': () => import('../pages/admin/AdminReports'),
  '/admin/utilizadores': () => import('../pages/admin/AdminUsers'),
  '/admin/kyc': () => import('../pages/admin/AdminKyc'),
  '/admin/risco': () => import('../pages/admin/AdminRisk'),
  '/admin/seguranca': () => import('../pages/admin/AdminSecurity'),
};


export const publicPageLoaders: Record<string, PageLoader> = {
  '/': () => import('../pages/Landing'),
  '/mercado': () => import('../pages/Marketplace'),
  '/lojas': () => import('../pages/StoresPage'),
  '/loja': () => import('../pages/StorePublic'),
  '/anuncio': () => import('../pages/AdDetail'),
  '/publicidade': () => import('../pages/ExternalAdPortal'),
  '/tabelas': () => import('../pages/PublicTables'),
  '/transparencia': () => import('../pages/Transparency'),
  '/como-funciona': () => import('../pages/HowItWorks'),
  '/planos': () => import('../pages/Plans'),
  '/participacao': () => import('../pages/Participation'),
  '/aplicativo': () => import('../pages/AppPage'),
  '/empresa': () => import('../pages/CompanyPage'),
  '/entrar': () => import('../pages/Login'),
  '/registar': () => import('../pages/Register'),
  '/recuperar-password': () => import('../pages/ForgotPassword'),
  '/redefinir-password': () => import('../pages/ResetPassword'),
  '/termos': () => import('../pages/Legal'),
  '/privacidade': () => import('../pages/Legal'),
  '/politica-pagamentos': () => import('../pages/PaymentPolicy'),
  '/demonstracao-pagamentos': () => import('../pages/PaymentDemo'),
  '/ver': () => import('../pages/Audience'),
};

export const pageLoaders: Record<string, PageLoader> = {
  ...publicPageLoaders,
  ...appPageLoaders,
};

const prefetched = new Set<string>();

function normalized(pathname: string) {
  return pathname === '/' ? '/' : pathname.replace(/\/+$/, '');
}

export function prefetchRoute(pathname: string) {
  const path = normalized(pathname);
  const loader =
    pageLoaders[path] ??
    pageLoaders[`/${path.split('/').filter(Boolean)[0] ?? ''}`];
  if (!loader || prefetched.has(path)) return;
  prefetched.add(path);
  void loader().catch(() => prefetched.delete(path));
}


