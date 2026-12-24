import type {
  ActivityEvent,
  Ad,
  AdMetrics,
  AdReview,
  AdSession,
  AdTaskType,
  AdTaskSubmission,
  CompanyModelSettings,
  CompanyVaultBalance,
  AdminOverview,
  AdminReports,
  AdminStoreDeclaration,
  AuditLog,
  DistributionEvent,
  DistributionEventRow,
  DistributionRules,
  FinanceMovement,
  FinanceObligationTotal,
  FinanceSalesTotal,
  FinanceStoreSummary,
  FinanceSummary,
  PackageFinanceReport,
  FinanceVault,
  JoinPayment,
  PlatformBankAccount,
  PayoutAccount,
  Profile,
  RewardSettings,
  Role,
  Sale,
  SessionUser,
  StaffMember,
  Store,
  StoreDashboard,
  StoreDebtNotice,
  StoreFinance,
  StoreFinancialObligation,
  StoreMetrics,
  StorePackageOffer,
  PackagePurchase,
  SubscriptionPlan,
  AdPackage,
  UserWallet,
  PointSummary,
  PointLedgerEntry,
  PointBonusResult,
  ViewerPackage,
  ViewerPackageState,
  ViewerPackagePurchase,
  ViewerPackageInput,
  ViewerPackageAdminPurchase,
  PaidFeedSummary,
  PaidFeedSettings,
  AdminWalletOverview,
  WalletEarning,
  UserWithdrawal,
  WalletBalance,
  WalletUser,
  AdminWithdrawal,
  CompanyRevenue,
  PlatformPurchase,
  CurrencyRate,
  PublicPlatformTerms,
  OfficialAppSettings,
  WalletSettings,
  SiteMedia,
  SiteMediaSlot,
  SiteStat,
  SiteVideo,
  VideoCatalog,
  AffiliateSummary,
  CompanyPartner,
  CompanyProfile,
  PackageCooldown,
  StorePayoutBeneficiary,
  StorePaymentReport,
  StorePaymentReportItem,
  StorePaymentReportPreview,
  AdminStorePaymentReport,
  StoreCompliance,
  AdminStoreCompliance,
  PaymentCycleClosure,
  PaymentCycleOverview,
  StoreComplianceStatus,
  ExternalManagerPublic,
  ExternalAdRequestCreated,
  ExternalAdRequest,
  ExternalManagerData,
  ExternalManagerSettings,
  ExternalPayoutMethod,
  AdminExternalAds,
  AdImportResult,
  ValidationSettings,
  UserSuspension,
  KycStatus,
  KycSubmission,
  AdminKycRequest,
  ReserveOverviewRow,
  SecuritySettings,
  LaunchReadiness,
  AdminRiskOverview,
  FraudWatchAccount,
  FraudWatchAccountPayload,
  MfaStatus,
  MfaEnrollment,
  StoreCommunity,
  StoreCommunityAdminRow,
  StoreCoupon,
  StoreCouponRedemption,
  StoreCouponValidation,
  ParticipationPlan,
  ParticipationStoreOffer,
  StoreVaultSummary,
  StoreVaultSettings,
  ParticipationPayment,
  ParticipationPurchase,
  ParticipationReturn,
  ParticipationSummary,
  DeclarationRecord,
  DeclarationPayment,
  DeclarationSeal,
  DeclarationBenefit,
  DeclarationUiStatus,
  AdminParticipationRow,
  DeclarationSettings,
  CommunitySettings,
} from '../types';
import {
  ApiError,
  type AdFilters,
  type AdPayload,
  type BankAccountPayload,
  type JoinProofPayload,
  type NewStoreInput,
  type PackagePayload,
  type PackagePurchasePayload,
  type PayoutPayload,
  type PlanPayload,
  type TikTokCashPayApi,
  type SalePayload,
  type SignUpProfile,
  type StoreCouponPayload,
  type StoreFilters,
  type StoreObligationPayload,
  type StorePackageOfferPayload,
  type ExternalAdPaymentPayload,
  type ExternalAdRequestPayload,
  type ExternalManagerSettingsInput,
  type ExternalPayoutMethodInput,
  type ParticipationPlanPayload,
  type ParticipationPurchasePayload,
  type StoreParticipationPurchasePayload,
  type StoreParticipationOfferPayload,
  type DeclarationPayload,
} from './backend';
import { normalizeVideoUrl } from './validation';
import { canActivateAd, canTransitionSale, isSubscriptionActive, selectNextAd } from './domain';
import { slugify } from './format';
import { calculatePackagePricing } from './packagePricing';
import { CURRENCIES, DEFAULT_COUNTRY, DEFAULT_CURRENCY, currencyForCountry, publicUrl } from './config';
import { validateProofFile } from './validation';

const STORAGE_KEY = 'tiktokcashpay.demo.v1';
const SESSION_KEY = 'tiktokcashpay.demo.session';

interface DemoFinancialAccount {
  id: string;
  code: string;
  name: string;
  kind: 'vault' | 'revenue' | 'expense' | 'clearing' | 'liability';
  currency: string;
  is_active: boolean;
}

interface DemoFinancialTransaction {
  id: string;
  kind: string;
  reference_type: string | null;
  reference_id: string | null;
  description: string;
  currency: string;
  created_by: string | null;
  created_at: string;
  idempotency_key: string | null;
}

interface DemoFinancialEntry {
  id: string;
  transaction_id: string;
  account_id: string;
  direction: 'debit' | 'credit';
  amount: number;
  currency: string;
  created_at: string;
}

interface DemoEarning extends WalletEarning {
  user_id: string;
}

interface DemoWithdrawal extends UserWithdrawal {
  user_id: string;
  suspicion: boolean;
  suspicion_notes: string | null;
}

interface DemoDb {
  profiles: Profile[];
  passwords: Record<string, string>;
  roles: Record<string, Role[]>;
  stores: Store[];
  joinPayments: JoinPayment[];
  storeCommunities: StoreCommunity[];
  storeCoupons: StoreCoupon[];
  couponRedemptions: StoreCouponRedemption[];
  communityRequired: boolean;
  communityMinMembers: number;
  participationPlans: ParticipationPlan[];
  participationPayments: ParticipationPayment[];
  participationPurchases: ParticipationPurchase[];
  participationReturns: ParticipationReturn[];
  declarationRecords: DeclarationRecord[];
  declarationPayments: DeclarationPayment[];
  declarationSeals: DeclarationSeal[];
  declarationBenefits: DeclarationBenefit[];
  participationSettings: DeclarationSettings;
  bankAccounts: PlatformBankAccount[];
  payoutAccounts: PayoutAccount[];
  ads: Ad[];
  reviews: AdReview[];
  sales: Sale[];
  rules: DistributionRules;
  distributions: DistributionEventRow[];
  audit: AuditLog[];
  financialAccounts: DemoFinancialAccount[];
  financialTransactions: DemoFinancialTransaction[];
  financialEntries: DemoFinancialEntry[];
  obligations: StoreFinancialObligation[];
  currencyRates: CurrencyRate[];
  financeSettings: WalletSettings;
  officialApp: OfficialAppSettings;
  earnings: DemoEarning[];
  withdrawals: DemoWithdrawal[];
  companyRevenues: CompanyRevenue[];
  taskSubmissions: AdTaskSubmission[];
  purchases: PlatformPurchase[];
  plans: SubscriptionPlan[];
  packages: AdPackage[];
  packageOffers: StorePackageOffer[];
  packagePurchases: PackagePurchase[];
  siteMedia: SiteMedia[];
  siteStats: SiteStat[];
  siteVideos: SiteVideo[];
  companyProfile: CompanyProfile;
  companyPartners: CompanyPartner[];
  externalSettings: Record<string, ExternalManagerSettings>;
  externalMethods: ExternalPayoutMethod[];
  externalRequests: ExternalAdRequest[];
  suspensions: UserSuspension[];
  validation: ValidationSettings;
  fraudWatchAccounts: FraudWatchAccount[];
  paymentReports: StorePaymentReport[];
  compliance: StoreCompliance[];
  paymentClosures: PaymentCycleClosure[];
}

function uid() {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `id-${Math.random().toString(36).slice(2)}-${Date.now()}`;
}

function affiliateCodeFor(userId: string) {
  return userId.replace(/-/g, '').slice(0, 6).toUpperCase() + '01';
}

function emptyMetrics(): AdMetrics {
  return {
    impressions: 0,
    starts: 0,
    completions: 0,
    abandonments: 0,
    complaints: 0,
    avg_watched_seconds: 0,
  };
}



function demoSiteMedia(): SiteMedia[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'demo-hero',
      slot: 'hero',
      title: 'Publicidade que faz o participante crescer.',
      subtitle: 'Participantes, lojas e empresas, com regras claras e distribuição auditada.',
      image_url: '/media/hero-market.jpg',
      link_url: '/mercado',
      sort_order: 0,
      is_active: true,
      created_at: now,
      updated_at: now,
    },
    {
      id: 'demo-slide-1',
      slot: 'carousel',
      title: 'Uma montra, muitas histórias.',
      subtitle: 'Lojas que constroem clientes todos os dias.',
      image_url: '/media/carousel-storefront.jpg',
      link_url: '/lojas',
      sort_order: 1,
      is_active: true,
      created_at: now,
      updated_at: now,
    },
    {
      id: 'demo-slide-2',
      slot: 'carousel',
      title: 'O pagamento também é parte da experiência.',
      subtitle: 'Confirmação clara, conta verificada e registo para auditoria.',
      image_url: '/media/carousel-payment.jpg',
      link_url: '/como-funciona',
      sort_order: 2,
      is_active: true,
      created_at: now,
      updated_at: now,
    },
    {
      id: 'demo-slide-3',
      slot: 'carousel',
      title: 'Produto, pessoas e proximidade.',
      subtitle: 'A distribuição certa para quem já está pronto para comprar.',
      image_url: '/media/carousel-retail.jpg',
      link_url: '/mercado',
      sort_order: 3,
      is_active: true,
      created_at: now,
      updated_at: now,
    },
  ];
}

function demoSiteStats(): SiteStat[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'demo-stat-stores',
      label_pt: 'Lojas ativas',
      label_en: 'Active stores',
      label_fr: 'Boutiques actives',
      value: '0',
      suffix: '',
      sort_order: 1,
      is_active: true,
      created_at: now,
      updated_at: now,
    },
    {
      id: 'demo-stat-ads',
      label_pt: 'Anúncios ativos',
      label_en: 'Active ads',
      label_fr: 'Annonces actives',
      value: '0',
      suffix: '',
      sort_order: 2,
      is_active: true,
      created_at: now,
      updated_at: now,
    },
    {
      id: 'demo-stat-downloads',
      label_pt: 'Downloads',
      label_en: 'Downloads',
      label_fr: 'Téléchargements',
      value: '0',
      suffix: '',
      sort_order: 3,
      is_active: true,
      created_at: now,
      updated_at: now,
    },
    {
      id: 'demo-stat-subscription',
      label_pt: 'Assinatura de loja',
      label_en: 'Store subscription',
      label_fr: 'Abonnement boutique',
      value: 'Planos na moeda local',
      suffix: 'por semestre',
      sort_order: 4,
      is_active: true,
      created_at: now,
      updated_at: now,
    },
  ];
}

function defaultFinanceSettings(): WalletSettings {
  return {
    withdrawal_limit_usd: 100,
    withdrawal_fee_pct: 0,
    withdrawal_sla_hours: 48,
    auto_reward_enabled: true,
    reward_per_complete_usd: 0.095,
    store_charge_per_complete_usd: 0.02,
    store_obligation_due_days: 5,
    package_margin_enforced: true,
  };
}

function defaultValidationSettings(): ValidationSettings {
  return {
    store_request_hours: 48,
    external_ad_review_hours: 24,
    external_payment_confirm_hours: 48,
    external_payment_suspension_days: 10,
  };
}

function defaultParticipationSettings(): DeclarationSettings {
  return {
    participation_enabled: true,
    declaration_enabled: true,
    participation_requires_kyc: true,
    declaration_threshold_pct: 420,
    declaration_fee_pct: 15,
    declaration_bonus_pct: 18,
    declaration_near_limit_pct: 80,
    declaration_period_days: 10,
  };
}

function demoParticipationPlans(): ParticipationPlan[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'demo-participation-plan',
      code: 'participacao_inicial',
      name: 'Participação Inicial',
      description: 'Plano de demonstração para o banco de pacotes.',
      price_usd: 100,
      currency: 'USD',
      participation_pct: 10,
      declaration_threshold_pct: 420,
      declaration_fee_pct: 15,
      declaration_bonus_pct: 18,
      return_multiplier: 2,
      ad_limit: 10,
      daily_start_cap: 100,
      duration_days: 365,
      terms_version: '2026-12-15',
      is_active: true,
      sort_order: 1,
      created_at: now,
      updated_at: now,
    },
  ];
}

function buildSeed(): DemoDb {
  return {
    profiles: [],
    passwords: {},
    roles: {},
    stores: [],
    joinPayments: [],
    storeCommunities: [],
    storeCoupons: [],
    couponRedemptions: [],
    communityRequired: false,
    communityMinMembers: 100,
    participationPlans: demoParticipationPlans(),
    participationPayments: [],
    participationPurchases: [],
    participationReturns: [],
    declarationRecords: [],
    declarationPayments: [],
    declarationSeals: [],
    declarationBenefits: [],
    participationSettings: defaultParticipationSettings(),
    bankAccounts: demoBankAccounts(),
    payoutAccounts: [],
    ads: [],
    reviews: [],
    sales: [],
    rules: {
      frequency_cap_per_hour: 3,
      min_quality_score: 0.35,
      max_share_per_store_pct: 45,
      house_share_pct: 55,
      updated_at: new Date().toISOString(),
    },
    distributions: [],
    audit: [],
    financialAccounts: demoFinancialAccounts(),
    financialTransactions: [],
    financialEntries: [],
    obligations: [],
    currencyRates: demoCurrencyRates(),
    financeSettings: defaultFinanceSettings(),
    officialApp: { url: null, version: '1.1.0', enabled: false },
    earnings: [],
    withdrawals: [],
    companyRevenues: [],
    taskSubmissions: [],
    purchases: [],
    plans: demoPlans(),
    packages: demoPackages(),
    packageOffers: [],
    packagePurchases: [],
    siteMedia: demoSiteMedia(),
    siteStats: demoSiteStats(),
    siteVideos: [],
    companyProfile: demoCompanyProfile(),
    companyPartners: [],
    externalSettings: {},
    externalMethods: [],
    externalRequests: [],
    suspensions: [],
    validation: defaultValidationSettings(),
    fraudWatchAccounts: [],
    paymentReports: [],
    compliance: [],
    paymentClosures: [],
  };
}

function demoCompanyProfile(): CompanyProfile {
  return {
    id: 1,
    display_name: 'TikTok CashPay',
    legal_name: '',
    tax_id: '',
    email: '',
    phone: '',
    address: '',
    company_type: '',
    registered_office: '',
    sic_code: '',
    director_name: '',
    website: publicUrl,
    description: 'Marketplace de publicidade.',
    logo_url: '',
    updated_at: new Date().toISOString(),
  };
}

function demoCurrencyRates(): CurrencyRate[] {
  return [
    { currency: 'USD', units_per_usd: 1 },
    { currency: 'GBP', units_per_usd: 0.79 },
    { currency: 'AOA', units_per_usd: 920 },
    { currency: 'EUR', units_per_usd: 0.92 },
    { currency: 'BRL', units_per_usd: 5.45 },
    { currency: 'MZN', units_per_usd: 63.9 },
    { currency: 'CVE', units_per_usd: 92.5 },
  ];
}

function demoPlans(): SubscriptionPlan[] {
  const now = new Date().toISOString();
  return [
    ['loja_semestral', 'Plano mínimo', 25, 50, 3, 1, 0],
    ['plano_2', 'Plano 2', 45, 100, 10, 1, 5],
    ['plano_3', 'Plano 3', 80, 200, 25, 2, 15],
    ['plano_4', 'Plano 4', 100, 400, 50, 3, 30],
  ].map(([code, name, price, daily, ads, stores, external], index) => ({
    code: String(code),
    name: String(name),
    description: 'Plano de loja TikTok CashPay.',
    price_usd: Number(price),
    period_months: 6,
    daily_start_cap: Number(daily),
    ad_limit: Number(ads),
    retention_pct: 50,
    priority: index * 10,
    max_stores: Number(stores),
    features: [`${ads} anúncios ativos`, `${daily} inícios por dia`, `${stores} loja(s)`],
    is_active: true,
    is_featured: index === 1,
    external_ad_limit: Number(external),
    external_redotpay: String(code) === 'plano_4',
    created_at: now,
    updated_at: now,
  }));
}

function demoPackages(): AdPackage[] {
  const now = new Date().toISOString();
  const rows = [
    ['starter', 'Starter', 5],
    ['basic', 'Basic', 10],
    ['standard', 'Standard', 30],
    ['advanced', 'Advanced', 50],
    ['premium', 'Premium', 100],
    ['gold', 'Gold', 150],
    ['vip', 'VIP', 200],
  ] as const;
  return rows.map(([code, name, price], index) => ({
    id: `demo-package-${code}`,
    code,
    name,
    description: `Pacote ${name}.`,
    price_amount: price,
    currency: DEFAULT_CURRENCY,
    total_views: 0,
    daily_views: 0,
    duration_days: 7,
    reward_per_view_usd: 0.095,
    is_active: false,
    sort_order: (index + 1) * 10,
    created_at: now,
    updated_at: now,
  }));
}

function demoFinancialAccounts(): DemoFinancialAccount[] {
  const rows: { code: string; name: string; kind: DemoFinancialAccount['kind'] }[] = [
    { code: 'platform_profit', name: 'Lucro da plataforma', kind: 'vault' },
    { code: 'payment_reserve', name: 'Reserva para pagamentos', kind: 'vault' },
    { code: 'company_clearing', name: 'Clearing da empresa', kind: 'clearing' },
    { code: 'company_tax', name: 'Cofre de imposto', kind: 'vault' },
    { code: 'company_participants', name: 'Cofre de participantes', kind: 'vault' },
    { code: 'company_profit', name: 'Cofre de lucro', kind: 'vault' },
    { code: 'platform_revenue', name: 'Receita da plataforma', kind: 'revenue' },
    { code: 'platform_expense', name: 'Despesas da plataforma', kind: 'expense' },
    { code: 'user_wallet_liability', name: 'Valores devidos a utilizadores', kind: 'liability' },
  ];
  return ['USD', 'AOA', ...CURRENCIES.filter((currency) => currency !== 'USD')].flatMap((currency) =>
    rows.map((row) => ({
      id: `account-${row.code}-${currency}`,
      code: row.code,
      name: row.name,
      kind: row.kind,
      currency,
      is_active: true,
    })),
  );
}

function demoBankAccounts(): PlatformBankAccount[] {
  const ukBanks = ['Barclays', 'HSBC UK', 'Lloyds Bank', 'NatWest', 'Santander UK', 'Nationwide', 'TSB', 'Halifax'];
  const aoBanks = ['Banco BAI', 'BFA', 'Banco Angolano de Investimentos', 'Standard Bank Angola'];
  const ukAccounts = Array.from({ length: 16 }, (_, index) => ({
    id: `demo-bank-${index + 1}`,
    country: DEFAULT_COUNTRY,
    bank_name: ukBanks[index % ukBanks.length],
    account_holder: 'TikTok CashPay Demo',
    currency: DEFAULT_CURRENCY,
    account_number: `GB00 0000 0000 0000 00${String(index + 1).padStart(2, '0')}`,
    instructions: 'Transferência bancária. Indique a referência no descritivo.',
    is_preferred: index === 0,
    status: 'active' as const,
    method: 'iban' as const,
    label: `IBAN ${index + 1}`,
    created_at: new Date(2026, 0, index + 1).toISOString(),
  }));
  const aoAccounts = Array.from({ length: 4 }, (_, index) => ({
    id: `demo-bank-${17 + index}`,
    country: 'Angola',
    bank_name: aoBanks[index % aoBanks.length],
    account_holder: 'TikTok CashPay Demo',
    currency: 'AOA',
    account_number: `AO06 0000 0000 0000 00${String(index + 1).padStart(2, '0')}`,
    instructions: 'Transferência bancária. Indique a referência no descritivo.',
    is_preferred: index === 0,
    status: 'active' as const,
    method: 'iban' as const,
    label: `IBAN Angola ${index + 1}`,
    created_at: new Date(2026, 0, 17 + index).toISOString(),
  }));
  return [...ukAccounts, ...aoAccounts];
}

function dayNumber() {
  return Math.floor(Date.now() / 86_400_000);
}

function demoAssignedBank(db: DemoDb, country: string, currency?: string) {
  const accounts = db.bankAccounts.filter(
    (b) =>
      b.status === 'active' &&
      b.country === country &&
      (!currency || b.currency.toUpperCase() === currency.toUpperCase()),
  );
  if (accounts.length === 0) return null;
  return accounts[dayNumber() % accounts.length];
}

function readDb(): DemoDb {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const db = JSON.parse(raw) as DemoDb;
      db.financialAccounts ??= demoFinancialAccounts();
      for (const account of demoFinancialAccounts()) {
        if (!db.financialAccounts.some((row) => row.code === account.code && row.currency === account.currency)) {
          db.financialAccounts.push(account);
        }
      }
      db.financialTransactions ??= [];
      db.financialEntries ??= [];
      db.obligations ??= [];
      db.storeCommunities ??= [];
      db.storeCoupons ??= [];
      db.couponRedemptions ??= [];
      db.communityRequired ??= false;
      db.communityMinMembers ??= 100;
      db.participationPlans ??= demoParticipationPlans();
      db.participationPayments ??= [];
      db.participationPurchases ??= [];
      db.participationReturns ??= [];
      db.declarationRecords ??= [];
      db.declarationPayments ??= [];
      db.declarationSeals ??= [];
      db.declarationBenefits ??= [];
      db.participationSettings = { ...defaultParticipationSettings(), ...db.participationSettings };
      db.currencyRates ??= demoCurrencyRates();
      db.siteMedia ??= demoSiteMedia();
      db.siteStats ??= demoSiteStats();
      db.companyProfile ??= demoCompanyProfile();
      db.companyPartners ??= [];
      db.siteVideos ??= [];
      db.externalSettings ??= {};
      db.externalMethods ??= [];
      db.externalRequests ??= [];
      db.suspensions ??= [];
      db.validation ??= defaultValidationSettings();
      db.fraudWatchAccounts ??= [];
      db.paymentReports ??= [];
      db.compliance ??= [];
      db.paymentClosures ??= [];
      db.officialApp = db.officialApp ?? { url: null, version: '1.1.0', enabled: false };
      db.financeSettings = {
        ...defaultFinanceSettings(),
        ...db.financeSettings,
        auto_reward_enabled: db.financeSettings?.auto_reward_enabled ?? true,
        reward_per_complete_usd: db.financeSettings?.reward_per_complete_usd ?? 0.095,
        store_charge_per_complete_usd: db.financeSettings?.store_charge_per_complete_usd ?? 0.02,
        store_obligation_due_days: db.financeSettings?.store_obligation_due_days ?? 5,
        package_margin_enforced: db.financeSettings?.package_margin_enforced ?? true,
      };
      db.earnings ??= [];
      db.withdrawals ??= [];
      db.companyRevenues ??= [];
      db.purchases ??= [];
      db.plans ??= demoPlans();
      db.packages ??= demoPackages();
      db.packageOffers ??= [];
      db.packagePurchases ??= [];
      for (const plan of demoPlans()) {
        if (!db.plans.some((row) => row.code === plan.code)) db.plans.push(plan);
      }
      db.plans = db.plans.map((plan) => ({
        ...plan,
        external_ad_limit: plan.external_ad_limit ?? 0,
        external_redotpay: plan.external_redotpay ?? false,
      }));
      for (const pack of demoPackages()) {
        if (!db.packages.some((row) => row.code === pack.code)) db.packages.push(pack);
      }
      db.stores = db.stores.map((store) => ({ ...store, plan_code: store.plan_code || 'loja_semestral' }));
      db.profiles = db.profiles.map((profile) => ({
        ...profile,
        currency: profile.currency || currencyForCountry(profile.country),
      }));
      return db;
    }
  } catch {
    /* storage indisponível: recomeça com a semente */
  }
  const seed = buildSeed();
  writeDb(seed);
  return seed;
}

function writeDb(db: DemoDb) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch {
    /* ignora quota */
  }
}

function readSessionId(): string | null {
  try {
    return localStorage.getItem(SESSION_KEY);
  } catch {
    return null;
  }
}

function writeSessionId(id: string | null) {
  try {
    if (id) localStorage.setItem(SESSION_KEY, id);
    else localStorage.removeItem(SESSION_KEY);
  } catch {
    /* ignora */
  }
}


const VIEWER_LINK_KEY = 'tiktokcashpay.demo.viewerlink';

function readViewerLinks(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(VIEWER_LINK_KEY) ?? '{}') as Record<string, string>;
  } catch {
    return {};
  }
}

function writeViewerLink(profileId: string, ref: string) {
  try {
    const links = readViewerLinks();
    links[profileId] = ref;
    localStorage.setItem(VIEWER_LINK_KEY, JSON.stringify(links));
  } catch {
    /* ignora */
  }
}

function withActiveAds(db: DemoDb, store: Store): Store {
  const community = db.storeCommunities.find((row) => row.store_id === store.id);
  return {
    ...store,
    active_ads: db.ads.filter((a) => a.store_id === store.id && a.status === 'active').length,
    community_status: community?.status ?? null,
    community_type: community?.community_type ?? null,
    community_url: community?.community_url ?? null,
    community_name: community?.community_name ?? null,
    members_declared: community?.members_declared ?? null,
    members_confirmed: community?.members_confirmed ?? null,
    community_review_reason: community?.review_reason ?? null,
  };
}

function validCommunityUrl(type: string, raw: string): boolean {
  const url = raw.trim().toLowerCase();
  if (!url || /\s/.test(url) || !url.startsWith('https://')) return false;
  if (type === 'whatsapp') {
    return (
      /^https:\/\/chat\.whatsapp\.com\/[a-z0-9_-]{10,}$/.test(url) ||
      /^https:\/\/(www\.)?whatsapp\.com\/channel\/[a-z0-9_-]{10,}$/.test(url)
    );
  }
  if (type === 'telegram') return /^https:\/\/(t\.me|telegram\.me)\/[a-z0-9_+/-]{3,}$/.test(url);
  return false;
}

function resolveDemoCoupon(db: DemoDb, code: string, userId: string): StoreCoupon | null {
  const normalized = code.trim().toUpperCase();
  if (!normalized) return null;
  if (!/^[A-Z0-9-]{4,32}$/.test(normalized)) {
    throw new ApiError('Cupão inválido ou indisponível.', 'invalid_coupon');
  }
  const coupon = db.storeCoupons.find((row) => row.code === normalized);
  const now = Date.now();
  if (
    !coupon ||
    !coupon.is_active ||
    (coupon.starts_at && new Date(coupon.starts_at).getTime() > now) ||
    (coupon.ends_at && new Date(coupon.ends_at).getTime() < now) ||
    coupon.used_count >= coupon.max_uses
  ) {
    throw new ApiError('Cupão inválido ou indisponível.', 'invalid_coupon');
  }
  if (db.couponRedemptions.some((row) => row.coupon_id === coupon.id && row.user_id === userId)) {
    throw new ApiError('Já utilizou este cupão.', 'coupon_used');
  }
  return coupon;
}

function maybeActivateStore(db: DemoDb, storeId: string): void {
  const store = db.stores.find((row) => row.id === storeId);
  if (!store || !['payment_pending', 'under_review'].includes(store.status)) return;
  const community = db.storeCommunities.find((row) => row.store_id === storeId);
  if (community && community.status !== 'approved') return;
  if (db.communityRequired && !community) return;
  const payment = db.joinPayments
    .filter((row) => row.store_id === storeId && row.status === 'confirmed')
    .sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
  if (!payment) return;
  const plan = db.plans.find((row) => row.code === (payment.plan_code || store.plan_code));
  const start = payment.period_start ? new Date(payment.period_start) : new Date();
  const end = payment.period_end ? new Date(payment.period_end) : new Date(start);
  if (!payment.period_end) end.setMonth(end.getMonth() + (payment.period_months ?? plan?.period_months ?? 6));
  payment.period_start ??= start.toISOString().slice(0, 10);
  payment.period_end ??= end.toISOString().slice(0, 10);
  store.status = 'active';
  store.subscription_started_at = start.toISOString();
  store.subscription_expires_at = end.toISOString();
  if (plan) {
    store.plan_code = plan.code;
    store.ad_limit = plan.ad_limit;
    store.daily_start_cap = plan.daily_start_cap;
    store.retention_pct = plan.retention_pct;
  }
  ensureSubscriptionRevenue(db);
}

function participationUiStatus(db: DemoDb, purchase: ParticipationPurchase): DeclarationUiStatus {
  const latest = db.declarationRecords
    .filter((row) => row.purchase_id === purchase.id)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
  if (latest?.status === 'completed') return 'completed';
  if (latest?.status === 'payment_pending') return 'payment_pending';
  if (purchase.return_accrued >= purchase.threshold_amount) return 'required';
  const near = (purchase.threshold_amount * purchase.declaration_near_limit_pct) / 100;
  if (purchase.return_accrued >= near) return 'near_limit';
  return 'not_eligible';
}

function participationPercent(purchase: ParticipationPurchase): number {
  if (purchase.amount_local <= 0) return 0;
  return Math.round((purchase.return_accrued / purchase.amount_local) * 10000) / 100;
}

function participationWeeklyTotal(
  db: DemoDb,
  userId: string,
  currency: string,
  start: string,
  end: string,
): number {
  return db.earnings
    .filter((row) => {
      if (row.user_id !== userId || row.currency !== currency || row.status !== 'approved') return false;
      const day = row.created_at.slice(0, 10);
      return day >= start && day <= end;
    })
    .reduce((sum, row) => sum + row.amount, 0);
}

function applyLocalDeclarationBenefit(db: DemoDb, benefit: DeclarationBenefit): void {
  if (benefit.status !== 'pending') return;
  const store = db.stores.find((row) => row.owner_id === benefit.user_id && row.status === 'active');
  if (!store) return;
  const nextAdLimit = Math.min(100, store.ad_limit + benefit.ad_limit_bonus);
  const nextCap = Math.min(100000, (store.daily_start_cap ?? 50) + benefit.daily_start_cap_bonus);
  benefit.applied_ad_limit = Math.max(0, nextAdLimit - store.ad_limit);
  benefit.applied_daily_start_cap = Math.max(0, nextCap - (store.daily_start_cap ?? 50));
  benefit.store_id = store.id;
  benefit.status = 'applied';
  benefit.applied_at = new Date().toISOString();
  store.ad_limit = nextAdLimit;
  store.daily_start_cap = nextCap;
}

function expireLocalDeclarationBenefits(db: DemoDb): number {
  let count = 0;
  const now = Date.now();
  for (const benefit of db.declarationBenefits) {
    if (benefit.status !== 'applied' || !benefit.expires_at) continue;
    if (new Date(benefit.expires_at).getTime() >= now) continue;
    const store = benefit.store_id ? db.stores.find((row) => row.id === benefit.store_id) : null;
    if (store) {
      store.ad_limit = Math.max(1, store.ad_limit - benefit.applied_ad_limit);
      store.daily_start_cap = Math.max(1, (store.daily_start_cap ?? 50) - benefit.applied_daily_start_cap);
    }
    benefit.status = 'expired';
    benefit.reversed_at = new Date().toISOString();
    count += 1;
  }
  return count;
}

function toSession(db: DemoDb, profile: Profile): SessionUser {
  const roles = db.roles[profile.id] ?? [];
  return { ...profile, roles, isStaff: roles.length > 0, isAdmin: roles.includes('admin') };
}

function requireUser(db: DemoDb): SessionUser {
  const id = readSessionId();
  const profile = db.profiles.find((p) => p.id === id);
  if (!profile) throw new ApiError('Sessão expirada. Entre novamente.', 'unauthorized');
  return toSession(db, profile);
}

function isOwner(db: DemoDb, user: SessionUser, storeId: string) {
  return db.stores.some((s) => s.id === storeId && s.owner_id === user.id);
}

function requireOwner(db: DemoDb, storeId: string): { user: SessionUser; store: Store } {
  const user = requireUser(db);
  const store = db.stores.find((s) => s.id === storeId);
  if (!store) throw new ApiError('Loja não encontrada.', 'not_found');
  if (!isOwner(db, user, storeId)) throw new ApiError('Sem permissão para esta loja.', 'forbidden');
  return { user, store };
}

function externalPlan(db: DemoDb, store: Store): SubscriptionPlan | undefined {
  return db.plans.find((plan) => plan.code === store.plan_code);
}

function externalEligible(db: DemoDb, store: Store): boolean {
  const plan = externalPlan(db, store);
  const notExpired = !store.subscription_expires_at || new Date(store.subscription_expires_at).getTime() > Date.now();
  return store.status === 'active' && Boolean(plan?.is_active) && (plan?.external_ad_limit ?? 0) > 0 && notExpired;
}

function activeSuspension(db: DemoDb, userId: string): UserSuspension | undefined {
  const now = Date.now();
  return db.suspensions.find(
    (row) =>
      row.user_id === userId &&
      row.status === 'active' &&
      new Date(row.starts_at).getTime() <= now &&
      new Date(row.ends_at).getTime() > now,
  );
}

function requireExternalManager(db: DemoDb, storeId: string) {
  const { user, store } = requireOwner(db, storeId);
  if (!externalEligible(db, store)) {
    throw new ApiError('O plano da loja não inclui gestão de publicidade externa.', 'forbidden');
  }
  if (activeSuspension(db, user.id)) {
    throw new ApiError('A conta está suspensa para publicidade externa.', 'forbidden');
  }
  return { user, store, plan: externalPlan(db, store)! };
}

function requireStaff(db: DemoDb): SessionUser {
  const user = requireUser(db);
  if (!user.isStaff) throw new ApiError('Acesso restrito à administração.', 'forbidden');
  return user;
}

function requireAdminRole(db: DemoDb): SessionUser {
  const user = requireStaff(db);
  if (!user.isAdmin) throw new ApiError('Apenas administradores podem executar esta ação.', 'forbidden');
  return user;
}

function requireFinance(db: DemoDb): SessionUser {
  const user = requireStaff(db);
  if (!user.roles.some((role) => role === 'admin' || role === 'finance')) {
    throw new ApiError('Sem permissão financeira.', 'forbidden');
  }
  return user;
}

function requireModerationView(db: DemoDb): SessionUser {
  const user = requireStaff(db);
  if (!user.roles.some((role) => role === 'admin' || role === 'moderator' || role === 'support')) {
    throw new ApiError('Sem permissão para ver a moderação.', 'forbidden');
  }
  return user;
}

function requireModerate(db: DemoDb): SessionUser {
  const user = requireStaff(db);
  if (!user.roles.some((role) => role === 'admin' || role === 'moderator')) {
    throw new ApiError('Sem permissão de moderação.', 'forbidden');
  }
  return user;
}

function audit(
  db: DemoDb,
  actor: string,
  action: string,
  entity: string,
  entityId: string | null,
  reason: string | null,
  before: Record<string, unknown> | null,
  after: Record<string, unknown> | null,
) {
  db.audit.unshift({
    id: uid(),
    actor_name: actor,
    action,
    entity,
    entity_id: entityId,
    reason,
    before,
    after,
    created_at: new Date().toISOString(),
  });
}

function accountBalance(db: DemoDb, accountId: string) {
  return db.financialEntries
    .filter((entry) => entry.account_id === accountId)
    .reduce((sum, entry) => sum + (entry.direction === 'debit' ? entry.amount : -entry.amount), 0);
}

function postFinancialTransaction(
  db: DemoDb,
  input: {
    kind: string;
    referenceType: string | null;
    referenceId: string | null;
    description: string;
    currency: string;
    idempotencyKey: string;
    debitCode: string;
    creditCode: string;
    amount: number;
    actorId: string | null;
  },
) {
  if (input.amount <= 0) throw new ApiError('Valor financeiro inválido.', 'invalid_input');
  if (db.financialTransactions.some((row) => row.idempotency_key === input.idempotencyKey)) return null;
  const debit = db.financialAccounts.find(
    (row) => row.code === input.debitCode && row.currency === input.currency && row.is_active,
  );
  const credit = db.financialAccounts.find(
    (row) => row.code === input.creditCode && row.currency === input.currency && row.is_active,
  );
  if (!debit || !credit) throw new ApiError(`Conta financeira inexistente para ${input.currency}.`, 'not_found');
  const createdAt = new Date().toISOString();
  const transaction: DemoFinancialTransaction = {
    id: uid(),
    kind: input.kind,
    reference_type: input.referenceType,
    reference_id: input.referenceId,
    description: input.description,
    currency: input.currency,
    created_by: input.actorId,
    created_at: createdAt,
    idempotency_key: input.idempotencyKey,
  };
  db.financialTransactions.unshift(transaction);
  db.financialEntries.push(
    {
      id: uid(),
      transaction_id: transaction.id,
      account_id: debit.id,
      direction: 'debit',
      amount: input.amount,
      currency: input.currency,
      created_at: createdAt,
    },
    {
      id: uid(),
      transaction_id: transaction.id,
      account_id: credit.id,
      direction: 'credit',
      amount: input.amount,
      currency: input.currency,
      created_at: createdAt,
    },
  );
  return transaction;
}

function postCompanySplit(
  db: DemoDb,
  input: {
    amount: number;
    currency: string;
    referenceType: string;
    referenceId: string;
    description: string;
    idempotencyKey: string;
    actorId: string | null;
  },
) {
  const amount = Math.round(input.amount * 100) / 100;
  if (amount <= 0) return;
  const settings = db.financeSettings;
  if (!(settings.company_model_enabled ?? true)) {
    postFinancialTransaction(db, {
      kind: 'company_revenue',
      referenceType: input.referenceType,
      referenceId: input.referenceId,
      description: input.description,
      currency: input.currency,
      idempotencyKey: `${input.idempotencyKey}:profit`,
      debitCode: 'platform_profit',
      creditCode: 'platform_revenue',
      amount,
      actorId: input.actorId,
    });
    return;
  }
  const tax = Math.round(amount * (settings.company_vault_tax_pct ?? 20)) / 100;
  const participants = Math.round(amount * (settings.company_vault_participants_pct ?? 60)) / 100;
  const profit = Math.round((amount - tax - participants) * 100) / 100;
  const parts: { code: string; label: string; value: number }[] = [
    { code: 'company_tax', label: 'imposto', value: tax },
    { code: 'company_participants', label: 'participantes', value: participants },
    { code: 'company_profit', label: 'lucro', value: profit },
  ];
  for (const part of parts) {
    if (part.value <= 0) continue;
    postFinancialTransaction(db, {
      kind: 'company_revenue',
      referenceType: input.referenceType,
      referenceId: input.referenceId,
      description: `${input.description} · ${part.label}`,
      currency: input.currency,
      idempotencyKey: `${input.idempotencyKey}:${part.code}`,
      debitCode: part.code,
      creditCode: 'company_clearing',
      amount: part.value,
      actorId: input.actorId,
    });
  }
}

function salesTotals(db: DemoDb, storeId: string): FinanceSalesTotal[] {
  const grouped = new Map<string, FinanceSalesTotal>();
  for (const sale of db.sales.filter((row) => row.store_id === storeId && row.status === 'confirmed')) {
    const row = grouped.get(sale.currency) ?? {
      currency: sale.currency,
      confirmed_total: 0,
      confirmed_count: 0,
    };
    row.confirmed_total += sale.amount;
    row.confirmed_count += 1;
    grouped.set(sale.currency, row);
  }
  return [...grouped.values()].sort((a, b) => a.currency.localeCompare(b.currency));
}

function obligationTotals(db: DemoDb, storeId: string): FinanceObligationTotal[] {
  const grouped = new Map<string, FinanceObligationTotal>();
  for (const obligation of db.obligations.filter((row) => row.store_id === storeId)) {
    const row = grouped.get(obligation.currency) ?? {
      currency: obligation.currency,
      pending_total: 0,
      paid_total: 0,
      pending_count: 0,
      paid_count: 0,
    };
    if (obligation.status === 'pending' || obligation.status === 'approved') {
      row.pending_total += obligation.amount;
      row.pending_count += 1;
    } else if (obligation.status === 'paid') {
      row.paid_total += obligation.amount;
      row.paid_count += 1;
    }
    grouped.set(obligation.currency, row);
  }
  return [...grouped.values()].sort((a, b) => a.currency.localeCompare(b.currency));
}

function storeSummary(db: DemoDb, store: Store): FinanceStoreSummary {
  return {
    store_id: store.id,
    store_name: store.name,
    status: store.status,
    sales: salesTotals(db, store.id),
    obligations: obligationTotals(db, store.id),
    subscription_confirmed_usd: db.joinPayments
      .filter((row) => row.store_id === store.id && row.status === 'confirmed')
      .reduce((sum, row) => sum + row.amount_usd, 0),
  };
}

function financeVaults(db: DemoDb): FinanceVault[] {
  return db.financialAccounts
    .filter((account) => account.kind === 'vault' && account.is_active)
    .map((account) => ({
      code: account.code,
      name: account.name,
      currency: account.currency,
      balance: accountBalance(db, account.id),
    }))
    .sort((a, b) => a.code.localeCompare(b.code));
}

function ensureSubscriptionRevenue(db: DemoDb) {
  for (const payment of db.joinPayments.filter((row) => row.status === 'confirmed' && row.amount_usd > 0)) {
    postFinancialTransaction(db, {
      kind: 'subscription_confirmed',
      referenceType: 'store_join_payments',
      referenceId: payment.id,
      description: 'Assinatura semestral confirmada',
      currency: 'USD',
      idempotencyKey: `join_payment:${payment.id}:revenue`,
      debitCode: 'platform_profit',
      creditCode: 'platform_revenue',
      amount: payment.amount_usd,
      actorId: null,
    });
  }
}

function financeMovements(db: DemoDb): FinanceMovement[] {
  return db.financialTransactions.slice(0, 50).map((transaction) => {
    const entries = db.financialEntries.filter((entry) => entry.transaction_id === transaction.id);
    const debit = entries.find((entry) => entry.direction === 'debit');
    const credit = entries.find((entry) => entry.direction === 'credit');
    return {
      id: transaction.id,
      kind: transaction.kind,
      description: transaction.description,
      reference_type: transaction.reference_type,
      reference_id: transaction.reference_id,
      currency: transaction.currency,
      amount: debit?.amount ?? 0,
      debit_account: db.financialAccounts.find((account) => account.id === debit?.account_id)?.name ?? null,
      credit_account: db.financialAccounts.find((account) => account.id === credit?.account_id)?.name ?? null,
      created_at: transaction.created_at,
      created_by_name: db.profiles.find((profile) => profile.id === transaction.created_by)?.full_name ?? null,
    };
  });
}

function unitsPerUsd(db: DemoDb, currency: string) {
  const rate = db.currencyRates.find((row) => row.currency === currency);
  if (!rate || rate.units_per_usd <= 0) throw new ApiError(`Câmbio não configurado para ${currency}.`, 'not_found');
  return rate.units_per_usd;
}

function amountToUsd(db: DemoDb, amount: number, currency: string) {
  return Math.round((amount / unitsPerUsd(db, currency)) * 100) / 100;
}

function settleCompletedDistribution(db: DemoDb, distribution: DistributionEventRow) {
  const settings = db.financeSettings;
  if (!settings.auto_reward_enabled) return;

  const profileId = Object.entries(readViewerLinks()).find(([, ref]) => ref === distribution.viewer_ref)?.[0];
  const profile = profileId ? db.profiles.find((row) => row.id === profileId) : null;
  if (!profile) return;

  if (db.earnings.some((row) => row.source_type === 'distribution' && row.source_id === distribution.id)) return;

  const reward = Math.round(settings.reward_per_complete_usd * unitsPerUsd(db, profile.currency) * 100) / 100;
  if (reward <= 0) return;

  const earning: DemoEarning = {
    id: uid(),
    user_id: profile.id,
    amount: reward,
    currency: profile.currency,
    status: 'approved',
    source_type: 'distribution',
    source_id: distribution.id,
    description: `Visualização concluída: ${distribution.ad_title}`,
    created_at: new Date().toISOString(),
  };
  db.earnings.unshift(earning);
  postFinancialTransaction(db, {
    kind: 'user_earning',
    referenceType: 'user_earnings',
    referenceId: earning.id,
    description: earning.description,
    currency: earning.currency,
    idempotencyKey: `distribution:${distribution.id}:earning`,
    debitCode: 'platform_expense',
    creditCode: 'user_wallet_liability',
    amount: reward,
    actorId: null,
  });

  const ad = db.ads.find((row) => row.id === distribution.ad_id);
  const store = ad ? db.stores.find((row) => row.id === ad.store_id) : null;
  if (store && !store.is_house && settings.store_charge_per_complete_usd > 0) {
    const alreadyCharged = db.obligations.some(
      (row) => row.source_type === 'ad_distribution' && row.source_id === distribution.id,
    );
    if (!alreadyCharged) {
      const payout = db.payoutAccounts.find((row) => row.store_id === store.id);
      const currency = payout?.currency || ad?.currency || DEFAULT_CURRENCY;
      const amount =
        Math.round(settings.store_charge_per_complete_usd * unitsPerUsd(db, currency) * 100) / 100;
      if (amount > 0) {
        db.obligations.unshift({
          id: uid(),
          store_id: store.id,
          store_name: store.name,
          kind: 'user_payout',
          amount,
          currency,
          status: 'pending',
          due_date: new Date(Date.now() + settings.store_obligation_due_days * 86_400_000)
            .toISOString()
            .slice(0, 10),
          description: `Visualização remunerada: ${distribution.ad_title}`,
          payment_reference: null,
          source_type: 'ad_distribution',
          source_id: distribution.id,
          created_at: new Date().toISOString(),
          paid_at: null,
        });
        audit(db, 'sistema', 'finance.obligation_auto_created', 'store_financial_obligations', store.id, 'Visualização remunerada', null, {
          store_id: store.id,
          distribution_id: distribution.id,
          amount,
          currency,
        });
      }
    }
  }

  audit(db, 'sistema', 'wallet.earning_auto_created', 'user_earnings', earning.id, 'Visualização concluída', null, {
    user_id: profile.id,
    distribution_id: distribution.id,
    amount: reward,
    currency: profile.currency,
  });
}

function walletBalance(db: DemoDb, profile: Profile): WalletBalance {
  const currency = profile.currency;
  const pending = db.earnings
    .filter((row) => row.user_id === profile.id && row.currency === currency && row.status === 'pending')
    .reduce((sum, row) => sum + row.amount, 0);
  const approved = db.earnings
    .filter((row) => row.user_id === profile.id && row.currency === currency && row.status === 'approved')
    .reduce((sum, row) => sum + row.amount, 0);
  const reserved = db.withdrawals
    .filter((row) => row.user_id === profile.id && row.currency === currency && ['requested', 'under_review', 'approved'].includes(row.status))
    .reduce((sum, row) => sum + row.amount, 0);
  const paid = db.withdrawals
    .filter((row) => row.user_id === profile.id && row.currency === currency && row.status === 'paid')
    .reduce((sum, row) => sum + row.amount, 0);
  return { currency, pending, approved, reserved, paid, available: Math.max(0, approved - reserved - paid) };
}

function paymentReportItem(db: DemoDb, row: StoreFinancialObligation): StorePaymentReportItem {
  const distribution = row.source_type === 'ad_distribution'
    ? db.distributions.find((item) => item.id === row.source_id)
    : undefined;
  const profile = distribution
    ? db.profiles.find((item) => item.viewer_ref === distribution.viewer_ref)
    : undefined;
  return {
    obligation_id: row.id,
    user_id: profile?.id ?? null,
    user_name: profile?.full_name ?? null,
    user_phone: profile?.phone ?? null,
    amount_due: row.amount,
    amount_paid: row.status === 'paid' ? row.amount : 0,
    currency: row.currency,
    obligation_status: row.status,
    paid_at: row.paid_at,
    payment_reference: row.payment_reference,
    payment_proof_path: row.payment_proof_path ?? null,
    due_date: row.due_date,
    description: row.description,
  };
}

function paymentReportPreview(db: DemoDb, store: Store, periodStart: string, periodEnd: string): StorePaymentReportPreview {
  const start = Date.parse(`${periodStart}T00:00:00Z`);
  const end = Date.parse(`${periodEnd}T00:00:00Z`);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start || (end - start) / 86400000 > 4) {
    throw new ApiError('O relatório deve cobrir no máximo 5 dias.', 'invalid_input');
  }
  const payout = db.payoutAccounts.find((row) => row.store_id === store.id);
  const currency = payout?.currency
    ?? db.obligations.find((row) => row.store_id === store.id && row.kind === 'user_payout')?.currency
    ?? null;
  const existing = db.paymentReports.find(
    (row) => row.store_id === store.id
      && row.period_start === periodStart
      && row.period_end === periodEnd
      && row.currency === currency
      && row.status !== 'rejected',
  );
  if (existing) {
    return {
      store_id: store.id,
      period_start: periodStart,
      period_end: periodEnd,
      currency,
      total_due: existing.total_due,
      total_paid: existing.total_paid,
      shortfall: existing.shortfall,
      items_count: existing.items_count,
      can_submit: false,
      existing_report: existing,
      items: [],
    };
  }
  const reported = new Set(db.paymentReports
    .filter((report) => report.status !== 'rejected')
    .flatMap((report) => (report.items ?? []).map((item) => item.obligation_id)));
  const items = currency
    ? db.obligations
      .filter((row) => row.store_id === store.id
        && row.kind === 'user_payout'
        && row.currency === currency
        && ['pending', 'approved', 'paid'].includes(row.status)
        && row.created_at.slice(0, 10) >= periodStart
        && row.created_at.slice(0, 10) <= periodEnd
        && !reported.has(row.id))
      .sort((a, b) => (a.due_date ?? '').localeCompare(b.due_date ?? ''))
      .map((row) => paymentReportItem(db, row))
    : [];
  const totalDue = items.reduce((sum, row) => sum + row.amount_due, 0);
  const totalPaid = items.reduce((sum, row) => sum + row.amount_paid, 0);
  return {
    store_id: store.id,
    period_start: periodStart,
    period_end: periodEnd,
    currency,
    total_due: totalDue,
    total_paid: totalPaid,
    shortfall: Math.max(0, totalDue - totalPaid),
    items_count: items.length,
    can_submit: items.length > 0,
    existing_report: null,
    items,
  };
}

function storeComplianceFor(db: DemoDb, storeId: string): StoreCompliance {
  return db.compliance.find((row) => row.store_id === storeId) ?? {
    store_id: storeId,
    status: 'compliant',
    reason: '',
    source_report_id: null,
    updated_at: null,
  };
}

function assertStoreCompliant(db: DemoDb, storeId: string) {
  if (storeComplianceFor(db, storeId).status === 'suspended') {
    throw new ApiError('A loja está suspensa por incumprimento. Regularize antes de continuar.', 'invalid_state');
  }
}

function setStoreCompliance(
  db: DemoDb,
  storeId: string,
  status: StoreComplianceStatus,
  reason: string,
  sourceReportId: string | null,
  actorName: string,
) {
  const before = storeComplianceFor(db, storeId);
  const next: StoreCompliance = {
    store_id: storeId,
    status,
    reason,
    source_report_id: sourceReportId,
    updated_at: new Date().toISOString(),
  };
  const index = db.compliance.findIndex((row) => row.store_id === storeId);
  if (index >= 0) db.compliance[index] = next;
  else db.compliance.push(next);
  audit(db, actorName, `store.compliance_${status}`, 'store_compliance', storeId, reason, { ...before }, { ...next });
}

function activityCounts(db: DemoDb, profile: Profile) {
  const ref = readViewerLinks()[profile.id];
  if (!ref) return { starts: 0, completes: 0 };
  return {
    starts: db.distributions.filter((row) => row.viewer_ref === ref && row.event === 'start').length,
    completes: db.distributions.filter((row) => row.viewer_ref === ref && row.event === 'complete').length,
  };
}

function suspicionFlags(db: DemoDb, profile: Profile) {
  const flags: string[] = [];
  const counts = activityCounts(db, profile);
  const distributionEarnings = db.earnings.filter(
    (row) => row.user_id === profile.id && row.status === 'approved' && row.source_type === 'distribution',
  );
  const approvedTotal = db.earnings
    .filter((row) => row.user_id === profile.id && row.status === 'approved')
    .reduce((sum, row) => sum + row.amount, 0);
  const withdrawalsTotal = db.withdrawals
    .filter((row) => row.user_id === profile.id && ['requested', 'under_review', 'approved', 'paid'].includes(row.status))
    .reduce((sum, row) => sum + row.amount, 0);

  if (counts.completes === 0 && (distributionEarnings.length > 0 || withdrawalsTotal > 0)) {
    flags.push('sem_visualizacoes_concluidas');
  }
  if (distributionEarnings.length > counts.completes) flags.push('ganhos_sem_conclusao');
  if (withdrawalsTotal > approvedTotal + 0.01) flags.push('levantamento_acima_dos_ganhos');
  if (counts.completes > counts.starts) flags.push('conclusoes_sem_inicio');

  const stores = db.stores.filter((store) => store.owner_id === profile.id);
  if (
    stores.some((store) => db.obligations.some((row) => row.store_id === store.id && ['pending', 'approved'].includes(row.status))) &&
    !stores.some((store) => db.sales.some((row) => row.store_id === store.id && row.status === 'confirmed'))
  ) {
    flags.push('loja_com_obrigacoes_sem_vendas');
  }
  return flags;
}

function walletUser(db: DemoDb, profile: Profile): WalletUser {
  const counts = activityCounts(db, profile);
  return {
    user_id: profile.id,
    full_name: profile.full_name,
    email: profile.email,
    country: profile.country,
    currency: profile.currency,
    is_store: db.stores.some((store) => store.owner_id === profile.id),
    balance: walletBalance(db, profile),
    starts: counts.starts,
    completes: counts.completes,
  };
}

function adminWithdrawal(db: DemoDb, withdrawal: DemoWithdrawal): AdminWithdrawal {
  const profile = db.profiles.find((row) => row.id === withdrawal.user_id);
  const counts = profile ? activityCounts(db, profile) : { starts: 0, completes: 0 };
  return {
    ...withdrawal,
    user_name: profile?.full_name ?? '',
    user_email: profile?.email ?? '',
    overdue: ['requested', 'under_review', 'approved'].includes(withdrawal.status) && new Date(withdrawal.due_at).getTime() < Date.now(),
    suspicion: withdrawal.suspicion,
    suspicion_notes: withdrawal.suspicion_notes,
    starts: counts.starts,
    completes: counts.completes,
  };
}

function hydrateAd(db: DemoDb, ad: Ad): Ad {
  const store = db.stores.find((s) => s.id === ad.store_id);
  return { ...ad, store_name: store?.name ?? ad.store_name, store_slug: store?.slug ?? ad.store_slug };
}

function hydratePayment(db: DemoDb, payment: JoinPayment): JoinPayment {
  const store = db.stores.find((s) => s.id === payment.store_id);
  const bank = db.bankAccounts.find((b) => b.id === payment.bank_account_id);
  const community = db.storeCommunities.find((row) => row.store_id === payment.store_id);
  return {
    ...payment,
    store_name: store?.name ?? payment.store_name,
    bank_name: bank?.bank_name ?? null,
    bank_account_number: bank?.account_number ?? null,
    bank_holder: bank?.account_holder ?? null,
    bank_currency: bank?.currency ?? null,
    community_status: community?.status ?? payment.community_status ?? null,
    community_url: community?.community_url ?? payment.community_url ?? null,
    members_declared: community?.members_declared ?? payment.members_declared ?? null,
    members_confirmed: community?.members_confirmed ?? payment.members_confirmed ?? null,
  };
}

export function resetDemoData(): void {
  window.localStorage.removeItem(STORAGE_KEY);
  window.localStorage.removeItem(SESSION_KEY);
}

export class LocalBackend implements TikTokCashPayApi {
  readonly mode = 'demo' as const;

  async signInWithFacebook(): Promise<void> {
    throw new ApiError('O acesso com Facebook só está disponível com o Supabase configurado.', 'unsupported');
  }

  async signIn(email: string, password: string): Promise<SessionUser> {
    const db = readDb();
    const profile = db.profiles.find((p) => p.email.toLowerCase() === email.trim().toLowerCase());
    if (!profile || db.passwords[profile.id] !== password) {
      throw new ApiError('Email ou palavra-passe incorretos.', 'invalid_credentials');
    }
    writeSessionId(profile.id);
    return toSession(db, profile);
  }

  async signUp(
    fullName: string,
    email: string,
    password: string,
    country: string,
    details?: SignUpProfile,
  ): Promise<SessionUser> {
    const db = readDb();
    const normalized = email.trim().toLowerCase();
    if (db.profiles.some((p) => p.email.toLowerCase() === normalized)) {
      throw new ApiError('Já existe uma conta com este email.', 'email_taken');
    }
    if (password.length < 10) throw new ApiError('A palavra-passe deve ter pelo menos 10 caracteres.', 'weak_password');
    const id = uid();
    const referralCode = details?.referral_code?.trim().toUpperCase();
    const affiliate = referralCode
      ? db.profiles.find((row) => affiliateCodeFor(row.id) === referralCode)
      : undefined;
    const referredBy = affiliate
      && db.profiles.filter((row) => row.referred_by === affiliate.id).length < 30
      ? affiliate.id
      : null;
    const profile: Profile = {
      id,
      full_name: fullName.trim(),
      email: normalized,
      country,
      currency: details?.currency?.trim().toUpperCase() || currencyForCountry(country),
      phone: null,
      iban: details?.iban?.trim() || null,
      bank_name: details?.bank_name?.trim() || null,
      iban_holder: details?.iban_holder?.trim() || null,
      referral_code: affiliateCodeFor(id),
      referred_by: referredBy,
      terms_accepted_at: details?.terms_accepted ? new Date().toISOString() : null,
      terms_version: details?.terms_accepted ? details.terms_version : null,
      age_confirmed_at: details?.age_confirmed ? new Date().toISOString() : null,
      created_at: new Date().toISOString(),
    };
    db.profiles.push(profile);
    db.passwords[profile.id] = password;
    db.roles[profile.id] = [];
    writeDb(db);
    writeSessionId(profile.id);
    return toSession(db, profile);
  }

  async signOut(): Promise<void> {
    writeSessionId(null);
  }

  async getSession(): Promise<SessionUser | null> {
    const db = readDb();
    const id = readSessionId();
    const profile = db.profiles.find((p) => p.id === id);
    return profile ? toSession(db, profile) : null;
  }

  onAuthStateChange(_callback: (user: SessionUser | null) => void): () => void {
    return () => undefined;
  }

  async updateProfile(patch: {
    full_name: string;
    country: string;
    phone: string | null;
    iban?: string | null;
    bank_name?: string | null;
    iban_holder?: string | null;
  }): Promise<SessionUser> {
    const db = readDb();
    const user = requireUser(db);
    const profile = db.profiles.find((p) => p.id === user.id)!;
    profile.full_name = patch.full_name.trim();
    profile.country = patch.country;
    profile.phone = patch.phone?.trim() || null;
    if (patch.iban !== undefined) profile.iban = patch.iban?.trim() || null;
    if (patch.bank_name !== undefined) profile.bank_name = patch.bank_name?.trim() || null;
    if (patch.iban_holder !== undefined) profile.iban_holder = patch.iban_holder?.trim() || null;
    writeDb(db);
    return toSession(db, profile);
  }

  async resetPassword(_email: string): Promise<void> {
    return;
  }

  async updatePassword(_password: string): Promise<void> {
    return;
  }

  async changePassword(currentPassword: string, newPassword: string): Promise<void> {
    const db = readDb();
    const user = requireUser(db);
    if (db.passwords[user.id] !== currentPassword) {
      throw new ApiError('A palavra-passe atual está incorreta.', 'invalid_credentials');
    }
    if (newPassword.length < 10) {
      throw new ApiError('A palavra-passe deve ter pelo menos 10 caracteres.', 'weak_password');
    }
    db.passwords[user.id] = newPassword;
    writeDb(db);
  }

  async resendConfirmation(_email: string): Promise<void> {
    return;
  }

  async mfaStatus(): Promise<MfaStatus> {
    return { currentLevel: 'aal2', nextLevel: 'aal2', factors: [] };
  }

  async enrollMfa(): Promise<MfaEnrollment> {
    throw new ApiError('MFA não está disponível no modo local.', 'not_supported');
  }

  async verifyMfa(_factorId: string, _code: string): Promise<void> {
    throw new ApiError('MFA não está disponível no modo local.', 'not_supported');
  }

  async unenrollMfa(_factorId: string): Promise<void> {
    return;
  }

  async myKycStatus(): Promise<KycStatus> {
    const db = readDb();
    const user = requireUser(db);
    const profile = db.profiles.find((row) => row.id === user.id)!;
    return {
      status: 'verified',
      submitted_at: null,
      reviewed_at: null,
      review_reason: null,
      document_type: null,
      document_path: null,
      tiktok_url: null,
      profile_photo_path: null,
      terms_accepted_at: profile.terms_accepted_at ?? null,
      age_confirmed_at: profile.age_confirmed_at ?? null,
      can_submit: false,
    };
  }

  async submitKyc(_payload: KycSubmission): Promise<void> {
    return;
  }

  async uploadKycDocument(file: File): Promise<string> {
    const db = readDb();
    const user = requireUser(db);
    return `${user.id}/${Date.now()}-${file.name}`;
  }

  async uploadKycProfilePhoto(file: File): Promise<string> {
    const db = readDb();
    const user = requireUser(db);
    return `${user.id}/profile-${Date.now()}-${file.name}`;
  }

  async kycDocumentUrl(_path: string): Promise<string> {
    return '';
  }

  async kycProfilePhotoUrl(_path: string): Promise<string> {
    return '';
  }

  async deleteAccount(): Promise<void> {
    const db = readDb();
    const user = requireUser(db);
    if (db.stores.some((row) => row.owner_id === user.id)) {
      throw new ApiError('Feche ou transfira a loja antes de eliminar a conta.', 'invalid_input');
    }
    db.profiles = db.profiles.filter((row) => row.id !== user.id);
    delete db.roles[user.id];
    writeDb(db);
    writeSessionId(null);
  }

  async acceptLegalTerms(version: string, ageConfirmed: boolean): Promise<void> {
    if (!ageConfirmed) throw new ApiError('Confirme que tem 18 anos ou mais.', 'invalid_input');
    const db = readDb();
    const user = requireUser(db);
    const profile = db.profiles.find((row) => row.id === user.id)!;
    profile.terms_accepted_at = profile.terms_accepted_at ?? new Date().toISOString();
    profile.terms_version = profile.terms_version ?? version;
    profile.age_confirmed_at = profile.age_confirmed_at ?? new Date().toISOString();
    writeDb(db);
  }

  async repairViewerRef(ref: string): Promise<{ viewer_ref: string; changed: boolean }> {
    const db = readDb();
    const user = requireUser(db);
    const profile = db.profiles.find((row) => row.id === user.id)!;
    const changed = profile.viewer_ref !== ref;
    profile.viewer_ref = ref;
    profile.viewer_ref_rebound_at = new Date().toISOString();
    writeDb(db);
    return { viewer_ref: ref, changed };
  }

  async adminKycQueue(): Promise<AdminKycRequest[]> {
    return [];
  }

  async adminReviewKyc(_userId: string, _status: 'verified' | 'rejected', _reason: string): Promise<void> {
    return;
  }

  async adminReserveOverview(): Promise<ReserveOverviewRow[]> {
    return [];
  }

  async adminSecuritySettings(): Promise<SecuritySettings> {
    return {
      email_confirmation_required: false,
      terms_version: '2026-12-15',
      privacy_version: '2026-12-15',
      min_watch_seconds: 5,
      max_completes_per_user_hour: 10,
      max_completes_per_user_day: 30,
      auto_reward_enabled: true,
      mfa_factors: 1,
      aal: 'aal2',
    };
  }

  async adminUpdateSecuritySettings(_minWatchSeconds: number, _maxHour: number, _maxDay: number): Promise<void> {
    return;
  }

  async adminRiskOverview(days = 30): Promise<AdminRiskOverview> {
    const db = readDb();
    requireFinance(db);
    const totalDays = Math.max(1, Math.min(days, 90));
    const rate = (currency: string) => db.currencyRates.find((row) => row.currency === currency)?.units_per_usd ?? 1;
    const dayKey = (value: string | null | undefined) => (value ? value.slice(0, 10) : '');
    const today = new Date();
    const series = Array.from({ length: totalDays }, (_, index) => {
      const date = new Date(today);
      date.setUTCDate(date.getUTCDate() - (totalDays - 1 - index));
      const day = date.toISOString().slice(0, 10);
      const entries =
        db.joinPayments
          .filter((row) => row.status === 'confirmed' && dayKey(row.created_at) === day)
          .reduce((sum, row) => sum + row.amount_usd, 0) +
        db.participationPayments
          .filter((row) => row.status === 'confirmed' && dayKey(row.reviewed_at ?? row.created_at) === day)
          .reduce((sum, row) => {
            const purchase = db.participationPurchases.find((item) => item.id === row.purchase_id);
            return sum + (purchase?.amount_usd ?? 0);
          }, 0) +
        db.purchases
          .filter((row) => row.status === 'confirmed' && dayKey(row.created_at) === day)
          .reduce((sum, row) => sum + row.amount_usd, 0) +
        db.companyRevenues
          .filter((row) => row.received_on === day)
          .reduce((sum, row) => sum + row.amount_usd, 0);
      const exits =
        db.withdrawals
          .filter((row) => row.status === 'paid' && dayKey(row.paid_at ?? row.requested_at) === day)
          .reduce((sum, row) => sum + row.amount_usd, 0) +
        db.obligations
          .filter((row) => row.status === 'paid' && dayKey(row.paid_at ?? row.created_at) === day)
          .reduce((sum, row) => sum + row.amount / rate(row.currency), 0) +
        db.participationReturns
          .filter((row) => dayKey(row.created_at) === day)
          .reduce((sum, row) => sum + row.amount / rate(row.currency), 0);
      return {
        day,
        entries_usd: Math.round(entries * 100) / 100,
        exits_usd: Math.round(exits * 100) / 100,
        new_users: db.profiles.filter((row) => dayKey(row.created_at) === day).length,
        unique_recipients: new Set(
          db.withdrawals
            .filter((row) => dayKey(row.requested_at) === day && row.payout_details)
            .map((row) => row.payout_details),
        ).size,
      };
    });
    const last24h = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const entries24h = db.joinPayments
      .filter((row) => row.status === 'confirmed' && (row.created_at ?? '') >= last24h)
      .reduce((sum, row) => sum + row.amount_usd, 0);
    const exits24h = db.withdrawals
      .filter((row) => row.status === 'paid' && (row.paid_at ?? row.requested_at) >= last24h)
      .reduce((sum, row) => sum + row.amount_usd, 0);
    const pending = db.withdrawals
      .filter((row) => ['requested', 'under_review', 'approved'].includes(row.status))
      .reduce((sum, row) => sum + row.amount_usd, 0);
    const reserve = db.financialAccounts
      .filter((row) => row.code === 'payment_reserve' && row.is_active)
      .reduce((sum, row) => sum + accountBalance(db, row.id) / rate(row.currency), 0);
    return {
      days: series,
      entries_24h_usd: Math.round(entries24h * 100) / 100,
      exits_24h_usd: Math.round(exits24h * 100) / 100,
      pending_withdrawals_usd: Math.round(pending * 100) / 100,
      reserve_balance_usd: Math.round(reserve * 100) / 100,
      watchlist_hits: 0,
      suspicious_withdrawals: db.withdrawals.filter(
        (row) => row.suspicion && ['requested', 'under_review', 'approved'].includes(row.status),
      ).length,
      active_watch_accounts: db.fraudWatchAccounts.filter((row) => row.status === 'active').length,
      generated_at: new Date().toISOString(),
    };
  }

  async adminFraudWatchAccounts(): Promise<FraudWatchAccount[]> {
    const db = readDb();
    requireFinance(db);
    return [...db.fraudWatchAccounts].sort((a, b) => b.created_at.localeCompare(a.created_at));
  }

  async saveFraudWatchAccount(payload: FraudWatchAccountPayload): Promise<void> {
    const db = readDb();
    const admin = requireFinance(db);
    const hash = payload.account_hash.trim().toLowerCase();
    if (!payload.label.trim()) throw new ApiError('Indique um nome para a conta.', 'invalid_input');
    if (!/^[a-f0-9]{64}$/.test(hash)) throw new ApiError('O identificador tem de ser um hash SHA-256.', 'invalid_input');
    const existing = payload.id ? db.fraudWatchAccounts.find((row) => row.id === payload.id) : undefined;
    if (payload.id && !existing) throw new ApiError('Conta sob vigilância não encontrada.', 'not_found');
    if (db.fraudWatchAccounts.some((row) => row.account_hash === hash && row.id !== existing?.id)) {
      throw new ApiError('Esta conta já está sob vigilância.', 'duplicate');
    }
    if (existing) {
      Object.assign(existing, {
        ...payload,
        account_hash: hash,
        currency: payload.currency.toUpperCase(),
        updated_at: new Date().toISOString(),
      });
    } else {
      db.fraudWatchAccounts.unshift({
        ...payload,
        id: uid(),
        account_hash: hash,
        currency: payload.currency.toUpperCase(),
        status: 'active',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });
    }
    audit(
      db,
      admin.full_name,
      payload.id ? 'fraud_watch.updated' : 'fraud_watch.created',
      'fraud_watch_accounts',
      existing?.id ?? db.fraudWatchAccounts[0]?.id ?? null,
      'Conta sob vigilância',
      null,
      { label: payload.label, account_masked: payload.account_masked, risk_level: payload.risk_level },
    );
    writeDb(db);
  }

  async setFraudWatchAccountStatus(id: string, status: 'active' | 'inactive'): Promise<void> {
    const db = readDb();
    const admin = requireFinance(db);
    const account = db.fraudWatchAccounts.find((row) => row.id === id);
    if (!account) throw new ApiError('Conta sob vigilância não encontrada.', 'not_found');
    account.status = status;
    account.updated_at = new Date().toISOString();
    audit(db, admin.full_name, `fraud_watch.${status}`, 'fraud_watch_accounts', id, null, null, { status });
    writeDb(db);
  }

  async platformLaunchReadiness(): Promise<LaunchReadiness> {
    const db = readDb();
    const activeBanks = db.bankAccounts.filter((bank) => bank.status === 'active').length;
    const activeAdmins = Object.values(db.roles).filter((roles) => roles.includes('admin')).length;
    const company = db.companyProfile;
    const companyLegalComplete = Boolean(
      company.legal_name?.trim() && company.tax_id?.trim() && company.email?.trim() && company.phone?.trim() && company.address?.trim(),
    );
    return {
      active_bank_accounts: activeBanks,
      reserve_funded_currencies: 0,
      pending_kyc: 0,
      active_admins: activeAdmins,
      admins_without_mfa: 0,
      email_confirmation_required: false,
      company_legal_complete: companyLegalComplete,
      terms_version: '2026-12-15',
      ready_for_store_adhesion: activeBanks > 0,
      ready_for_withdrawals: false,
      ready_for_admin_operations: true,
    };
  }

  async listSiteMedia(): Promise<SiteMedia[]> {
    const db = readDb();
    return db.siteMedia
      .filter((row) => row.is_active)
      .sort((a, b) => a.sort_order - b.sort_order);
  }

  async adminSiteMedia(): Promise<SiteMedia[]> {
    const db = readDb();
    requireAdminRole(db);
    return [...db.siteMedia].sort((a, b) => a.sort_order - b.sort_order);
  }

  async uploadSiteImage(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new ApiError('Não foi possível ler a imagem.', 'upload_failed'));
      reader.readAsDataURL(file);
    });
  }

  async uploadSiteVideo(_file: File): Promise<string> {
    throw new ApiError('No modo local, indique um URL público para o vídeo. O upload requer o armazenamento Supabase.', 'invalid_file');
  }

  async saveSiteMedia(input: {
    id?: string;
    slot: SiteMediaSlot;
    title: string;
    subtitle: string;
    image_url: string;
    link_url: string | null;
    sort_order: number;
    is_active: boolean;
  }): Promise<SiteMedia> {
    const db = readDb();
    const admin = requireAdminRole(db);
    const now = new Date().toISOString();
    if (input.id) {
      const current = db.siteMedia.find((row) => row.id === input.id);
      if (!current) throw new ApiError('Conteúdo não encontrado.', 'not_found');
      Object.assign(current, input, { updated_at: now });
      audit(db, admin.full_name, 'site_media.updated', 'site_media', current.id, null, null, {
        slot: current.slot,
        title: current.title,
      });
      writeDb(db);
      return current;
    }
    const row: SiteMedia = {
      id: uid(),
      slot: input.slot,
      title: input.title,
      subtitle: input.subtitle,
      image_url: input.image_url,
      link_url: input.link_url,
      sort_order: input.sort_order,
      is_active: input.is_active,
      created_at: now,
      updated_at: now,
    };
    db.siteMedia.push(row);
    audit(db, admin.full_name, 'site_media.created', 'site_media', row.id, null, null, {
      slot: row.slot,
      title: row.title,
    });
    writeDb(db);
    return row;
  }

  async deleteSiteMedia(id: string): Promise<void> {
    const db = readDb();
    const admin = requireAdminRole(db);
    const before = db.siteMedia.find((row) => row.id === id);
    if (!before) return;
    db.siteMedia = db.siteMedia.filter((row) => row.id !== id);
    audit(db, admin.full_name, 'site_media.deleted', 'site_media', id, null, before as unknown as Record<string, unknown>, null);
    writeDb(db);
  }

  async listSiteStats(): Promise<SiteStat[]> {
    const db = readDb();
    return db.siteStats
      .filter((row) => row.is_active)
      .sort((a, b) => a.sort_order - b.sort_order);
  }

  async adminSiteStats(): Promise<SiteStat[]> {
    const db = readDb();
    requireAdminRole(db);
    return [...db.siteStats].sort((a, b) => a.sort_order - b.sort_order);
  }

  async saveSiteStat(input: {
    id?: string;
    label_pt: string;
    label_en: string;
    label_fr: string;
    value: string;
    suffix: string;
    sort_order: number;
    is_active: boolean;
  }): Promise<SiteStat> {
    const db = readDb();
    const admin = requireAdminRole(db);
    const now = new Date().toISOString();
    if (input.id) {
      const current = db.siteStats.find((row) => row.id === input.id);
      if (!current) throw new ApiError('Número não encontrado.', 'not_found');
      Object.assign(current, input, { updated_at: now });
      audit(db, admin.full_name, 'site_stats.updated', 'site_stats', current.id, null, null, {
        label: current.label_pt,
        value: current.value,
      });
      writeDb(db);
      return current;
    }
    const row: SiteStat = {
      id: uid(),
      label_pt: input.label_pt,
      label_en: input.label_en,
      label_fr: input.label_fr,
      value: input.value,
      suffix: input.suffix,
      sort_order: input.sort_order,
      is_active: input.is_active,
      created_at: now,
      updated_at: now,
    };
    db.siteStats.push(row);
    audit(db, admin.full_name, 'site_stats.created', 'site_stats', row.id, null, null, {
      label: row.label_pt,
      value: row.value,
    });
    writeDb(db);
    return row;
  }

  async deleteSiteStat(id: string): Promise<void> {
    const db = readDb();
    const admin = requireAdminRole(db);
    const before = db.siteStats.find((row) => row.id === id);
    if (!before) return;
    db.siteStats = db.siteStats.filter((row) => row.id !== id);
    audit(db, admin.full_name, 'site_stats.deleted', 'site_stats', id, null, before as unknown as Record<string, unknown>, null);
    writeDb(db);
  }

  async listSiteVideos(): Promise<SiteVideo[]> {
    const db = readDb();
    return db.siteVideos
      .filter((row) => row.is_active)
      .sort((a, b) => a.sort_order - b.sort_order);
  }

  async adminSiteVideos(): Promise<SiteVideo[]> {
    const db = readDb();
    requireAdminRole(db);
    return [...db.siteVideos].sort((a, b) => a.sort_order - b.sort_order);
  }

  async saveSiteVideo(input: {
    id?: string;
    youtube_url: string;
    title: string;
    subtitle: string;
    sort_order: number;
    is_active: boolean;
    autoplay: boolean;
  }): Promise<SiteVideo> {
    const videoUrl = normalizeVideoUrl(input.youtube_url);
    if (!videoUrl) {
      throw new ApiError('Link de vídeo inválido. Use YouTube, TikTok ou MP4/WebM/OGV.', 'invalid_video_url');
    }
    const db = readDb();
    const admin = requireAdminRole(db);
    const now = new Date().toISOString();
    if (input.id) {
      const current = db.siteVideos.find((row) => row.id === input.id);
      if (!current) throw new ApiError('Vídeo não encontrado.', 'not_found');
      Object.assign(current, input, { youtube_url: videoUrl, updated_at: now });
      audit(db, admin.full_name, 'site_videos.updated', 'site_videos', current.id, null, null, {
        youtube_url: current.youtube_url,
      });
      writeDb(db);
      return current;
    }
    const row: SiteVideo = {
      id: uid(),
      youtube_url: videoUrl,
      title: input.title,
      subtitle: input.subtitle,
      sort_order: input.sort_order,
      is_active: input.is_active,
      autoplay: input.autoplay,
      created_at: now,
      updated_at: now,
    };
    db.siteVideos.push(row);
    audit(db, admin.full_name, 'site_videos.created', 'site_videos', row.id, null, null, {
      youtube_url: row.youtube_url,
    });
    writeDb(db);
    return row;
  }

  async deleteSiteVideo(id: string): Promise<void> {
    const db = readDb();
    const admin = requireAdminRole(db);
    const before = db.siteVideos.find((row) => row.id === id);
    if (!before) return;
    db.siteVideos = db.siteVideos.filter((row) => row.id !== id);
    audit(db, admin.full_name, 'site_videos.deleted', 'site_videos', id, null, before as unknown as Record<string, unknown>, null);
    writeDb(db);
  }

  async adminVideoCatalog(): Promise<VideoCatalog> {
    const db = readDb();
    requireAdminRole(db);
    return {
      platform: [...db.siteVideos].sort((a, b) => a.sort_order - b.sort_order),
      store: db.ads
        .map((ad) => hydrateAd(db, ad))
        .sort((a, b) => b.created_at.localeCompare(a.created_at)),
    };
  }

  async listStores(filters: StoreFilters = {}): Promise<Store[]> {
    const db = readDb();
    const query = filters.query?.trim().toLowerCase() ?? '';
    return db.stores
      .filter((s) => s.status === 'active')
      .map((s) => withActiveAds(db, s))
      .filter((s) => {
        if (filters.country && s.country !== filters.country) return false;
        if (!query) return true;
        return s.name.toLowerCase().includes(query) || s.description.toLowerCase().includes(query);
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  async getStoreBySlug(slug: string): Promise<Store | null> {
    const db = readDb();
    const store = db.stores.find((s) => s.slug === slug);
    if (!store) return null;
    const session = readSessionId();
    const profile = db.profiles.find((p) => p.id === session);
    const isStaff = profile ? (db.roles[profile.id]?.length ?? 0) > 0 : false;
    if (store.status !== 'active' && store.owner_id !== session && !isStaff) return null;
    return withActiveAds(db, store);
  }

  async listAds(filters: AdFilters = {}): Promise<Ad[]> {
    const db = readDb();
    const query = filters.query?.trim().toLowerCase() ?? '';
    const activeStoreIds = new Set(db.stores.filter((s) => s.status === 'active').map((s) => s.id));
    return db.ads
      .filter((ad) => {
        if (filters.storeId && ad.store_id !== filters.storeId) return false;
        if (filters.onlyActive !== false && ad.status !== 'active') return false;
        if (!activeStoreIds.has(ad.store_id)) return false;
        if (filters.category && ad.category !== filters.category) return false;
        if (filters.country) {
          const store = db.stores.find((s) => s.id === ad.store_id);
          if (store?.country !== filters.country) return false;
        }
        if (filters.store && ad.store_slug !== filters.store) return false;
        if (!query) return true;
        return (
          ad.title.toLowerCase().includes(query) ||
          ad.description.toLowerCase().includes(query) ||
          ad.store_name.toLowerCase().includes(query)
        );
      })
      .map((ad) => hydrateAd(db, ad));
  }

  async getAd(id: string): Promise<Ad | null> {
    const db = readDb();
    const ad = db.ads.find((a) => a.id === id);
    if (!ad) return null;
    const store = db.stores.find((s) => s.id === ad.store_id);
    if (!store) return null;
    const session = readSessionId();
    const profile = db.profiles.find((p) => p.id === session);
    const isStaff = profile ? (db.roles[profile.id]?.length ?? 0) > 0 : false;
    const visible = ad.status === 'active' && store.status === 'active';
    if (!visible && store.owner_id !== session && !isStaff) return null;
    return hydrateAd(db, ad);
  }

  async myStores(): Promise<Store[]> {
    const db = readDb();
    const user = requireUser(db);
    return db.stores
      .filter((s) => s.owner_id === user.id)
      .map((s) => withActiveAds(db, s))
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  }

  async myJoinPayments(): Promise<JoinPayment[]> {
    const db = readDb();
    const user = requireUser(db);
    const storeIds = new Set(db.stores.filter((s) => s.owner_id === user.id).map((s) => s.id));
    return db.joinPayments
      .filter((p) => storeIds.has(p.store_id))
      .map((p) => hydratePayment(db, p))
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  }

  async proofUrl(_path: string): Promise<string | null> {
    return null;
  }

  async validateStoreCoupon(code: string): Promise<StoreCouponValidation> {
    const db = readDb();
    const user = requireUser(db);
    try {
      const coupon = resolveDemoCoupon(db, code, user.id);
      if (!coupon) return { valid: false, reason: 'Cupão inválido ou indisponível.' };
      return {
        valid: true,
        code: coupon.code,
        description: coupon.description,
        remaining: Math.max(0, coupon.max_uses - coupon.used_count),
      };
    } catch (err) {
      return { valid: false, reason: err instanceof Error ? err.message : 'Cupão inválido ou indisponível.' };
    }
  }

  async myStoreCommunity(storeId: string): Promise<StoreCommunity | null> {
    const db = readDb();
    const user = requireUser(db);
    const staff = (db.roles[user.id]?.length ?? 0) > 0;
    if (!staff && !isOwner(db, user, storeId)) {
      throw new ApiError('Sem permissão para esta loja.', 'forbidden');
    }
    return db.storeCommunities.find((row) => row.store_id === storeId) ?? null;
  }

  async adminStoreCommunities(): Promise<StoreCommunityAdminRow[]> {
    const db = readDb();
    requireStaff(db);
    return db.storeCommunities
      .map((community) => {
        const store = db.stores.find((row) => row.id === community.store_id);
        const owner = db.profiles.find((row) => row.id === store?.owner_id);
        return {
          store_id: community.store_id,
          store_name: store?.name ?? '',
          store_slug: store?.slug ?? '',
          store_status: (store?.status ?? 'draft') as StoreCommunityAdminRow['store_status'],
          owner_id: store?.owner_id ?? '',
          owner_name: owner?.full_name ?? '',
          owner_email: owner?.email ?? '',
          community_type: community.community_type,
          community_url: community.community_url,
          community_name: community.community_name,
          members_declared: community.members_declared,
          members_confirmed: community.members_confirmed,
          status: community.status,
          authorized: community.authorized,
          min_members_at_creation: community.min_members_at_creation,
          submitted_at: community.submitted_at,
          reviewed_at: community.reviewed_at,
          reviewed_by: community.reviewed_by,
          review_reason: community.review_reason,
        };
      })
      .sort((a, b) => b.submitted_at.localeCompare(a.submitted_at));
  }

  async reviewStoreCommunity(
    storeId: string,
    decision: 'approved' | 'rejected' | 'under_review',
    confirmedMembers: number | null,
    reason: string,
  ): Promise<void> {
    const db = readDb();
    const admin = requireStaff(db);
    if (decision !== 'approved' && reason.trim().length < 3) {
      throw new ApiError('Indique o motivo da decisão.', 'reason_required');
    }
    if (decision === 'approved' && confirmedMembers != null && confirmedMembers < db.communityMinMembers) {
      throw new ApiError(`O número confirmado de membros está abaixo do mínimo (${db.communityMinMembers}).`, 'invalid_input');
    }
    const community = db.storeCommunities.find((row) => row.store_id === storeId);
    if (!community) throw new ApiError('Comunidade não encontrada.', 'not_found');
    const before = { status: community.status, members_confirmed: community.members_confirmed };
    community.status = decision;
    community.members_confirmed = confirmedMembers ?? community.members_confirmed;
    community.reviewed_by = admin.id;
    community.reviewed_at = new Date().toISOString();
    community.review_reason = reason.trim() || null;
    const store = db.stores.find((row) => row.id === storeId);
    if (decision === 'approved') {
      maybeActivateStore(db, storeId);
    } else if (decision === 'under_review' && store && ['payment_pending', 'under_review'].includes(store.status)) {
      store.status = 'under_review';
    }
    audit(db, admin.full_name, `store.community_${decision}`, 'store_communities', storeId, reason.trim(), before, {
      status: decision,
      members_confirmed: confirmedMembers,
    });
    writeDb(db);
  }

  async adminStoreCoupons(): Promise<StoreCoupon[]> {
    const db = readDb();
    requireFinance(db);
    return [...db.storeCoupons].sort((a, b) => b.created_at.localeCompare(a.created_at));
  }

  async saveStoreCoupon(payload: StoreCouponPayload): Promise<StoreCoupon> {
    const db = readDb();
    const admin = requireFinance(db);
    const code = payload.code.trim().toUpperCase();
    if (!/^[A-Z0-9-]{4,32}$/.test(code)) {
      throw new ApiError('Código inválido. Use 4 a 32 letras, números ou hífen.', 'invalid_input');
    }
    if (!Number.isInteger(payload.max_uses) || payload.max_uses < 1) {
      throw new ApiError('Indique um número máximo de utilizações positivo.', 'invalid_input');
    }
    if (payload.starts_at && payload.ends_at && new Date(payload.ends_at) < new Date(payload.starts_at)) {
      throw new ApiError('A data final não pode ser anterior à inicial.', 'invalid_input');
    }
    const now = new Date().toISOString();
    if (!payload.id) {
      if (db.storeCoupons.some((row) => row.code === code)) {
        throw new ApiError('Já existe um cupão com este código.', 'duplicate');
      }
      const coupon: StoreCoupon = {
        id: uid(),
        code,
        description: payload.description.trim(),
        max_uses: payload.max_uses,
        used_count: 0,
        remaining: payload.max_uses,
        starts_at: payload.starts_at,
        ends_at: payload.ends_at,
        is_active: payload.is_active,
        applies_to: 'store_creation',
        created_at: now,
        updated_at: now,
      };
      db.storeCoupons.push(coupon);
      audit(db, admin.full_name, 'store_coupon.created', 'store_coupons', coupon.id, 'Cupão criado', null, { ...coupon });
      writeDb(db);
      return coupon;
    }
    const coupon = db.storeCoupons.find((row) => row.id === payload.id);
    if (!coupon) throw new ApiError('Cupão não encontrado.', 'not_found');
    if (
      coupon.used_count > 0 &&
      (coupon.code !== code ||
        coupon.max_uses !== payload.max_uses ||
        coupon.starts_at !== payload.starts_at ||
        coupon.ends_at !== payload.ends_at)
    ) {
      throw new ApiError('Este cupão já foi utilizado. Só pode alterar a descrição e o estado.', 'invalid_input');
    }
    if (db.storeCoupons.some((row) => row.id !== coupon.id && row.code === code)) {
      throw new ApiError('Já existe um cupão com este código.', 'duplicate');
    }
    const before = { ...coupon };
    coupon.code = code;
    coupon.description = payload.description.trim();
    coupon.max_uses = payload.max_uses;
    coupon.remaining = Math.max(0, payload.max_uses - coupon.used_count);
    coupon.starts_at = payload.starts_at;
    coupon.ends_at = payload.ends_at;
    coupon.is_active = payload.is_active;
    coupon.updated_at = now;
    audit(db, admin.full_name, 'store_coupon.updated', 'store_coupons', coupon.id, 'Cupão atualizado', before, { ...coupon });
    writeDb(db);
    return coupon;
  }

  async adminStoreCouponRedemptions(couponId: string): Promise<StoreCouponRedemption[]> {
    const db = readDb();
    requireFinance(db);
    return db.couponRedemptions
      .filter((row) => row.coupon_id === couponId)
      .map((row) => ({
        ...row,
        user_name: db.profiles.find((profile) => profile.id === row.user_id)?.full_name ?? row.user_name,
        user_email: db.profiles.find((profile) => profile.id === row.user_id)?.email ?? row.user_email,
        store_name: db.stores.find((store) => store.id === row.store_id)?.name ?? row.store_name,
        store_slug: db.stores.find((store) => store.id === row.store_id)?.slug ?? row.store_slug,
      }))
      .sort((a, b) => b.redeemed_at.localeCompare(a.redeemed_at));
  }

  async adminCommunitySettings(): Promise<CommunitySettings> {
    const db = readDb();
    requireFinance(db);
    return {
      community_required: db.communityRequired,
      community_min_members: db.communityMinMembers,
    };
  }

  async saveCommunitySettings(required: boolean, minMembers: number): Promise<CommunitySettings> {
    const db = readDb();
    const admin = requireFinance(db);
    if (!Number.isInteger(minMembers) || minMembers < 0 || minMembers > 1000000) {
      throw new ApiError('O mínimo de membros tem de estar entre 0 e 1 000 000.', 'invalid_input');
    }
    const before = { community_required: db.communityRequired, community_min_members: db.communityMinMembers };
    db.communityRequired = required;
    db.communityMinMembers = minMembers;
    audit(
      db,
      admin.full_name,
      'platform.community_settings',
      'platform_settings',
      null,
      'Configuração de comunidade atualizada',
      before,
      { community_required: required, community_min_members: minMembers },
    );
    writeDb(db);
    return { community_required: required, community_min_members: minMembers };
  }

  async publicParticipationPlans(): Promise<ParticipationPlan[]> {
    const db = readDb();
    return db.participationPlans
      .filter((row) => row.is_active)
      .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name));
  }

  async publicStoreParticipationOffers(_storeId?: string): Promise<ParticipationStoreOffer[]> {
    return [];
  }

  async myParticipationSummary(): Promise<ParticipationSummary> {
    const db = readDb();
    const user = requireUser(db);
    const settings = db.participationSettings;
    const now = new Date();
    const weekStart = new Date(now);
    weekStart.setHours(0, 0, 0, 0);
    weekStart.setDate(weekStart.getDate() - ((weekStart.getDay() + 6) % 7));
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekEnd.getDate() + 6);
    const start = weekStart.toISOString().slice(0, 10);
    const end = weekEnd.toISOString().slice(0, 10);
    const weeklyTotal = participationWeeklyTotal(db, user.id, user.currency, start, end);
    const purchases = db.participationPurchases
      .filter((row) => row.user_id === user.id)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((row) => {
        const latest = db.declarationRecords
          .filter((declaration) => declaration.purchase_id === row.id)
          .sort((a, b) => b.created_at.localeCompare(a.created_at))[0] ?? null;
        return {
          ...row,
          declaration_status: participationUiStatus(db, row),
          percent_achieved: participationPercent(row),
          remaining_to_threshold: Math.max(0, row.threshold_amount - row.return_accrued),
          latest_declaration: latest,
        };
      });
    return {
      currency: user.currency,
      participation_enabled: settings.participation_enabled,
      declaration_enabled: settings.declaration_enabled,
      settings: {
        threshold_pct: settings.declaration_threshold_pct,
        fee_pct: settings.declaration_fee_pct,
        bonus_pct: settings.declaration_bonus_pct,
        near_limit_pct: settings.declaration_near_limit_pct,
        period_days: settings.declaration_period_days,
      },
      week: { start, end },
      weekly_total: weeklyTotal,
      estimated_fee: Math.round(weeklyTotal * (settings.declaration_fee_pct / 100) * 100) / 100,
      purchases,
      declarations: db.declarationRecords
        .filter((row) => row.user_id === user.id)
        .sort((a, b) => b.created_at.localeCompare(a.created_at)),
      declaration_payments: db.declarationPayments
        .filter((row) => row.user_id === user.id)
        .sort((a, b) => b.created_at.localeCompare(a.created_at)),
      purchase_payments: db.participationPayments
        .filter((row) => row.user_id === user.id)
        .sort((a, b) => b.created_at.localeCompare(a.created_at)),
      seals: db.declarationSeals
        .filter((row) => row.user_id === user.id)
        .sort((a, b) => b.issued_at.localeCompare(a.issued_at)),
      benefits: db.declarationBenefits
        .filter((row) => row.user_id === user.id)
        .sort((a, b) => b.created_at.localeCompare(a.created_at)),
    };
  }

  async purchaseParticipationPlan(payload: ParticipationPurchasePayload): Promise<ParticipationPurchase> {
    const db = readDb();
    const user = requireUser(db);
    const settings = db.participationSettings;
    if (!settings.participation_enabled) {
      throw new ApiError('A participação está temporariamente desativada.', 'disabled');
    }
    const plan = db.participationPlans.find((row) => row.id === payload.plan_id && row.is_active);
    if (!plan) throw new ApiError('Plano de participação indisponível.', 'not_found');
    if (payload.reference.trim().length < 4) {
      throw new ApiError('Indique uma referência de pagamento válida.', 'invalid_input');
    }
    const rate = unitsPerUsd(db, user.currency);
    const amountLocal = Math.round(plan.price_usd * rate * 100) / 100;
    const now = new Date().toISOString();
    const purchase: ParticipationPurchase = {
      id: uid(),
      user_id: user.id,
      plan_id: plan.id,
      plan_code: plan.code,
      plan_name: plan.name,
      amount_usd: plan.price_usd,
      amount_local: amountLocal,
      local_currency: user.currency,
      exchange_rate: rate,
      status: 'pending_payment',
      return_accrued: 0,
      declaration_threshold_pct: plan.declaration_threshold_pct,
      declaration_fee_pct: plan.declaration_fee_pct,
      declaration_bonus_pct: plan.declaration_bonus_pct,
      declaration_near_limit_pct: settings.declaration_near_limit_pct,
      threshold_amount: Math.round(amountLocal * plan.declaration_threshold_pct) / 100,
      ad_limit: plan.ad_limit,
      daily_start_cap: plan.daily_start_cap,
      duration_days: plan.duration_days,
      terms_version: plan.terms_version,
      accepted_at: now,
      started_at: null,
      expires_at: null,
      created_at: now,
      updated_at: now,
      declaration_status: 'not_eligible',
      percent_achieved: 0,
      remaining_to_threshold: Math.round(amountLocal * plan.declaration_threshold_pct) / 100,
      latest_declaration: null,
    };
    const payment: ParticipationPayment = {
      id: uid(),
      purchase_id: purchase.id,
      user_id: user.id,
      amount: amountLocal,
      currency: user.currency,
      method: 'transfer',
      reference: payload.reference.trim(),
      paid_on: payload.paid_on,
      proof_path: `demo/participation/${payload.proof_name}`,
      status: 'submitted',
      review_reason: null,
      reviewed_by: null,
      reviewed_at: null,
      created_at: now,
      updated_at: now,
    };
    db.participationPurchases.unshift(purchase);
    db.participationPayments.unshift(payment);
    audit(db, user.full_name, 'participation.purchase_created', 'participation_purchases', purchase.id, 'Compra de participação submetida', null, {
      plan_code: plan.code,
      amount_local: amountLocal,
      currency: user.currency,
    });
    writeDb(db);
    return purchase;
  }

  async purchaseParticipationFromStore(_payload: StoreParticipationPurchasePayload): Promise<ParticipationPurchase> {
    throw new ApiError('As ofertas de participação das lojas exigem o backend Supabase.', 'not_supported');
  }

  async storeVaultSummary(storeId: string): Promise<StoreVaultSummary> {
    return { store_id: storeId, vaults: [] };
  }

  async storeParticipationOffers(_storeId: string): Promise<ParticipationStoreOffer[]> {
    return [];
  }

  async adminStoreVaultSettings(): Promise<StoreVaultSettings> {
    const db = readDb();
    requireFinance(db);
    return {
      declaration_pct: 15,
      clients_pct: 60,
      profit_pct: 25,
      return_multiplier: 2,
      free_ad_fee_usd: 0,
      updated_at: new Date().toISOString(),
    };
  }

  async updateStoreVaultSettings(settings: Omit<StoreVaultSettings, 'updated_at'>): Promise<StoreVaultSettings> {
    const db = readDb();
    requireFinance(db);
    if (settings.declaration_pct + settings.clients_pct + settings.profit_pct !== 100) {
      throw new ApiError('As três percentagens têm de somar 100.', 'invalid_input');
    }
    return { ...settings, updated_at: new Date().toISOString() };
  }

  async saveStoreParticipationOffer(_payload: StoreParticipationOfferPayload): Promise<ParticipationStoreOffer> {
    throw new ApiError('As ofertas de participação das lojas exigem o backend Supabase.', 'not_supported');
  }

  async storeSetTiktokChannel(storeId: string, url: string): Promise<Store> {
    const db = readDb();
    const user = requireUser(db);
    const store = db.stores.find((row) => row.id === storeId);
    if (!store) throw new ApiError('Loja não encontrada.', 'not_found');
    if (store.owner_id !== user.id) throw new ApiError('Sem permissão para esta loja.', 'forbidden');
    if (!/^https?:\/\/([a-z0-9-]+\.)*tiktok\.com\//i.test(url.trim())) {
      throw new ApiError('Indique um link válido do canal TikTok.', 'invalid_input');
    }
    store.tiktok_url = url.trim();
    writeDb(db);
    return store;
  }

  async submitParticipationDeclaration(payload: DeclarationPayload): Promise<DeclarationRecord> {
    const db = readDb();
    const user = requireUser(db);
    const settings = db.participationSettings;
    if (!settings.declaration_enabled) {
      throw new ApiError('A declaração está temporariamente desativada.', 'disabled');
    }
    const purchase = db.participationPurchases.find(
      (row) => row.id === payload.purchase_id && row.user_id === user.id,
    );
    if (!purchase) throw new ApiError('Participação não encontrada.', 'not_found');
    if (purchase.status !== 'active') {
      throw new ApiError('A participação não está ativa.', 'invalid_status');
    }
    if (participationUiStatus(db, purchase) !== 'required') {
      throw new ApiError('A declaração ainda não é obrigatória.', 'invalid_status');
    }
    if (
      db.declarationRecords.some(
        (row) =>
          row.purchase_id === purchase.id &&
          row.period_start === payload.period_start &&
          ['payment_pending', 'completed'].includes(row.status),
      )
    ) {
      throw new ApiError('Já existe uma declaração para este período.', 'duplicate');
    }
    if (!payload.period_start || !payload.period_end || payload.period_start > payload.period_end) {
      throw new ApiError('Indique um período de apuramento válido.', 'invalid_input');
    }
    const days = Math.round(
      (new Date(`${payload.period_end}T00:00:00`).getTime() -
        new Date(`${payload.period_start}T00:00:00`).getTime()) /
        86400000,
    );
    if (days !== settings.declaration_period_days - 1) {
      throw new ApiError(`O período deve ter exatamente ${settings.declaration_period_days} dias.`, 'invalid_input');
    }
    if (payload.reference.trim().length < 4) {
      throw new ApiError('Indique uma referência de pagamento válida.', 'invalid_input');
    }
    const total = participationWeeklyTotal(
      db,
      user.id,
      user.currency,
      payload.period_start,
      payload.period_end,
    );
    if (total <= 0) {
      throw new ApiError('Não há rendimentos aprovados neste período.', 'invalid_input');
    }
    const fee = Math.round(total * (purchase.declaration_fee_pct / 100) * 100) / 100;
    const now = new Date().toISOString();
    const declarationId = uid();
    const paymentId = uid();
    const revision =
      Math.max(
        0,
        ...db.declarationRecords
          .filter((row) => row.purchase_id === purchase.id && row.period_start === payload.period_start)
          .map((row) => row.revision),
      ) + 1;
    const declaration: DeclarationRecord = {
      id: declarationId,
      purchase_id: purchase.id,
      user_id: user.id,
      period_start: payload.period_start,
      period_end: payload.period_end,
      revision,
      transactions_total: total,
      fee_pct: purchase.declaration_fee_pct,
      fee_amount: fee,
      currency: user.currency,
      status: 'payment_pending',
      snapshot: {
        threshold_amount: purchase.threshold_amount,
        return_accrued: purchase.return_accrued,
        weekly_total: total,
      },
      payment_id: paymentId,
      seal_id: null,
      superseded_by: null,
      created_at: now,
      updated_at: now,
    };
    const payment: DeclarationPayment = {
      id: paymentId,
      declaration_id: declarationId,
      user_id: user.id,
      amount: fee,
      currency: user.currency,
      method: 'transfer',
      reference: payload.reference.trim(),
      paid_on: payload.paid_on,
      proof_path: `demo/declarations/${payload.proof_name}`,
      status: 'submitted',
      review_reason: null,
      reviewed_by: null,
      reviewed_at: null,
      created_at: now,
      updated_at: now,
    };
    db.declarationRecords.unshift(declaration);
    db.declarationPayments.unshift(payment);
    audit(db, user.full_name, 'declaration.submitted', 'declaration_records', declaration.id, 'Declaração submetida', null, {
      weekly_total: total,
      fee_amount: fee,
    });
    writeDb(db);
    return declaration;
  }

  async participationProofUrl(_path: string): Promise<string | null> {
    return null;
  }

  async declarationProofUrl(_path: string): Promise<string | null> {
    return null;
  }

  async adminDeclarationSettings(): Promise<DeclarationSettings> {
    const db = readDb();
    requireFinance(db);
    return { ...db.participationSettings };
  }

  async updateDeclarationSettings(settings: Omit<DeclarationSettings, 'updated_at'>): Promise<void> {
    const db = readDb();
    const admin = requireFinance(db);
    const next = { ...settings };
    if (next.declaration_threshold_pct < 100 || next.declaration_threshold_pct > 1000) {
      throw new ApiError('O limiar deve estar entre 100% e 1000%.', 'invalid_input');
    }
    if (next.declaration_fee_pct < 0 || next.declaration_fee_pct > 100) {
      throw new ApiError('A taxa deve estar entre 0% e 100%.', 'invalid_input');
    }
    if (next.declaration_bonus_pct < 0 || next.declaration_bonus_pct > 100) {
      throw new ApiError('O bónus deve estar entre 0% e 100%.', 'invalid_input');
    }
    if (next.declaration_near_limit_pct <= 0 || next.declaration_near_limit_pct >= 100) {
      throw new ApiError('O aviso deve estar entre 0% e 100%.', 'invalid_input');
    }
    if (!Number.isInteger(next.declaration_period_days) || next.declaration_period_days < 1 || next.declaration_period_days > 31) {
      throw new ApiError('O período deve estar entre 1 e 31 dias.', 'invalid_input');
    }
    const before = { ...db.participationSettings };
    db.participationSettings = { ...next };
    audit(db, admin.full_name, 'finance.declaration_settings', 'finance_settings', null, 'Configuração de declarações atualizada', before, next);
    writeDb(db);
  }

  async adminParticipationPlans(): Promise<ParticipationPlan[]> {
    const db = readDb();
    requireFinance(db);
    return [...db.participationPlans].sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name));
  }

  async saveParticipationPlan(payload: ParticipationPlanPayload): Promise<ParticipationPlan> {
    const db = readDb();
    const admin = requireFinance(db);
    const code = payload.code.trim().toLowerCase();
    if (!/^[a-z0-9_-]{3,40}$/.test(code)) {
      throw new ApiError('Código inválido. Use letras, números, hífen ou underscore.', 'invalid_input');
    }
    if (payload.price_usd < 0 || payload.declaration_threshold_pct < 100 || payload.declaration_fee_pct < 0 || payload.declaration_bonus_pct < 0) {
      throw new ApiError('Valores do plano inválidos.', 'invalid_input');
    }
    if (payload.ad_limit < 0 || payload.daily_start_cap < 0 || payload.duration_days < 1) {
      throw new ApiError('Limites do plano inválidos.', 'invalid_input');
    }
    const now = new Date().toISOString();
    if (!payload.id) {
      if (db.participationPlans.some((row) => row.code === code)) {
        throw new ApiError('Já existe um plano com este código.', 'duplicate');
      }
      const plan: ParticipationPlan = {
        id: uid(),
        code,
        name: payload.name.trim(),
        description: payload.description.trim(),
        price_usd: payload.price_usd,
        currency: 'USD',
        participation_pct: payload.participation_pct,
        declaration_threshold_pct: payload.declaration_threshold_pct,
        declaration_fee_pct: payload.declaration_fee_pct,
        declaration_bonus_pct: payload.declaration_bonus_pct,
        return_multiplier: 2,
        ad_limit: payload.ad_limit,
        daily_start_cap: payload.daily_start_cap,
        duration_days: payload.duration_days,
        terms_version: payload.terms_version.trim(),
        is_active: payload.is_active,
        sort_order: payload.sort_order,
        created_at: now,
        updated_at: now,
      };
      db.participationPlans.push(plan);
      audit(db, admin.full_name, 'participation_plan.created', 'participation_plans', plan.id, 'Plano criado', null, { ...plan });
      writeDb(db);
      return plan;
    }
    const plan = db.participationPlans.find((row) => row.id === payload.id);
    if (!plan) throw new ApiError('Plano não encontrado.', 'not_found');
    if (db.participationPlans.some((row) => row.id !== plan.id && row.code === code)) {
      throw new ApiError('Já existe um plano com este código.', 'duplicate');
    }
    const before = { ...plan };
    Object.assign(plan, {
      code,
      name: payload.name.trim(),
      description: payload.description.trim(),
      price_usd: payload.price_usd,
      participation_pct: payload.participation_pct,
      declaration_threshold_pct: payload.declaration_threshold_pct,
      declaration_fee_pct: payload.declaration_fee_pct,
      declaration_bonus_pct: payload.declaration_bonus_pct,
      return_multiplier: plan.return_multiplier ?? 2,
      ad_limit: payload.ad_limit,
      daily_start_cap: payload.daily_start_cap,
      duration_days: payload.duration_days,
      terms_version: payload.terms_version.trim(),
      is_active: payload.is_active,
      sort_order: payload.sort_order,
      updated_at: now,
    });
    audit(db, admin.full_name, 'participation_plan.updated', 'participation_plans', plan.id, 'Plano atualizado', before, { ...plan });
    writeDb(db);
    return plan;
  }

  async adminParticipationOverview(): Promise<AdminParticipationRow[]> {
    const db = readDb();
    requireFinance(db);
    return db.participationPurchases
      .map((purchase) => {
        const profile = db.profiles.find((row) => row.id === purchase.user_id);
        return {
          purchase_id: purchase.id,
          user_id: purchase.user_id,
          user_name: profile?.full_name ?? '',
          user_email: profile?.email ?? '',
          plan_code: purchase.plan_code,
          plan_name: purchase.plan_name,
          amount_local: purchase.amount_local,
          currency: purchase.local_currency,
          return_accrued: purchase.return_accrued,
          threshold_amount: purchase.threshold_amount,
          threshold_pct: purchase.declaration_threshold_pct,
          percent_achieved: participationPercent(purchase),
          declaration_status: participationUiStatus(db, purchase),
          status: purchase.status,
          created_at: purchase.created_at,
          purchase_payment:
            db.participationPayments
              .filter((row) => row.purchase_id === purchase.id)
              .sort((a, b) => b.created_at.localeCompare(a.created_at))[0] ?? null,
          latest_declaration:
            db.declarationRecords
              .filter((row) => row.purchase_id === purchase.id)
              .sort((a, b) => b.created_at.localeCompare(a.created_at))[0] ?? null,
          latest_payment:
            db.declarationPayments
              .filter((row) =>
                db.declarationRecords.some(
                  (declaration) => declaration.id === row.declaration_id && declaration.purchase_id === purchase.id,
                ),
              )
              .sort((a, b) => b.created_at.localeCompare(a.created_at))[0] ?? null,
          latest_seal:
            db.declarationSeals
              .filter((row) => row.purchase_id === purchase.id)
              .sort((a, b) => b.issued_at.localeCompare(a.issued_at))[0] ?? null,
          latest_benefit:
            db.declarationBenefits
              .filter((row) => row.purchase_id === purchase.id)
              .sort((a, b) => b.created_at.localeCompare(a.created_at))[0] ?? null,
        };
      })
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  }

  async reviewParticipationPayment(
    paymentId: string,
    decision: 'confirmed' | 'rejected',
    reason: string,
  ): Promise<void> {
    const db = readDb();
    const admin = requireFinance(db);
    if (decision === 'rejected' && reason.trim().length < 3) {
      throw new ApiError('Indique o motivo da rejeição.', 'reason_required');
    }
    const payment = db.participationPayments.find((row) => row.id === paymentId);
    if (!payment) throw new ApiError('Pagamento não encontrado.', 'not_found');
    if (payment.status !== 'submitted') throw new ApiError('O pagamento já foi revisto.', 'invalid_status');
    const purchase = db.participationPurchases.find((row) => row.id === payment.purchase_id);
    if (!purchase) throw new ApiError('Compra não encontrada.', 'not_found');
    const now = new Date();
    payment.status = decision;
    payment.review_reason = reason.trim() || null;
    payment.reviewed_by = admin.id;
    payment.reviewed_at = now.toISOString();
    payment.updated_at = now.toISOString();
    if (decision === 'confirmed') {
      purchase.status = 'active';
      purchase.started_at = now.toISOString();
      const expires = new Date(now);
      expires.setDate(expires.getDate() + purchase.duration_days);
      purchase.expires_at = expires.toISOString();
    } else {
      purchase.status = 'cancelled';
    }
    purchase.updated_at = now.toISOString();
    audit(db, admin.full_name, `participation.payment_${decision}`, 'participation_payments', payment.id, reason.trim(), null, {
      status: decision,
      purchase_status: purchase.status,
    });
    writeDb(db);
  }

  async creditParticipationReturn(
    purchaseId: string,
    amount: number,
    description: string,
    idempotencyKey: string,
  ): Promise<void> {
    const db = readDb();
    const admin = requireFinance(db);
    if (amount <= 0) throw new ApiError('O valor do retorno deve ser positivo.', 'invalid_input');
    if (idempotencyKey.trim().length < 4) throw new ApiError('Chave de idempotência inválida.', 'invalid_input');
    if (db.participationReturns.some((row) => row.idempotency_key === idempotencyKey)) return;
    const purchase = db.participationPurchases.find((row) => row.id === purchaseId);
    if (!purchase) throw new ApiError('Participação não encontrada.', 'not_found');
    if (purchase.status !== 'active') throw new ApiError('A participação não está ativa.', 'invalid_status');
    const now = new Date().toISOString();
    const earning: DemoEarning = {
      id: uid(),
      user_id: purchase.user_id,
      amount: Math.round(amount * 100) / 100,
      currency: purchase.local_currency,
      status: 'approved',
      source_type: 'participation_return',
      source_id: purchase.id,
      description: description.trim() || 'Retorno de participação',
      created_at: now,
    };
    db.earnings.unshift(earning);
    const record: ParticipationReturn = {
      id: uid(),
      purchase_id: purchase.id,
      user_id: purchase.user_id,
      amount: earning.amount,
      currency: purchase.local_currency,
      source_type: 'manual',
      source_id: null,
      period_start: null,
      period_end: null,
      description: earning.description,
      earning_id: earning.id,
      idempotency_key: idempotencyKey,
      created_by: admin.id,
      created_at: now,
    };
    db.participationReturns.unshift(record);
    purchase.return_accrued = Math.round((purchase.return_accrued + record.amount) * 100) / 100;
    purchase.updated_at = now;
    audit(db, admin.full_name, 'participation.return_credited', 'participation_returns', record.id, description.trim(), null, {
      amount: record.amount,
      return_accrued: purchase.return_accrued,
    });
    writeDb(db);
  }

  async reviewDeclarationPayment(
    declarationId: string,
    decision: 'confirmed' | 'rejected',
    reason: string,
  ): Promise<void> {
    const db = readDb();
    const admin = requireFinance(db);
    if (decision === 'rejected' && reason.trim().length < 3) {
      throw new ApiError('Indique o motivo da rejeição.', 'reason_required');
    }
    const declaration = db.declarationRecords.find((row) => row.id === declarationId);
    if (!declaration) throw new ApiError('Declaração não encontrada.', 'not_found');
    if (declaration.status !== 'payment_pending') throw new ApiError('A declaração não está pendente.', 'invalid_status');
    const payment = db.declarationPayments.find((row) => row.declaration_id === declaration.id);
    if (!payment || payment.status !== 'submitted') throw new ApiError('Pagamento não está pendente.', 'invalid_status');
    const purchase = db.participationPurchases.find((row) => row.id === declaration.purchase_id);
    if (!purchase) throw new ApiError('Participação não encontrada.', 'not_found');
    const plan = db.participationPlans.find((row) => row.id === purchase.plan_id);
    const now = new Date().toISOString();
    payment.status = decision;
    payment.review_reason = reason.trim() || null;
    payment.reviewed_by = admin.id;
    payment.reviewed_at = now;
    payment.updated_at = now;
    if (decision === 'confirmed') {
      declaration.status = 'completed';
      declaration.updated_at = now;
      const seal: DeclarationSeal = {
        id: uid(),
        declaration_id: declaration.id,
        user_id: declaration.user_id,
        purchase_id: declaration.purchase_id,
        code: `SELO-${uid().replace(/-/g, '').slice(0, 12).toUpperCase()}`,
        issued_at: now,
        valid_until: new Date(Date.now() + 10 * 86400000).toISOString(),
        status: 'active',
      };
      db.declarationSeals.unshift(seal);
      declaration.seal_id = seal.id;
      const benefit: DeclarationBenefit = {
        id: uid(),
        declaration_id: declaration.id,
        user_id: declaration.user_id,
        purchase_id: declaration.purchase_id,
        store_id: null,
        bonus_pct: purchase.declaration_bonus_pct,
        ad_limit_bonus: Math.floor(((plan?.ad_limit ?? 0) * purchase.declaration_bonus_pct) / 100),
        daily_start_cap_bonus: Math.floor(((plan?.daily_start_cap ?? 0) * purchase.declaration_bonus_pct) / 100),
        applied_ad_limit: 0,
        applied_daily_start_cap: 0,
        status: 'pending',
        applied_at: null,
        expires_at: new Date(Date.now() + 10 * 86400000).toISOString(),
        reversed_at: null,
        created_at: now,
      };
      db.declarationBenefits.unshift(benefit);
      applyLocalDeclarationBenefit(db, benefit);
    } else {
      declaration.status = 'required';
      declaration.updated_at = now;
    }
    audit(db, admin.full_name, `declaration.${decision}`, 'declaration_records', declaration.id, reason.trim(), null, {
      status: declaration.status,
      payment_status: payment.status,
    });
    writeDb(db);
  }

  async expireDeclarationBenefits(): Promise<number> {
    const db = readDb();
    requireFinance(db);
    const count = expireLocalDeclarationBenefits(db);
    writeDb(db);
    return count;
  }

  async joinBankAvailability(country: string, currency?: string): Promise<boolean> {
    const db = readDb();
    return db.bankAccounts.some(
      (b) =>
        b.status === 'active' &&
        b.country === country &&
        (!currency || b.currency.toUpperCase() === currency.toUpperCase()),
    );
  }

  async assignedJoinBankAccount(storeId: string): Promise<PlatformBankAccount | null> {
    const db = readDb();
    requireOwner(db, storeId);
    const payment = db.joinPayments.find((p) => p.store_id === storeId);
    const bank = db.bankAccounts.find((b) => b.id === payment?.bank_account_id);
    return bank?.status === 'active' ? bank : null;
  }

  async reserveJoinBankAccount(
    storeId: string,
    method: 'iban' | 'multicaixa',
  ): Promise<PlatformBankAccount | null> {
    const db = readDb();
    requireOwner(db, storeId);
    const store = db.stores.find((row) => row.id === storeId);
    if (!store) throw new ApiError('Loja não encontrada.', 'not_found');
    const payment = db.joinPayments.find((p) => p.store_id === storeId);
    const existing = db.bankAccounts.find(
      (b) => b.id === payment?.bank_account_id && b.method === method,
    );
    if (existing && existing.reserved_until && new Date(existing.reserved_until) > new Date()) {
      return existing;
    }
    const bank = db.bankAccounts.find(
      (b) => b.country === store.country && b.status === 'active' && b.method === method,
    );
    if (!bank) return null;
    bank.reserved_until = new Date(Date.now() + 4 * 60 * 1000).toISOString();
    if (payment) {
      payment.bank_account_id = bank.id;
      payment.payment_method = method;
    }
    writeDb(db);
    return bank;
  }

  async requestStore(input: NewStoreInput): Promise<Store> {
    const db = readDb();
    const user = requireUser(db);
    const slug = slugify(input.name);
    if (db.stores.some((s) => s.slug === slug)) {
      throw new ApiError('Já existe uma loja com este nome. Escolha outro.', 'duplicate_slug');
    }
    const plan = db.plans.find(
      (row) => row.code === (input.plan_code || 'loja_semestral') && row.is_active,
    );
    if (!plan) {
      throw new ApiError('O plano de assinatura escolhido não está disponível.', 'plan_unavailable');
    }
    const openStores = db.stores.filter((s) => s.owner_id === user.id && s.status !== 'closed');
    if (openStores.length >= (plan.max_stores || 1)) {
      throw new ApiError(
        `O plano ${plan.name} permite no máximo ${plan.max_stores || 1} loja(s).`,
        'store_limit',
      );
    }

    const communityType = input.community_type ?? null;
    const communityUrl = (input.community_url ?? '').trim();
    const communityName = (input.community_name ?? '').trim();
    const communityMembers = input.community_members ?? 0;
    if (db.communityRequired || communityUrl) {
      if (!communityType) throw new ApiError('Escolha o tipo de comunidade (WhatsApp ou Telegram).', 'invalid_input');
      if (communityName.length < 2) throw new ApiError('Indique o nome da comunidade.', 'invalid_input');
      if (communityMembers < db.communityMinMembers) {
        throw new ApiError(`A comunidade tem de ter pelo menos ${db.communityMinMembers} membros.`, 'invalid_input');
      }
      if (!input.community_authorized) {
        throw new ApiError('Confirme que tem autorização para divulgar a comunidade.', 'invalid_input');
      }
      if (!validCommunityUrl(communityType, communityUrl)) {
        throw new ApiError('Link inválido. Use um convite do WhatsApp ou do Telegram.', 'invalid_input');
      }
    }

    const coupon = resolveDemoCoupon(db, input.coupon_code ?? '', user.id);
    const profile = db.profiles.find((row) => row.id === user.id);
    const localCurrency = (profile?.currency ?? 'USD').toUpperCase();
    const bank = coupon ? null : demoAssignedBank(db, input.country, localCurrency);
    if (!coupon && !bank) {
      throw new ApiError(
        `Ainda não há conta bancária ativa para ${input.country} em ${localCurrency}.`,
        'bank_unavailable',
      );
    }

    const store: Store = {
      id: uid(),
      owner_id: user.id,
      owner_name: user.full_name,
      name: input.name.trim(),
      slug,
      description: input.description.trim(),
      country: input.country,
      status: coupon ? 'under_review' : 'payment_pending',
      ad_limit: plan.ad_limit,
      active_ads: 0,
      created_at: new Date().toISOString(),
      plan_code: plan.code,
      daily_start_cap: plan.daily_start_cap,
      retention_pct: plan.retention_pct,
    };
    db.stores.push(store);
    if (db.communityRequired || communityUrl) {
      db.storeCommunities.push({
        store_id: store.id,
        community_type: (communityType ?? 'whatsapp') as StoreCommunity['community_type'],
        community_url: communityUrl,
        community_name: communityName,
        members_declared: communityMembers,
        members_confirmed: null,
        status: 'pending',
        authorized: Boolean(input.community_authorized),
        min_members_at_creation: db.communityMinMembers,
        submitted_at: new Date().toISOString(),
        reviewed_at: null,
        reviewed_by: null,
        review_reason: null,
      });
    }

    const exchangeRate = db.currencyRates.find((row) => row.currency === localCurrency)?.units_per_usd ?? 1;
    const payment: JoinPayment = coupon
      ? {
          id: uid(),
          store_id: store.id,
          store_name: store.name,
          requested_by: user.id,
          amount_usd: 0,
          currency: 'USD',
          reference: `CUPÃO ${coupon.code}`,
          paid_on: new Date().toISOString().slice(0, 10),
          proof_path: null,
          bank_account_id: null,
          payment_method: 'coupon',
          coupon_id: coupon.id,
          waived_amount_usd: plan.price_usd,
          status: 'confirmed',
          review_reason: null,
          reviewed_by: null,
          reviewed_at: new Date().toISOString(),
          created_at: new Date().toISOString(),
          plan_code: plan.code,
          period_months: plan.period_months,
        }
      : {
          id: uid(),
          store_id: store.id,
          store_name: store.name,
          requested_by: user.id,
          amount_usd: plan.price_usd,
          currency: 'USD',
          amount_local: Math.round(plan.price_usd * exchangeRate * 100) / 100,
          local_currency: localCurrency,
          exchange_rate: exchangeRate,
          reference: '',
          paid_on: null,
          proof_path: null,
          bank_account_id: bank!.id,
          status: 'initiated',
          review_reason: null,
          reviewed_by: null,
          reviewed_at: null,
          created_at: new Date().toISOString(),
          plan_code: plan.code,
          period_months: plan.period_months,
        };
    db.joinPayments.unshift(payment);

    if (coupon) {
      coupon.used_count += 1;
      coupon.remaining = Math.max(0, coupon.max_uses - coupon.used_count);
      db.couponRedemptions.unshift({
        id: uid(),
        coupon_id: coupon.id,
        user_id: user.id,
        user_name: user.full_name,
        user_email: user.email,
        store_id: store.id,
        store_name: store.name,
        store_slug: store.slug,
        redeemed_at: new Date().toISOString(),
      });
      if (!db.communityRequired) maybeActivateStore(db, store.id);
    }

    audit(db, user.full_name, 'store.requested', 'stores', store.id, null, null, {
      status: store.status,
      community_required: db.communityRequired,
      coupon_code: coupon?.code ?? null,
    });
    writeDb(db);
    return withActiveAds(db, store);
  }

  async submitJoinProof(storeId: string, payload: JoinProofPayload): Promise<JoinPayment> {
    const db = readDb();
    const { user, store } = requireOwner(db, storeId);
    const payment = db.joinPayments.find((p) => p.store_id === storeId);
    if (!payment) throw new ApiError('Pedido de assinatura não encontrado.', 'not_found');
    if (payment.status === 'confirmed') throw new ApiError('O pagamento já está confirmado.', 'already_confirmed');
    const bankId = payment.bank_account_id ?? payload.bank_account_id;
    if (!bankId) throw new ApiError('A conta de destino não está definida.', 'bank_unavailable');
    const bank = db.bankAccounts.find((b) => b.id === bankId);
    if (!bank || bank.status !== 'active') throw new ApiError('A conta de destino não está ativa.', 'bank_unavailable');
    if (payment.bank_account_id && payload.bank_account_id && payment.bank_account_id !== payload.bank_account_id) {
      throw new ApiError('A conta de destino não corresponde à conta atribuída.', 'invalid_bank');
    }
    payment.reference = payload.reference.trim();
    payment.paid_on = payload.paid_on;
    payment.proof_path = `demo/${payload.proof_name}`;
    payment.bank_account_id = bankId;
    payment.status = 'proof_submitted';
    payment.review_reason = null;
    payment.review_due_at = new Date(Date.now() + db.validation.store_request_hours * 3600_000).toISOString();
    store.status = 'under_review';
    audit(
      db, user.full_name, 'join_payment.proof_submitted', 'store_join_payments', payment.id,
      payload.reference, { status: 'initiated' }, { status: 'proof_submitted' },
    );
    writeDb(db);
    return hydratePayment(db, payment);
  }

  async storeDashboard(storeId: string): Promise<StoreDashboard> {
    const db = readDb();
    const { store } = requireOwner(db, storeId);
    const ads = db.ads.filter((a) => a.store_id === storeId);
    const sales = db.sales.filter((s) => s.store_id === storeId);
    const payout = db.payoutAccounts.find((p) => p.store_id === storeId) ?? null;
    return {
      store: withActiveAds(db, store),
      ads_active: ads.filter((a) => a.status === 'active').length,
      ads_pending: ads.filter((a) => ['submitted', 'under_review'].includes(a.status)).length,
      sales_confirmed: sales.filter((s) => s.status === 'confirmed').length,
      sales_total: sales.filter((s) => s.status === 'confirmed').reduce((sum, s) => sum + s.amount, 0),
      currency: sales[0]?.currency ?? DEFAULT_CURRENCY,
      payout_status: payout?.status ?? null,
      subscription_active: isSubscriptionActive(store),
      subscription_started_at: store.subscription_started_at ?? null,
      subscription_expires_at: store.subscription_expires_at ?? null,
    };
  }

  async updateStore(storeId: string, patch: { name: string; description: string; country: string }): Promise<Store> {
    const db = readDb();
    const { user, store } = requireOwner(db, storeId);
    const before = { name: store.name, description: store.description, country: store.country };
    store.name = patch.name.trim();
    store.description = patch.description.trim();
    store.country = patch.country;
    audit(db, user.full_name, 'store.updated', 'stores', storeId, null, before, patch);
    writeDb(db);
    return withActiveAds(db, store);
  }

  async listStoreAds(storeId: string): Promise<Ad[]> {
    const db = readDb();
    requireOwner(db, storeId);
    return db.ads
      .filter((a) => a.store_id === storeId)
      .map((a) => hydrateAd(db, a))
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  }

  async createAd(storeId: string, payload: AdPayload): Promise<Ad> {
    const db = readDb();
    const { user, store } = requireOwner(db, storeId);
    if (store.status !== 'active') throw new ApiError('A loja precisa de estar ativa para criar anúncios.', 'store_inactive');
    if (!isSubscriptionActive(store)) throw new ApiError('A assinatura da loja expirou. Renove para voltar a publicar.', 'subscription_expired');
    const ad: Ad = {
      id: uid(),
      store_id: storeId,
      store_name: store.name,
      store_slug: store.slug,
      title: payload.title.trim(),
      description: payload.description.trim(),
      video_url: payload.video_url.trim(),
      category: payload.category,
      price: payload.price,
      currency: payload.currency,
      status: 'draft',
      rejection_reason: null,
      created_at: new Date().toISOString(),
      submitted_at: null,
      approved_at: null,
      metrics: emptyMetrics(),
    };
    db.ads.unshift(ad);
    audit(db, user.full_name, 'ad.created', 'ads', ad.id, null, null, { status: 'draft' });
    writeDb(db);
    return hydrateAd(db, ad);
  }

  async updateAd(adId: string, payload: AdPayload): Promise<Ad> {
    const db = readDb();
    const ad = db.ads.find((a) => a.id === adId);
    if (!ad) throw new ApiError('Anúncio não encontrado.', 'not_found');
    const { user, store } = requireOwner(db, ad.store_id);
    if (!ad.is_external && !store.is_house && !user.roles.includes('admin')) {
      throw new ApiError('Anúncios legados da loja ficam apenas para consulta e arquivo.', 'invalid_state');
    }
    if (['submitted', 'under_review', 'active'].includes(ad.status)) {
      throw new ApiError('Pause ou aguarde a revisão antes de editar este anúncio.', 'invalid_state');
    }
    Object.assign(ad, {
      title: payload.title.trim(),
      description: payload.description.trim(),
      video_url: payload.video_url.trim(),
      category: payload.category,
      price: payload.price,
      currency: payload.currency,
      rejection_reason: null,
    });
    audit(db, user.full_name, 'ad.updated', 'ads', adId, null, null, { status: ad.status });
    writeDb(db);
    return hydrateAd(db, ad);
  }

  async submitAd(adId: string): Promise<Ad> {
    const db = readDb();
    const ad = db.ads.find((a) => a.id === adId);
    if (!ad) throw new ApiError('Anúncio não encontrado.', 'not_found');
    const { user } = requireOwner(db, ad.store_id);
    if (!['draft', 'rejected'].includes(ad.status)) {
      throw new ApiError('Este anúncio não pode ser submetido no estado atual.', 'invalid_state');
    }
    ad.status = 'submitted';
    ad.submitted_at = new Date().toISOString();
    ad.rejection_reason = null;
    audit(db, user.full_name, 'ad.submitted', 'ads', adId, null, null, { status: 'submitted' });
    writeDb(db);
    return hydrateAd(db, ad);
  }

  async setAdStatus(adId: string, status: 'paused' | 'active' | 'archived' | 'draft'): Promise<Ad> {
    const db = readDb();
    const ad = db.ads.find((a) => a.id === adId);
    if (!ad) throw new ApiError('Anúncio não encontrado.', 'not_found');
    const { user, store } = requireOwner(db, ad.store_id);
    if (status === 'active') {
      if (ad.status !== 'approved' && ad.status !== 'paused') {
        throw new ApiError('Só anúncios aprovados podem ser ativados.', 'invalid_state');
      }
      const active = db.ads.filter((a) => a.store_id === store.id && a.status === 'active').length;
      if (!canActivateAd(active, store.ad_limit)) {
        throw new ApiError(
          `Limite de ${store.ad_limit} anúncios ativos atingido. Pause outro anúncio ou peça aumento ao administrador.`,
          'limit_reached',
        );
      }
      if (store.status !== 'active') throw new ApiError('A loja não está ativa.', 'store_inactive');
      if (!isSubscriptionActive(store)) throw new ApiError('A assinatura da loja expirou. Renove para voltar a publicar.', 'subscription_expired');
    }
    ad.status = status;
    audit(db, user.full_name, `ad.${status}`, 'ads', adId, null, null, { status });
    writeDb(db);
    return hydrateAd(db, ad);
  }

  async listSales(storeId: string): Promise<Sale[]> {
    const db = readDb();
    requireOwner(db, storeId);
    return db.sales.filter((s) => s.store_id === storeId).sort((a, b) => b.created_at.localeCompare(a.created_at));
  }

  async createSale(storeId: string, payload: SalePayload): Promise<Sale> {
    const db = readDb();
    const { user } = requireOwner(db, storeId);
    if (!payload.buyer_name.trim()) throw new ApiError('Indique o nome do cliente.', 'invalid_input');
    if (!Number.isFinite(payload.amount) || payload.amount <= 0) throw new ApiError('Indique um valor válido.', 'invalid_input');
    const ad = payload.ad_id ? db.ads.find((a) => a.id === payload.ad_id) : null;
    const sale: Sale = {
      id: uid(),
      store_id: storeId,
      ad_id: ad?.id ?? null,
      ad_title: ad?.title ?? null,
      buyer_name: payload.buyer_name.trim(),
      buyer_contact: payload.buyer_contact.trim(),
      amount: payload.amount,
      currency: payload.currency,
      status: 'created',
      note: payload.note.trim() || null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    db.sales.unshift(sale);
    audit(db, user.full_name, 'sale.created', 'store_sales', sale.id, null, null, { amount: sale.amount });
    writeDb(db);
    return sale;
  }

  async updateSaleStatus(saleId: string, status: Sale['status']): Promise<Sale> {
    const db = readDb();
    const sale = db.sales.find((s) => s.id === saleId);
    if (!sale) throw new ApiError('Venda não encontrada.', 'not_found');
    const { user } = requireOwner(db, sale.store_id);
    if (!canTransitionSale(sale.status, status)) {
      throw new ApiError('Transição de estado inválida para esta venda.', 'invalid_state');
    }
    const before = { status: sale.status };
    sale.status = status;
    sale.updated_at = new Date().toISOString();
    audit(db, user.full_name, 'sale.status_updated', 'store_sales', sale.id, null, before, { status });
    writeDb(db);
    return sale;
  }

  async getPayoutAccount(storeId: string): Promise<PayoutAccount | null> {
    const db = readDb();
    requireOwner(db, storeId);
    return db.payoutAccounts.find((p) => p.store_id === storeId) ?? null;
  }

  async submitPayoutAccount(storeId: string, payload: PayoutPayload): Promise<PayoutAccount> {
    const db = readDb();
    const { user } = requireOwner(db, storeId);
    let account = db.payoutAccounts.find((p) => p.store_id === storeId);
    const before = account ? { status: account.status, account_number: account.account_number } : null;
    if (!account) {
      account = {
        id: uid(),
        store_id: storeId,
        ...payload,
        status: 'submitted',
        review_reason: null,
        updated_at: new Date().toISOString(),
      };
      db.payoutAccounts.push(account);
    } else {
      Object.assign(account, payload, {
        status: 'submitted',
        review_reason: null,
        updated_at: new Date().toISOString(),
      });
    }
    audit(db, user.full_name, 'payout_account.submitted', 'store_payout_accounts', account.id, null, before, {
      status: 'submitted',
    });
    writeDb(db);
    return account;
  }

  async storeMetrics(storeId: string): Promise<StoreMetrics[]> {
    const db = readDb();
    requireOwner(db, storeId);
    return db.ads
      .filter((a) => a.store_id === storeId)
      .map((a) => ({
        ad_id: a.id,
        ad_title: a.title,
        status: a.status,
        impressions: a.metrics.impressions,
        starts: a.metrics.starts,
        completions: a.metrics.completions,
        abandonments: a.metrics.abandonments,
        complaints: a.metrics.complaints,
        avg_watched_seconds: a.metrics.avg_watched_seconds,
      }))
      .sort((a, b) => b.impressions - a.impressions);
  }

  async adminOverview(): Promise<AdminOverview> {
    const db = readDb();
    const user = requireStaff(db);
    const finance = user.roles.some((role) => role === 'admin' || role === 'finance');
    const confirmed = finance ? db.joinPayments.filter((p) => p.status === 'confirmed') : [];
    const since = Date.now() - 86_400_000;
    return {
      pending_stores: db.stores.filter((s) => ['payment_pending', 'under_review'].includes(s.status)).length,
      pending_payments: finance
        ? db.joinPayments.filter((p) => ['proof_submitted', 'under_review'].includes(p.status)).length
        : 0,
      ads_in_review: db.ads.filter((a) => ['submitted', 'under_review'].includes(a.status)).length,
      active_stores: db.stores.filter((s) => s.status === 'active').length,
      active_ads: db.ads.filter((a) => a.status === 'active').length,
      open_complaints: db.ads.reduce((sum, a) => sum + a.metrics.complaints, 0),
      join_confirmed_usd: confirmed.reduce((sum, p) => sum + p.amount_usd, 0),
      distributions_24h: db.distributions.filter((d) => new Date(d.created_at).getTime() > since).length,
    };
  }

  async adminStores(): Promise<Store[]> {
    const db = readDb();
    requireStaff(db);
    return db.stores.map((s) => withActiveAds(db, s)).sort((a, b) => b.created_at.localeCompare(a.created_at));
  }

  async adminJoinPayments(): Promise<JoinPayment[]> {
    const db = readDb();
    requireFinance(db);
    return db.joinPayments
      .map((p) => hydratePayment(db, p))
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  }

  async reviewJoinPayment(paymentId: string, decision: 'confirmed' | 'rejected', reason: string): Promise<void> {
    const db = readDb();
    const admin = requireFinance(db);
    const payment = db.joinPayments.find((p) => p.id === paymentId);
    if (!payment) throw new ApiError('Pagamento não encontrado.', 'not_found');
    if (payment.status === 'confirmed') throw new ApiError('Este pagamento já foi confirmado.', 'already_confirmed');
    if (!reason.trim()) throw new ApiError('Indique o motivo da decisão.', 'reason_required');
    const store = db.stores.find((s) => s.id === payment.store_id);
    const before = { payment: payment.status, store: store?.status };
    payment.status = decision;
    payment.review_reason = reason.trim();
    payment.reviewed_by = admin.full_name;
    payment.reviewed_at = new Date().toISOString();
    if (decision === 'confirmed') {
      maybeActivateStore(db, payment.store_id);
      if (store && store.status !== 'active' && ['payment_pending', 'under_review'].includes(store.status)) {
        store.status = 'under_review';
      }
    } else if (store) {
      store.status = 'rejected';
    }
    audit(
      db, admin.full_name, `join_payment.${decision}`, 'store_join_payments', paymentId, reason.trim(), before,
      { payment: decision, store: store?.status },
    );
    writeDb(db);
  }

  async renewSubscription(storeId: string, months: number, reason: string): Promise<void> {
    const db = readDb();
    const admin = requireFinance(db);
    const store = db.stores.find((s) => s.id === storeId);
    if (!store) throw new ApiError('Loja não encontrada.', 'not_found');
    if (store.is_house) throw new ApiError('A loja da plataforma não tem assinatura semestral.', 'not_applicable');
    if (!Number.isInteger(months) || months < 1 || months > 24) throw new ApiError('Período inválido (1 a 24 meses).', 'invalid_input');
    if (!reason.trim()) throw new ApiError('Indique o motivo da renovação.', 'reason_required');
    const base = store.subscription_expires_at ? new Date(store.subscription_expires_at) : new Date();
    const from = base.getTime() > Date.now() ? base : new Date();
    const end = new Date(from);
    end.setMonth(end.getMonth() + months);
    const before = { subscription_expires_at: store.subscription_expires_at ?? null };
    store.subscription_started_at = store.subscription_started_at ?? new Date().toISOString();
    store.subscription_expires_at = end.toISOString();
    if (['payment_pending', 'under_review', 'rejected'].includes(store.status)) store.status = 'active';
    audit(db, admin.full_name, 'subscription.renewed', 'stores', storeId, reason.trim(), before, {
      subscription_expires_at: store.subscription_expires_at,
      months,
    });
    writeDb(db);
  }

  async createHouseStore(input: NewStoreInput): Promise<Store> {
    const db = readDb();
    const admin = requireAdminRole(db);
    if (input.name.trim().length < 3) throw new ApiError('Indique o nome da loja.', 'invalid_input');
    if (input.description.trim().length < 20) throw new ApiError('Descreva a loja com pelo menos 20 caracteres.', 'invalid_input');
    const slug = slugify(input.name);
    if (db.stores.some((s) => s.slug === slug)) throw new ApiError('Já existe uma loja com este nome.', 'duplicate_slug');
    const store: Store = {
      id: uid(),
      owner_id: admin.id,
      owner_name: admin.full_name,
      name: input.name.trim(),
      slug,
      description: input.description.trim(),
      country: input.country,
      status: 'active',
      ad_limit: 100,
      active_ads: 0,
      created_at: new Date().toISOString(),
      plan_code: null,
      daily_start_cap: 100000,
      is_house: true,
    };
    db.stores.push(store);
    audit(db, admin.full_name, 'store.house_created', 'stores', store.id, null, null, { name: store.name });
    writeDb(db);
    return withActiveAds(db, store);
  }

  async setStoreDistribution(storeId: string, dailyStartCap: number, isHouse: boolean, reason: string): Promise<void> {
    const db = readDb();
    const admin = requireAdminRole(db);
    const store = db.stores.find((s) => s.id === storeId);
    if (!store) throw new ApiError('Loja não encontrada.', 'not_found');
    if (store.is_house && !isHouse) throw new ApiError('Não é possível remover o marcador de loja da plataforma.', 'not_applicable');
    if (!Number.isInteger(dailyStartCap) || dailyStartCap < 1 || dailyStartCap > 100000) {
      throw new ApiError('Limite diário inválido.', 'invalid_input');
    }
    if (!reason.trim()) throw new ApiError('Indique o motivo.', 'reason_required');
    const before = { daily_start_cap: store.daily_start_cap ?? 50, is_house: store.is_house ?? false };
    store.daily_start_cap = dailyStartCap;
    store.is_house = isHouse;
    audit(db, admin.full_name, 'store.distribution_updated', 'stores', storeId, reason.trim(), before, {
      daily_start_cap: dailyStartCap,
      is_house: isHouse,
    });
    writeDb(db);
  }

  async setStoreStatus(storeId: string, status: 'active' | 'suspended' | 'closed', reason: string): Promise<void> {
    const db = readDb();
    const admin = requireAdminRole(db);
    const store = db.stores.find((s) => s.id === storeId);
    if (!store) throw new ApiError('Loja não encontrada.', 'not_found');
    if (!reason.trim()) throw new ApiError('Indique o motivo.', 'reason_required');
    const before = { status: store.status };
    store.status = status;
    if (status !== 'active') {
      db.ads.filter((a) => a.store_id === storeId && a.status === 'active').forEach((a) => {
        a.status = 'paused';
      });
    }
    audit(db, admin.full_name, `store.${status}`, 'stores', storeId, reason.trim(), before, { status });
    writeDb(db);
  }

  async setStoreAdLimit(storeId: string, limit: number, reason: string): Promise<void> {
    const db = readDb();
    const admin = requireAdminRole(db);
    const store = db.stores.find((s) => s.id === storeId);
    if (!store) throw new ApiError('Loja não encontrada.', 'not_found');
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw new ApiError('Limite inválido (1 a 100).', 'invalid_input');
    if (!reason.trim()) throw new ApiError('Indique o motivo do ajuste.', 'reason_required');
    const before = { ad_limit: store.ad_limit };
    store.ad_limit = limit;
    audit(db, admin.full_name, 'store.limit_updated', 'stores', storeId, reason.trim(), before, { ad_limit: limit });
    writeDb(db);
  }

  async adminBankAccounts(): Promise<PlatformBankAccount[]> {
    const db = readDb();
    requireFinance(db);
    return [...db.bankAccounts].sort((a, b) => a.country.localeCompare(b.country) || a.currency.localeCompare(b.currency));
  }

  async saveBankAccount(payload: BankAccountPayload): Promise<PlatformBankAccount> {
    const db = readDb();
    const admin = requireFinance(db);
    let account = payload.id ? db.bankAccounts.find((b) => b.id === payload.id) : undefined;
    if (payload.method !== 'iban' && payload.method !== 'multicaixa') {
      throw new ApiError('Método inválido.', 'invalid_input');
    }
    const activeSameMethod = db.bankAccounts.filter(
      (b) => b.status === 'active' && b.country === payload.country && b.method === payload.method && b.id !== payload.id,
    );
    if (activeSameMethod.length >= 20) {
      throw new ApiError('O limite é de 20 dados ativos por país e método.', 'limit_reached');
    }
    if (payload.is_preferred) {
      db.bankAccounts
        .filter((b) => b.country === payload.country && b.method === payload.method)
        .forEach((b) => {
          b.is_preferred = false;
        });
    }
    if (!account) {
      account = {
        id: uid(),
        ...payload,
        status: 'active',
        created_at: new Date().toISOString(),
      };
      db.bankAccounts.push(account);
    } else {
      Object.assign(account, payload);
    }
    audit(db, admin.full_name, payload.id ? 'bank_account.updated' : 'bank_account.created', 'platform_bank_accounts', account.id, null, null, {
      bank: account.bank_name,
      currency: account.currency,
    });
    writeDb(db);
    return account;
  }

  async setBankAccountStatus(id: string, status: 'active' | 'inactive'): Promise<void> {
    const db = readDb();
    const admin = requireFinance(db);
    const account = db.bankAccounts.find((b) => b.id === id);
    if (!account) throw new ApiError('Conta não encontrada.', 'not_found');
    if (status === 'active' && account.status !== 'active') {
      const activeSameMethod = db.bankAccounts.filter(
        (b) => b.status === 'active' && b.country === account.country && b.method === account.method,
      );
      if (activeSameMethod.length >= 20) {
        throw new ApiError('O limite é de 20 dados ativos por país e método.', 'limit_reached');
      }
    }
    const before = { status: account.status };
    account.status = status;
    audit(db, admin.full_name, `bank_account.${status}`, 'platform_bank_accounts', id, null, before, { status });
    writeDb(db);
  }

  async plans(): Promise<SubscriptionPlan[]> {
    const db = readDb();
    return db.plans.filter((plan) => plan.is_active).sort((a, b) => a.price_usd - b.price_usd);
  }

  async publicCurrencyRates(): Promise<CurrencyRate[]> {
    return readDb().currencyRates.map((row) => ({ ...row }));
  }

  async publicPlatformTerms(): Promise<PublicPlatformTerms> {
    const db = readDb();
    const settings = db.financeSettings;
    return {
      auto_reward_enabled: settings.auto_reward_enabled,
      reward_per_complete_usd: settings.reward_per_complete_usd,
      store_charge_per_complete_usd: settings.store_charge_per_complete_usd,
      withdrawal_limit_usd: settings.withdrawal_limit_usd,
      withdrawal_fee_pct: settings.withdrawal_fee_pct,
      withdrawal_sla_hours: settings.withdrawal_sla_hours,
      kyc_verification_fee_usd: 0,
      terms_version: '2026-12-15',
      privacy_version: '2026-12-15',
      kyc_required_for_withdrawal: true,
      email_confirmation_required: false,
      community_required: db.communityRequired,
      community_min_members: db.communityMinMembers,
      participation_enabled: false,
      declaration_enabled: false,
      participation_requires_kyc: true,
      declaration_threshold_pct: 420,
      declaration_fee_pct: 15,
      declaration_bonus_pct: 18,
      declaration_near_limit_pct: 80,
      declaration_period_days: 10,
      official_app_url: db.officialApp.url,
      official_app_version: db.officialApp.version,
      official_app_enabled: db.officialApp.enabled,
      official_app_updated_at: db.officialApp.updated_at,
    };
  }

  async adminOfficialApp(): Promise<OfficialAppSettings> {
    const db = readDb();
    requireStaff(db);
    return { ...db.officialApp };
  }

  async adminSaveOfficialApp(input: { url: string; version: string; enabled: boolean }): Promise<OfficialAppSettings> {
    const db = readDb();
    const admin = requireAdminRole(db);
    const url = input.url.trim();
    const version = input.version.trim();
    if (url && !/^(https?:\/\/|\/)/i.test(url)) {
      throw new ApiError('O URL do app tem de começar por https:// ou /.', 'invalid_input');
    }
    if (url.length > 2048) throw new ApiError('O URL do app é demasiado longo.', 'invalid_input');
    if (version.length > 40) throw new ApiError('A versão do app é demasiado longa.', 'invalid_input');
    if (input.enabled && !url) throw new ApiError('Indique o URL do APK antes de ativar o download.', 'invalid_input');
    const before = { ...db.officialApp };
    db.officialApp = {
      url: url || null,
      version: version || '1.1.0',
      enabled: Boolean(input.enabled),
      updated_at: new Date().toISOString(),
    };
    audit(db, admin.full_name, 'platform.official_app', 'platform_settings', null, 'App oficial atualizado', before, { ...db.officialApp });
    writeDb(db);
    return { ...db.officialApp };
  }

  async uploadOfficialApp(_file: File): Promise<string> {
    throw new ApiError('No modo local, indique um URL público para o APK. O upload requer o armazenamento Supabase.', 'invalid_file');
  }

  async adminPlans(): Promise<SubscriptionPlan[]> {
    const db = readDb();
    requireFinance(db);
    return [...db.plans].sort((a, b) => a.price_usd - b.price_usd || a.code.localeCompare(b.code));
  }

  async savePlan(payload: PlanPayload): Promise<SubscriptionPlan> {
    const db = readDb();
    const admin = requireFinance(db);
    const code = payload.code.trim().toLowerCase();
    if (!code || !payload.name.trim()) throw new ApiError('Código e nome do plano são obrigatórios.', 'invalid_input');
    if (!Number.isFinite(payload.price_usd) || payload.price_usd < 0) throw new ApiError('Preço inválido.', 'invalid_input');
    if (!Number.isInteger(payload.period_months) || payload.period_months < 1 || payload.period_months > 24) {
      throw new ApiError('Período inválido.', 'invalid_input');
    }
    if (!Number.isInteger(payload.daily_start_cap) || payload.daily_start_cap < 1) {
      throw new ApiError('Limite diário inválido.', 'invalid_input');
    }
    if (!Number.isInteger(payload.ad_limit) || payload.ad_limit < 1 || payload.ad_limit > 1000) {
      throw new ApiError('Limite de anúncios inválido.', 'invalid_input');
    }
    if (!Number.isFinite(payload.retention_pct) || payload.retention_pct < 0 || payload.retention_pct > 100) {
      throw new ApiError('Retenção inválida.', 'invalid_input');
    }
    const existing = db.plans.find((plan) => plan.code === code);
    const now = new Date().toISOString();
    const plan: SubscriptionPlan = {
      code,
      name: payload.name.trim(),
      description: payload.description.trim(),
      price_usd: payload.price_usd,
      period_months: payload.period_months,
      daily_start_cap: payload.daily_start_cap,
      ad_limit: payload.ad_limit,
      retention_pct: payload.retention_pct,
      priority: Math.max(0, Math.round(payload.priority || 0)),
      max_stores: Math.max(1, Math.round(payload.max_stores || 1)),
      features: payload.features,
      is_active: payload.is_active,
      is_featured: payload.is_featured,
      external_ad_limit: existing?.external_ad_limit ?? 0,
      external_redotpay: existing?.external_redotpay ?? false,
      created_at: existing?.created_at ?? now,
      updated_at: now,
    };
    if (existing) Object.assign(existing, plan);
    else db.plans.push(plan);
    audit(db, admin.full_name, 'admin.plan_saved', 'subscription_plans', null, 'Plano ' + code, existing ? { ...existing } : null, { ...plan });
    writeDb(db);
    return plan;
  }

  async packages(): Promise<AdPackage[]> {
    const db = readDb();
    return db.packages.filter((pack) => pack.is_active).sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name));
  }

  async adminPackages(): Promise<AdPackage[]> {
    const db = readDb();
    requireFinance(db);
    return [...db.packages].sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name));
  }

  async savePackage(payload: PackagePayload): Promise<AdPackage> {
    const db = readDb();
    const admin = requireFinance(db);
    const code = payload.code.trim().toLowerCase();
    if (!code || !payload.name.trim()) throw new ApiError('Código e nome do pacote são obrigatórios.', 'invalid_input');
    if (!Number.isFinite(payload.price_amount) || payload.price_amount < 0) throw new ApiError('Preço inválido.', 'invalid_input');
    if (!Number.isInteger(payload.total_views) || payload.total_views < 0) throw new ApiError('Total de visualizações inválido.', 'invalid_input');
    if (!Number.isInteger(payload.daily_views) || payload.daily_views < 0) throw new ApiError('Visualizações diárias inválidas.', 'invalid_input');
    if (payload.total_views > 0 && payload.daily_views > payload.total_views) {
      throw new ApiError('As visualizações diárias não podem exceder o total.', 'invalid_input');
    }
    if (!Number.isInteger(payload.duration_days) || payload.duration_days < 1 || payload.duration_days > 365) {
      throw new ApiError('Duração inválida.', 'invalid_input');
    }
    if (!Number.isFinite(payload.reward_per_view_usd) || payload.reward_per_view_usd < 0) {
      throw new ApiError('Recompensa inválida.', 'invalid_input');
    }
    const currency = payload.currency.trim().toUpperCase() || DEFAULT_CURRENCY;
    if (payload.is_active && db.financeSettings.package_margin_enforced !== false) {
      const rate = db.currencyRates.find((row) => row.currency === currency)?.units_per_usd ?? null;
      const pricing = calculatePackagePricing({
        priceAmount: payload.price_amount,
        unitsPerUsd: rate,
        totalViews: payload.total_views,
        rewardPerViewUsd: db.financeSettings.reward_per_complete_usd,
        storeChargePerViewUsd: db.financeSettings.store_charge_per_complete_usd,
        clientsVaultPct: db.financeSettings.store_vault_clients_pct ?? 60,
      });
      if (pricing.breakEvenPriceLocal === null) {
        throw new ApiError(`Câmbio não configurado para ${currency}.`, 'invalid_input');
      }
      if (!pricing.safe) {
        throw new ApiError(
          `Preço abaixo do mínimo seguro de ${pricing.breakEvenPriceLocal.toFixed(2)} ${currency}.`,
          'invalid_input',
        );
      }
    }
    const existing = payload.id
      ? db.packages.find((pack) => pack.id === payload.id)
      : db.packages.find((pack) => pack.code === code);
    const before = existing ? { ...existing } : null;
    const now = new Date().toISOString();
    const pack: AdPackage = {
      id: existing?.id ?? uid(),
      code,
      name: payload.name.trim(),
      description: payload.description.trim(),
      price_amount: payload.price_amount,
      currency,
      total_views: payload.total_views,
      daily_views: payload.daily_views,
      duration_days: payload.duration_days,
      reward_per_view_usd: db.financeSettings.reward_per_complete_usd,
      is_active: payload.is_active,
      sort_order: Math.round(payload.sort_order || 0),
      created_at: existing?.created_at ?? now,
      updated_at: now,
    };
    if (existing) Object.assign(existing, pack);
    else db.packages.push(pack);
    audit(db, admin.full_name, 'admin.package_saved', 'ad_packages', pack.id, 'Pacote ' + code, before, { ...pack });
    writeDb(db);
    return pack;
  }

  async storePackageOffers(storeId: string): Promise<StorePackageOffer[]> {
    const db = readDb();
    return db.packageOffers.filter((offer) => offer.store_id === storeId);
  }

  async publicPackageOffers(): Promise<StorePackageOffer[]> {
    const db = readDb();
    return (db.packageOffers ?? []).filter((offer) => offer.is_active);
  }

  async saveStorePackageOffer(payload: StorePackageOfferPayload): Promise<StorePackageOffer> {
    const db = readDb();
    const user = requireUser(db);
    const store = db.stores.find((row) => row.id === payload.store_id);
    if (!store) throw new ApiError('Loja não encontrada.', 'not_found');
    if (!user.isAdmin && !user.roles.includes('finance') && store.owner_id !== user.id) {
      throw new ApiError('Sem permissão para esta loja.', 'forbidden');
    }
    const pack = db.packages.find((row) => row.id === payload.package_id && row.is_active);
    if (!pack) throw new ApiError('Pacote indisponível.', 'not_found');
    if (!Number.isFinite(payload.resale_amount) || payload.resale_amount <= 0) {
      throw new ApiError('Preço de revenda inválido.', 'invalid_input');
    }
    if (!Number.isFinite(payload.commission_pct) || payload.commission_pct < 0 || payload.commission_pct > 100) {
      throw new ApiError('Comissão inválida.', 'invalid_input');
    }
    const existing = db.packageOffers.find(
      (offer) => offer.store_id === payload.store_id && offer.package_id === payload.package_id,
    );
    const now = new Date().toISOString();
    const offer: StorePackageOffer = {
      store_id: payload.store_id,
      package_id: payload.package_id,
      resale_amount: payload.resale_amount,
      currency: payload.currency.trim().toUpperCase() || pack.currency,
      commission_pct: payload.commission_pct,
      is_active: payload.is_active,
      created_at: existing?.created_at ?? now,
      updated_at: now,
    };
    if (existing) Object.assign(existing, offer);
    else db.packageOffers.push(offer);
    audit(db, user.full_name, 'store.package_offer_saved', 'store_package_offers', null, 'Oferta de pacote', existing ? { ...existing } : null, { ...offer });
    writeDb(db);
    return offer;
  }

  async storePaymentAccount(storeId: string): Promise<PayoutAccount | null> {
    const db = readDb();
    const store = db.stores.find((row) => row.id === storeId && row.status === 'active');
    if (!store) return null;
    return db.payoutAccounts.find((account) => account.store_id === storeId && account.status === 'verified') ?? null;
  }

  async purchasePackage(payload: PackagePurchasePayload): Promise<PackagePurchase> {
    const db = readDb();
    const user = requireUser(db);
    const store = db.stores.find((row) => row.id === payload.store_id && row.status === 'active');
    if (!store) throw new ApiError('Loja indisponível.', 'not_found');
    assertStoreCompliant(db, store.id);
    if (store.owner_id === user.id) throw new ApiError('Não pode comprar pacotes da sua própria loja.', 'invalid_input');
    const pack = db.packages.find((row) => row.id === payload.package_id && row.is_active);
    if (!pack) throw new ApiError('Pacote indisponível.', 'not_found');
    const offer = db.packageOffers.find(
      (row) => row.store_id === payload.store_id && row.package_id === payload.package_id && row.is_active,
    );
    if (!offer) throw new ApiError('Esta loja não está a revender o pacote.', 'not_found');
    const account = db.payoutAccounts.find((row) => row.store_id === payload.store_id && row.status === 'verified');
    if (!account) throw new ApiError('A loja ainda não tem conta de recebimento verificada.', 'payment_unavailable');
    if (!payload.ad_id) throw new ApiError('Escolha um anúncio ativo para promover.', 'invalid_input');
    const ad = db.ads.find((row) => row.id === payload.ad_id);
    if (!ad || !db.stores.some((row) => row.id === ad.store_id && row.owner_id === user.id)) {
      throw new ApiError('O anúncio escolhido não pertence à sua loja.', 'invalid_input');
    }
    if (ad.status !== 'active') throw new ApiError('O anúncio escolhido tem de estar ativo.', 'invalid_input');
    if (payload.reference.trim().length < 4) throw new ApiError('Indique a referência da transferência.', 'invalid_input');
    if (!payload.paid_on || payload.paid_on > new Date().toISOString().slice(0, 10)) {
      throw new ApiError('Indique uma data de transferência válida.', 'invalid_input');
    }
    if (!payload.proof_name.trim()) throw new ApiError('Anexe o comprovativo.', 'proof_required');
    const cooldownStart = Date.now() - 30 * 24 * 60 * 60 * 1000;
    if (
      db.packagePurchases.some(
        (row) =>
          row.buyer_id === user.id &&
          row.package_id === payload.package_id &&
          ['requested', 'proof_submitted', 'confirmed'].includes(row.status) &&
          new Date(row.created_at).getTime() > cooldownStart,
      )
    ) {
      throw new ApiError(
        'Já utilizou este pacote nos últimos 30 dias. Escolha outro pacote de anúncios disponível.',
        'package_cooldown',
      );
    }
    if (
      db.packagePurchases.some(
        (row) =>
          row.buyer_id === user.id &&
          row.store_id === payload.store_id &&
          row.package_id === payload.package_id &&
          ['requested', 'proof_submitted'].includes(row.status),
      )
    ) {
      throw new ApiError('Já tem uma compra pendente para este pacote.', 'duplicate');
    }
    const now = new Date().toISOString();
    const purchase: PackagePurchase = {
      id: uid(),
      buyer_id: user.id,
      buyer_name: user.full_name,
      store_id: store.id,
      store_name: store.name,
      store_slug: store.slug,
      package_id: pack.id,
      package_name: pack.name,
      package_code: pack.code,
      ad_id: ad.id,
      amount: offer.resale_amount,
      currency: offer.currency,
      status: 'proof_submitted',
      reference: payload.reference.trim(),
      paid_on: payload.paid_on,
      proof_path: payload.proof_name,
      payment_bank_name: account.bank_name,
      payment_account_holder: account.account_holder,
      payment_account_number: account.account_number,
      views_total: pack.total_views,
      views_daily: pack.daily_views,
      views_remaining: 0,
      duration_days: pack.duration_days,
      starts_at: null,
      expires_at: null,
      review_reason: null,
      reviewed_at: null,
      created_at: now,
      updated_at: now,
    };
    db.packagePurchases.unshift(purchase);
    audit(db, user.full_name, 'package.purchase_submitted', 'package_purchases', purchase.id, purchase.reference, null, {
      ...purchase,
    });
    writeDb(db);
    return purchase;
  }

  async myPackagePurchases(): Promise<PackagePurchase[]> {
    const db = readDb();
    const user = requireUser(db);
    return db.packagePurchases
      .filter((row) => row.buyer_id === user.id)
      .map((row) => ({
        ...row,
        ad_title: row.ad_id ? db.ads.find((ad) => ad.id === row.ad_id)?.title ?? null : null,
      }));
  }

  async myPackageCooldowns(): Promise<PackageCooldown[]> {
    const db = readDb();
    const user = requireUser(db);
    const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
    const last = new Map<string, string>();
    for (const row of db.packagePurchases) {
      if (row.buyer_id !== user.id) continue;
      if (!['requested', 'proof_submitted', 'confirmed'].includes(row.status)) continue;
      if (new Date(row.created_at).getTime() <= cutoff) continue;
      const current = last.get(row.package_id);
      if (!current || row.created_at > current) last.set(row.package_id, row.created_at);
    }
    return [...last.entries()].map(([package_id, last_used_at]) => ({
      package_id,
      last_used_at,
      available_at: new Date(new Date(last_used_at).getTime() + 30 * 24 * 60 * 60 * 1000).toISOString(),
    }));
  }

  async storePackagePurchases(storeId: string): Promise<PackagePurchase[]> {
    const db = readDb();
    const user = requireUser(db);
    const store = db.stores.find((row) => row.id === storeId);
    if (!store) throw new ApiError('Loja não encontrada.', 'not_found');
    if (!user.isStaff && store.owner_id !== user.id) throw new ApiError('Sem permissão para esta loja.', 'forbidden');
    return db.packagePurchases
      .filter((row) => row.store_id === storeId)
      .map((row) => ({
        ...row,
        ad_title: row.ad_id ? db.ads.find((ad) => ad.id === row.ad_id)?.title ?? null : null,
      }));
  }

  async reviewPackagePurchase(
    purchaseId: string,
    decision: 'confirmed' | 'rejected',
    reason: string,
  ): Promise<PackagePurchase> {
    const db = readDb();
    const user = requireUser(db);
    const purchase = db.packagePurchases.find((row) => row.id === purchaseId);
    if (!purchase) throw new ApiError('Compra não encontrada.', 'not_found');
    const store = db.stores.find((row) => row.id === purchase.store_id);
    if (!store) throw new ApiError('Loja não encontrada.', 'not_found');
    if (!user.isStaff && store.owner_id !== user.id) throw new ApiError('Sem permissão para validar esta compra.', 'forbidden');
    if (!['requested', 'proof_submitted'].includes(purchase.status)) {
      throw new ApiError('Esta compra já foi decidida.', 'invalid_state');
    }
    if (decision === 'rejected' && reason.trim().length < 3) {
      throw new ApiError('Indique o motivo da rejeição.', 'reason_required');
    }
    const before = { ...purchase };
    purchase.status = decision;
    purchase.review_reason = decision === 'rejected' ? reason.trim() : null;
    purchase.reviewed_at = new Date().toISOString();
    purchase.updated_at = purchase.reviewed_at;
    if (decision === 'confirmed') {
      purchase.views_remaining = purchase.views_total;
      purchase.starts_at = purchase.reviewed_at;
      purchase.expires_at = new Date(Date.now() + purchase.duration_days * 86_400_000).toISOString();

      const offer = db.packageOffers.find(
        (row) => row.store_id === purchase.store_id && row.package_id === purchase.package_id,
      );
      const owner = db.profiles.find((row) => row.id === store.owner_id);
      const storeShare = Math.round((purchase.amount * (offer?.commission_pct ?? 0)) / 100 * 100) / 100;
      if (offer && owner && storeShare > 0) {
        let amount = storeShare;
        if (purchase.currency !== owner.currency) {
          amount = Math.round(amountToUsd(db, amount, purchase.currency) * unitsPerUsd(db, owner.currency) * 100) / 100;
        }
        if (amount > 0) {
          const earningId = uid();
          db.earnings.unshift({
            id: earningId,
            user_id: owner.id,
            amount,
            currency: owner.currency,
            status: 'approved',
            source_type: 'package_sale',
            source_id: purchase.id,
            store_id: store.id,
            description: `Comissão da venda do pacote ${purchase.package_name}`,
            created_at: purchase.reviewed_at,
          });
          postFinancialTransaction(db, {
            kind: 'adjustment',
            referenceType: 'user_earnings',
            referenceId: earningId,
            description: 'Comissão de venda de pacote',
            currency: owner.currency,
            idempotencyKey: `package_sale:${earningId}:liability`,
            debitCode: 'platform_expense',
            creditCode: 'user_wallet_liability',
            amount,
            actorId: user.id,
          });
        }
      }

      const platformShare = Math.round((purchase.amount - storeShare) * 100) / 100;
      if (platformShare > 0) {
        const revenueId = uid();
        const amountUsd = amountToUsd(db, platformShare, purchase.currency);
        db.companyRevenues.unshift({
          id: revenueId,
          company_name: store.name,
          amount: platformShare,
          currency: purchase.currency,
          amount_usd: amountUsd,
          reference: purchase.reference,
          received_on: purchase.reviewed_at.slice(0, 10),
          notes: `Receita da venda do pacote ${purchase.package_name}; obrigação criada para cobrança à loja.`,
          source_type: 'package_purchase',
          source_id: purchase.id,
          created_at: purchase.reviewed_at,
        });
        postCompanySplit(db, {
          amount: platformShare,
          currency: purchase.currency,
          referenceType: 'company_revenues',
          referenceId: revenueId,
          description: 'Receita de venda de pacote',
          idempotencyKey: `package_revenue:${revenueId}`,
          actorId: user.id,
        });
        const dueDays = db.financeSettings.store_obligation_due_days ?? 5;
        db.obligations.unshift({
          id: uid(),
          store_id: store.id,
          store_name: store.name,
          kind: 'platform_fee',
          amount: platformShare,
          currency: purchase.currency,
          status: 'pending',
          due_date: new Date(Date.now() + dueDays * 86_400_000).toISOString().slice(0, 10),
          description: `Comissão da plataforma na venda do pacote ${purchase.package_name}`,
          payment_reference: null,
          source_type: 'package_purchase',
          source_id: purchase.id,
          created_at: purchase.reviewed_at,
          paid_at: null,
        });
      }
    }
    audit(db, user.full_name, `package.purchase_${decision}`, 'package_purchases', purchase.id, reason.trim(), before, {
      ...purchase,
    });
    writeDb(db);
    return purchase;
  }

  async packageProofUrl(_path: string): Promise<string | null> {
    return null;
  }

  async adminModerationQueue(): Promise<Ad[]> {
    const db = readDb();
    requireModerationView(db);
    return db.ads
      .filter((a) => ['submitted', 'under_review'].includes(a.status))
      .map((a) => hydrateAd(db, a))
      .sort((a, b) => (a.submitted_at ?? '').localeCompare(b.submitted_at ?? ''));
  }

  async reviewAd(adId: string, decision: 'approved' | 'rejected' | 'changes_requested', reason: string): Promise<void> {
    const db = readDb();
    const admin = requireModerate(db);
    const ad = db.ads.find((a) => a.id === adId);
    if (!ad) throw new ApiError('Anúncio não encontrado.', 'not_found');
    if (!reason.trim()) throw new ApiError('Indique o motivo da decisão.', 'reason_required');
    if (ad.is_external && decision === 'changes_requested') {
      throw new ApiError('Anúncios externos só podem ser aprovados ou rejeitados.', 'invalid_input');
    }
    if (ad.is_external && decision === 'approved') {
      const request = db.externalRequests.find((row) => row.id === ad.external_request_id);
      if (
        !request ||
        !['declared', 'confirmed'].includes(request.payment_status) ||
        !request.proof_path
      ) {
        throw new ApiError('Pagamento ou comprovativo externo em falta.', 'invalid_input');
      }
    }
    const before = { status: ad.status };
    const nextStatus =
      decision === 'approved' ? (ad.is_external ? 'active' : 'approved') : decision === 'rejected' ? 'rejected' : 'draft';
    ad.status = nextStatus;
    ad.rejection_reason = decision === 'approved' ? null : reason.trim();
    if (decision === 'approved') ad.approved_at = new Date().toISOString();
    if (ad.is_external && ad.external_request_id) {
      const request = db.externalRequests.find((row) => row.id === ad.external_request_id);
      if (request) {
        request.ad_status = decision === 'approved' ? 'approved' : decision === 'rejected' ? 'rejected' : 'pending';
        request.admin_reviewed_at = new Date().toISOString();
        request.admin_rejection_reason = decision === 'rejected' ? reason.trim() : null;
      }
    }
    db.reviews.unshift({
      id: uid(),
      ad_id: ad.id,
      ad_title: ad.title,
      reviewer_name: admin.full_name,
      decision,
      reason: reason.trim(),
      created_at: new Date().toISOString(),
    });
    audit(db, admin.full_name, `ad.${decision}`, 'ads', adId, reason.trim(), before, { status: nextStatus });
    writeDb(db);
  }

  async getDistributionRules(): Promise<DistributionRules> {
    const db = readDb();
    return db.rules;
  }

  async saveDistributionRules(patch: Omit<DistributionRules, 'updated_at'>): Promise<DistributionRules> {
    const db = readDb();
    const admin = requireAdminRole(db);
    if (patch.frequency_cap_per_hour < 1 || patch.frequency_cap_per_hour > 20) {
      throw new ApiError('Limite de frequência deve estar entre 1 e 20.', 'invalid_input');
    }
    if (patch.min_quality_score < 0 || patch.min_quality_score > 1) {
      throw new ApiError('Qualidade mínima deve estar entre 0 e 1.', 'invalid_input');
    }
    if (patch.max_share_per_store_pct < 10 || patch.max_share_per_store_pct > 100) {
      throw new ApiError('Quota por loja deve estar entre 10% e 100%.', 'invalid_input');
    }
    if (patch.house_share_pct < 50 || patch.house_share_pct > 95) {
      throw new ApiError('Quota de inventário próprio deve estar entre 50% e 95%.', 'invalid_input');
    }
    const before = { ...db.rules };
    db.rules = { ...patch, updated_at: new Date().toISOString() };
    audit(db, admin.full_name, 'distribution_rules.updated', 'distribution_rules', 'global', null, before, patch);
    writeDb(db);
    return db.rules;
  }

  async adminDistributions(limit = 100): Promise<DistributionEventRow[]> {
    const db = readDb();
    requireStaff(db);
    return db.distributions.slice(0, limit);
  }

  async adminAudit(): Promise<AuditLog[]> {
    const db = readDb();
    const user = requireStaff(db);
    const finance = user.roles.some((role) => role === 'admin' || role === 'finance');
    if (finance) return db.audit;
    const sensitiveEntities = new Set(['store_join_payments', 'platform_bank_accounts', 'store_payout_accounts']);
    const sensitiveActions = ['join_payment.', 'bank_account.', 'payout_account.', 'subscription.renewed'];
    return db.audit.filter(
      (row) => !sensitiveEntities.has(row.entity) && !sensitiveActions.some((prefix) => row.action.startsWith(prefix)),
    );
  }

  async adminPayouts(): Promise<PayoutAccount[]> {
    const db = readDb();
    requireFinance(db);
    return [...db.payoutAccounts].sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  }

  async reviewPayoutAccount(id: string, decision: 'verified' | 'rejected', reason: string): Promise<void> {
    const db = readDb();
    const admin = requireFinance(db);
    const account = db.payoutAccounts.find((p) => p.id === id);
    if (!account) throw new ApiError('Conta não encontrada.', 'not_found');
    if (!reason.trim()) throw new ApiError('Indique o motivo.', 'reason_required');
    const before = { status: account.status };
    account.status = decision;
    account.review_reason = decision === 'rejected' ? reason.trim() : null;
    account.updated_at = new Date().toISOString();
    audit(db, admin.full_name, `payout_account.${decision}`, 'store_payout_accounts', id, reason.trim(), before, {
      status: decision,
    });
    writeDb(db);
  }

  async linkViewerRef(ref: string): Promise<void> {
    const db = readDb();
    const user = requireUser(db);
    if (ref.trim().length < 8) return;
    writeViewerLink(user.id, ref.trim());
  }

  async myActivity(limit = 50): Promise<ActivityEvent[]> {
    const db = readDb();
    const user = requireUser(db);
    const ref = readViewerLinks()[user.id];
    if (!ref) return [];
    return db.distributions
      .filter((row) => row.viewer_ref === ref)
      .slice(0, Math.max(1, Math.min(limit, 200)))
      .map((row) => ({
        id: row.id,
        ad_id: row.ad_id,
        ad_title: row.ad_title,
        store_name: row.store_name,
        event: row.event,
        watched_seconds: row.watched_seconds,
        created_at: row.created_at,
      }));
  }

  async adminStaff(): Promise<StaffMember[]> {
    const db = readDb();
    requireAdminRole(db);
    return db.profiles
      .filter((profile) => (db.roles[profile.id] ?? []).length > 0)
      .map((profile) => ({ ...profile, roles: [...(db.roles[profile.id] ?? [])] }));
  }

  async grantStaffRole(email: string, role: Role): Promise<void> {
    const db = readDb();
    const admin = requireAdminRole(db);
    const profile = db.profiles.find((p) => p.email.toLowerCase() === email.trim().toLowerCase());
    if (!profile) throw new ApiError('Não existe conta com esse email.', 'not_found');
    const roles = db.roles[profile.id] ?? [];
    if (!roles.includes(role)) {
      db.roles[profile.id] = [...roles, role];
      audit(db, admin.full_name, 'staff.role_granted', 'user_roles', profile.id, 'Acesso concedido', null, {
        role,
        email: profile.email,
      });
      writeDb(db);
    }
  }

  async revokeStaffRole(userId: string, role: Role): Promise<void> {
    const db = readDb();
    const admin = requireAdminRole(db);
    if (userId === admin.id && role === 'admin') {
      throw new ApiError('Não pode remover o seu próprio acesso de administrador.', 'forbidden');
    }
    const roles = db.roles[userId] ?? [];
    db.roles[userId] = roles.filter((item) => item !== role);
    audit(db, admin.full_name, 'staff.role_revoked', 'user_roles', userId, 'Acesso removido', null, { role });
    writeDb(db);
  }

  async adminReports(): Promise<AdminReports> {
    const db = readDb();
    const user = requireStaff(db);
    const finance = user.roles.some((role) => role === 'admin' || role === 'finance');
    const last24h = Date.now() - 24 * 60 * 60 * 1000;
    const last7d = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const since = (row: DistributionEventRow, from: number) => new Date(row.created_at).getTime() > from;
    const events24 = db.distributions.filter((row) => since(row, last24h));
    const count = (event: DistributionEvent, rows = events24) => rows.filter((row) => row.event === event).length;
    const watched = events24.reduce((sum, row) => sum + row.watched_seconds, 0);
    return {
      stores: {
        total: db.stores.length,
        active: db.stores.filter((store) => store.status === 'active').length,
        pending: db.stores.filter((store) => ['draft', 'payment_pending', 'under_review'].includes(store.status)).length,
        suspended: db.stores.filter((store) => store.status === 'suspended').length,
        rejected: db.stores.filter((store) => store.status === 'rejected').length,
      },
      joins: {
        confirmed_count: finance ? db.joinPayments.filter((row) => row.status === 'confirmed').length : 0,
        confirmed_usd: finance
          ? db.joinPayments.filter((row) => row.status === 'confirmed').reduce((sum, row) => sum + row.amount_usd, 0)
          : 0,
        pending_count: finance
          ? db.joinPayments.filter((row) => ['initiated', 'proof_submitted', 'under_review'].includes(row.status)).length
          : 0,
        rejected_count: finance ? db.joinPayments.filter((row) => row.status === 'rejected').length : 0,
      },
      ads: {
        in_review: db.ads.filter((ad) => ['submitted', 'under_review'].includes(ad.status)).length,
        approved: db.ads.filter((ad) => ad.status === 'approved').length,
        active: db.ads.filter((ad) => ad.status === 'active').length,
        paused: db.ads.filter((ad) => ad.status === 'paused').length,
        rejected: db.ads.filter((ad) => ad.status === 'rejected').length,
      },
      distribution: {
        starts_24h: count('start'),
        completes_24h: count('complete'),
        abandons_24h: count('abandon'),
        complaints_24h: count('complaint'),
        starts_7d: db.distributions.filter((row) => row.event === 'start' && since(row, last7d)).length,
        avg_watched_seconds_24h: events24.length ? Math.round(watched / events24.length) : 0,
      },
      payouts: {
        verified: finance ? db.payoutAccounts.filter((row) => row.status === 'verified').length : 0,
        pending: finance ? db.payoutAccounts.filter((row) => ['submitted', 'under_review'].includes(row.status)).length : 0,
      },
    };
  }

  async adminFinanceSummary(): Promise<FinanceSummary> {
    const db = readDb();
    requireFinance(db);
    ensureSubscriptionRevenue(db);
    writeDb(db);
    const confirmed = db.joinPayments.filter((row) => row.status === 'confirmed');
    return {
      vaults: financeVaults(db),
      subscriptions: {
        confirmed_count: confirmed.length,
        confirmed_usd: confirmed.reduce((sum, row) => sum + row.amount_usd, 0),
      },
      stores: db.stores.map((store) => storeSummary(db, store)).sort((a, b) => a.store_name.localeCompare(b.store_name)),
      movements: financeMovements(db),
      obligations: [...db.obligations].sort((a, b) => b.created_at.localeCompare(a.created_at)),
    };
  }

  async adminPackageFinanceReport(from?: string, to?: string): Promise<PackageFinanceReport> {
    const db = readDb();
    requireFinance(db);
    const round2 = (value: number) => Math.round(value * 100) / 100;
    const fromDay = from || null;
    const toDay = to || null;
    if (fromDay && toDay && fromDay > toDay) {
      throw new ApiError('O início do período não pode ser posterior ao fim.', 'invalid_input');
    }

    const base = db.packagePurchases
      .filter((purchase) => purchase.status === 'confirmed')
      .map((purchase) => {
        const day = (purchase.reviewed_at ?? purchase.created_at).slice(0, 10);
        const offer = db.packageOffers.find(
          (row) => row.store_id === purchase.store_id && row.package_id === purchase.package_id,
        );
        const commission = round2((purchase.amount * (offer?.commission_pct ?? 0)) / 100);
        const platform = round2(purchase.amount - commission);
        const revenue = db.companyRevenues.find(
          (row) => row.source_type === 'package_purchase' && row.source_id === purchase.id,
        );
        const obligations = db.obligations.filter(
          (row) => row.source_type === 'package_purchase' && row.source_id === purchase.id,
        );
        const received = round2(
          obligations.filter((row) => row.status === 'paid').reduce((sum, row) => sum + row.amount, 0),
        );
        const pending = round2(
          obligations
            .filter((row) => ['pending', 'approved'].includes(row.status))
            .reduce((sum, row) => sum + row.amount, 0),
        );
        return {
          id: purchase.id,
          store_id: purchase.store_id,
          store_name: purchase.store_name,
          package_id: purchase.package_id,
          package_code: purchase.package_code,
          package_name: purchase.package_name,
          currency: purchase.currency,
          day,
          amount: purchase.amount,
          commission,
          platform,
          recognized: revenue?.amount ?? platform,
          received,
          pending,
          gross_usd: amountToUsd(db, purchase.amount, purchase.currency),
          commission_usd: amountToUsd(db, commission, purchase.currency),
          platform_usd: amountToUsd(db, platform, purchase.currency),
          recognized_usd: amountToUsd(db, revenue?.amount ?? platform, purchase.currency),
          received_usd: amountToUsd(db, received, purchase.currency),
          pending_usd: amountToUsd(db, pending, purchase.currency),
        };
      })
      .filter((row) => (!fromDay || row.day >= fromDay) && (!toDay || row.day <= toDay));

    const sum = (rows: typeof base, key: keyof (typeof base)[number]) =>
      round2(rows.reduce((total, row) => total + Number(row[key]), 0));

    function aggregate(rows: typeof base) {
      return {
        sales_count: rows.length,
        gross: sum(rows, 'amount'),
        commission: sum(rows, 'commission'),
        platform: sum(rows, 'platform'),
        recognized: sum(rows, 'recognized'),
        received: sum(rows, 'received'),
        pending: sum(rows, 'pending'),
        gross_usd: sum(rows, 'gross_usd'),
        revenue_usd: sum(rows, 'recognized_usd'),
        received_usd: sum(rows, 'received_usd'),
      };
    }

    const groupBy = <T extends { currency: string }>(rows: typeof base, key: (row: (typeof base)[number]) => T) => {
      const groups = new Map<string, typeof base>();
      for (const row of rows) {
        const group = key(row);
        const groupKey = JSON.stringify(group);
        const current = groups.get(groupKey) ?? [];
        current.push(row);
        groups.set(groupKey, current);
      }
      return [...groups.entries()].map(([groupKey, groupRows]) => ({
        ...(JSON.parse(groupKey) as T),
        ...aggregate(groupRows),
      }));
    };

    const byCurrency = [...new Set(base.map((row) => row.currency))]
      .sort()
      .map((currency) => ({
        currency,
        ...aggregate(base.filter((row) => row.currency === currency)),
      }));

    const byStore = groupBy(base, (row) => ({ store_id: row.store_id, store_name: row.store_name, currency: row.currency }))
      .sort((a, b) => a.store_name.localeCompare(b.store_name) || a.currency.localeCompare(b.currency));
    const byPackage = groupBy(base, (row) => ({
      package_id: row.package_id,
      package_code: row.package_code,
      package_name: row.package_name,
      currency: row.currency,
    })).sort((a, b) => a.package_name.localeCompare(b.package_name) || a.currency.localeCompare(b.currency));

    const byDay = [...new Set(base.map((row) => row.day))]
      .sort()
      .map((day) => {
        const rows = base.filter((row) => row.day === day);
        return {
          day,
          sales_count: rows.length,
          gross_usd: sum(rows, 'gross_usd'),
          revenue_usd: sum(rows, 'recognized_usd'),
          commission_usd: sum(rows, 'commission_usd'),
          received_usd: sum(rows, 'received_usd'),
        };
      });

    return {
      period: { from: fromDay, to: toDay },
      totals: {
        sales_count: base.length,
        gross_usd: sum(base, 'gross_usd'),
        commission_usd: sum(base, 'commission_usd'),
        revenue_recognized_usd: sum(base, 'recognized_usd'),
        revenue_received_usd: sum(base, 'received_usd'),
        pending_usd: sum(base, 'pending_usd'),
      },
      by_currency: byCurrency,
      by_store: byStore,
      by_package: byPackage,
      by_day: byDay,
    };
  }

  async adminStoreDeclarations(_status?: 'pending' | 'paid' | 'cancelled'): Promise<AdminStoreDeclaration[]> {
    const db = readDb();
    requireFinance(db);
    return [];
  }

  async adminPayStoreDeclaration(_id: string, _reference: string): Promise<void> {
    throw new ApiError('As declarações das lojas exigem o backend Supabase.', 'not_supported');
  }

  async adminFundStoreClients(
    _storeId: string,
    _amount: number,
    _currency: string,
    _reference: string,
  ): Promise<void> {
    throw new ApiError('O fundo de clientes exige o backend Supabase.', 'not_supported');
  }

  async adminStoreDebtNotice(storeId: string): Promise<StoreDebtNotice> {
    const db = readDb();
    requireFinance(db);
    const store = db.stores.find((row) => row.id === storeId);
    if (!store) throw new ApiError('Loja não encontrada.', 'not_found');
    const owner = db.profiles.find((row) => row.id === store.owner_id);
    const pending = db.obligations.filter(
      (row) => row.store_id === storeId && ['pending', 'approved'].includes(row.status),
    );
    const byCurrency = new Map<string, number>();
    for (const row of pending) {
      byCurrency.set(row.currency, (byCurrency.get(row.currency) ?? 0) + row.amount);
    }
    const [currency, amount] = [...byCurrency.entries()].sort((a, b) => b[1] - a[1])[0] ?? [DEFAULT_CURRENCY, 0];
    const overdue = pending.filter((row) => row.due_date && row.due_date < new Date().toISOString().slice(0, 10)).length;
    const phone = (owner?.phone ?? '').replace(/\D/g, '');
    const message = `Olá ${owner?.full_name || 'lojista'}, a loja ${store.name} tem ${amount.toFixed(2)} ${currency} em obrigações pendentes na TikTok CashPay (${overdue} em atraso). Regularize para evitar a suspensão.`;
    return {
      store_id: store.id,
      store_name: store.name,
      owner_name: owner?.full_name ?? '',
      phone: phone || null,
      amount,
      currency,
      overdue_count: overdue,
      message,
      whatsapp_url: phone ? `https://wa.me/${phone}?text=${encodeURIComponent(message)}` : null,
    };
  }

  async transferToReserve(amount: number, reason: string, currency = 'USD'): Promise<void> {
    const db = readDb();
    const admin = requireFinance(db);
    if (!Number.isFinite(amount) || amount <= 0) throw new ApiError('Indique um valor positivo.', 'invalid_input');
    if (!reason.trim()) throw new ApiError('Indique o motivo da transferência.', 'reason_required');
    const profit = db.financialAccounts.find((row) => row.code === 'platform_profit' && row.currency === currency);
    if (!profit || accountBalance(db, profit.id) < amount) {
      throw new ApiError('Saldo insuficiente no cofre de lucro.', 'insufficient_funds');
    }
    const transaction = postFinancialTransaction(db, {
      kind: 'reserve_transfer',
      referenceType: 'manual',
      referenceId: null,
      description: reason.trim(),
      currency,
      idempotencyKey: `reserve_transfer:${uid()}`,
      debitCode: 'payment_reserve',
      creditCode: 'platform_profit',
      amount,
      actorId: admin.id,
    });
    audit(db, admin.full_name, 'finance.reserve_transfer', 'financial_transactions', transaction?.id ?? null, reason.trim(), null, {
      amount,
      currency,
    });
    writeDb(db);
  }

  async createStoreObligation(payload: StoreObligationPayload): Promise<void> {
    const db = readDb();
    const admin = requireFinance(db);
    const store = db.stores.find((row) => row.id === payload.store_id);
    if (!store) throw new ApiError('Loja não encontrada.', 'not_found');
    if (!['user_payout', 'platform_fee', 'adjustment'].includes(payload.kind)) {
      throw new ApiError('Tipo de obrigação inválido.', 'invalid_input');
    }
    if (!Number.isFinite(payload.amount) || payload.amount <= 0) {
      throw new ApiError('Indique um valor positivo.', 'invalid_input');
    }
    if (payload.description.trim().length < 3) throw new ApiError('Descreva a obrigação.', 'invalid_input');
    const obligation: StoreFinancialObligation = {
      id: uid(),
      store_id: store.id,
      store_name: store.name,
      kind: payload.kind,
      amount: payload.amount,
      currency: payload.currency || DEFAULT_CURRENCY,
      status: 'pending',
      due_date: payload.due_date || null,
      description: payload.description.trim(),
      payment_reference: null,
      created_at: new Date().toISOString(),
      paid_at: null,
    };
    db.obligations.unshift(obligation);
    audit(
      db,
      admin.full_name,
      'finance.obligation_created',
      'store_financial_obligations',
      obligation.id,
      obligation.description,
      null,
      { store_id: store.id, kind: obligation.kind, amount: obligation.amount, currency: obligation.currency },
    );
    writeDb(db);
  }

  async setStoreObligationStatus(
    id: string,
    status: 'approved' | 'paid' | 'cancelled',
    reason: string,
  ): Promise<void> {
    const db = readDb();
    const admin = requireFinance(db);
    const obligation = db.obligations.find((row) => row.id === id);
    if (!obligation) throw new ApiError('Obrigação não encontrada.', 'not_found');
    if (!reason.trim()) throw new ApiError('Indique o motivo da alteração.', 'reason_required');
    if (status === 'approved' && obligation.status !== 'pending') {
      throw new ApiError('Só uma obrigação pendente pode ser aprovada.', 'invalid_state');
    }
    if (status === 'paid' && !['approved', 'paid'].includes(obligation.status)) {
      throw new ApiError('A obrigação tem de ser aprovada antes de ser paga.', 'invalid_state');
    }
    if (status === 'cancelled' && !['pending', 'approved'].includes(obligation.status)) {
      throw new ApiError('Só uma obrigação pendente ou aprovada pode ser cancelada.', 'invalid_state');
    }
    const before = { status: obligation.status };
    if (status === 'paid' && obligation.status !== 'paid' && obligation.kind === 'platform_fee') {
      postFinancialTransaction(db, {
        kind: 'obligation_paid',
        referenceType: 'store_financial_obligations',
        referenceId: obligation.id,
        description: 'Pagamento de taxa da plataforma',
        currency: obligation.currency,
        idempotencyKey: `obligation_paid:${obligation.id}`,
        debitCode: 'payment_reserve',
        creditCode: 'platform_profit',
        amount: obligation.amount,
        actorId: admin.id,
      });
    }
    obligation.status = status;
    obligation.paid_at = status === 'paid' ? new Date().toISOString() : obligation.paid_at;
    obligation.payment_reference = status === 'paid' ? reason.trim() : obligation.payment_reference;
    audit(
      db,
      admin.full_name,
      `finance.obligation_${status}`,
      'store_financial_obligations',
      id,
      reason.trim(),
      before,
      { status },
    );
    writeDb(db);
  }

  async storeFinance(storeId: string): Promise<StoreFinance> {
    const db = readDb();
    const user = requireUser(db);
    const store = db.stores.find((row) => row.id === storeId);
    if (!store) throw new ApiError('Loja não encontrada.', 'not_found');
    const finance = user.roles.some((role) => role === 'admin' || role === 'finance');
    if (!isOwner(db, user, storeId) && !finance) {
      throw new ApiError('Sem permissão para esta loja.', 'forbidden');
    }
    const payments = db.joinPayments
      .filter((row) => row.store_id === storeId)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((row) => ({
        id: row.id,
        amount_usd: row.amount_usd,
        currency: row.currency,
        reference: row.reference,
        paid_on: row.paid_on,
        status: row.status,
        period_start: row.period_start ?? null,
        period_end: row.period_end ?? null,
        created_at: row.created_at,
      }));
    const confirmed = payments.filter((row) => row.status === 'confirmed');
    const confirmedUsd = confirmed.reduce((sum, row) => sum + row.amount_usd, 0);
    return {
      store_id: store.id,
      store_name: store.name,
      status: store.status,
      sales: salesTotals(db, store.id),
      subscriptions: {
        confirmed_count: confirmed.length,
        confirmed_usd: confirmedUsd,
        payments,
      },
      revenue: {
        gross_usd: 0,
        subscription_usd: confirmedUsd,
        threshold_usd: confirmedUsd * 4.2,
        declaration_started_at: null,
        bonus_applied: false,
        ad_limit: store.ad_limit ?? 0,
        daily_start_cap: store.daily_start_cap ?? 0,
      },
      vaults: { store_id: store.id, vaults: [] },
      declarations: [],
      obligations: db.obligations
        .filter((row) => row.store_id === store.id)
        .sort((a, b) => b.created_at.localeCompare(a.created_at)),
    };
  }

  async storePayoutBeneficiaries(storeId: string): Promise<StorePayoutBeneficiary[]> {
    const db = readDb();
    const user = requireUser(db);
    if (!isOwner(db, user, storeId)) throw new ApiError('Sem permissão para esta loja.', 'forbidden');
    return db.obligations
      .filter((row) => row.store_id === storeId && row.kind === 'user_payout' && ['pending', 'approved'].includes(row.status))
      .map((row) => ({
        obligation_id: row.id,
        user_id: null,
        name: null,
        email: null,
        phone: null,
        country: null,
        kyc_status: null,
        iban: null,
        iban_holder: null,
        bank_name: null,
        amount: row.amount,
        currency: row.currency,
        status: row.status as StorePayoutBeneficiary['status'],
        due_date: row.due_date,
        description: row.description,
        affiliate_id: null,
        affiliate_name: null,
      }));
  }

  async storeMarkUserPaymentPaid(
    storeId: string,
    obligationId: string,
    reference: string,
    proof: File | string,
  ): Promise<void> {
    const db = readDb();
    const user = requireUser(db);
    if (!isOwner(db, user, storeId)) throw new ApiError('Sem permissão para esta loja.', 'forbidden');
    const obligation = db.obligations.find(
      (row) => row.id === obligationId && row.store_id === storeId && row.kind === 'user_payout',
    );
    if (!obligation) throw new ApiError('Pagamento não encontrado.', 'not_found');
    if (obligation.status === 'paid') return;
    if (!['pending', 'approved'].includes(obligation.status)) {
      throw new ApiError('Este pagamento já não pode ser marcado como pago.', 'invalid_state');
    }
    if (reference.trim().length < 3) throw new ApiError('Indique a referência do pagamento.', 'invalid_input');
    const proofName = (typeof proof === 'string' ? proof : proof.name).trim();
    if (!proofName) throw new ApiError('Anexe o comprovativo do pagamento.', 'invalid_input');
    obligation.status = 'paid';
    obligation.paid_at = new Date().toISOString();
    obligation.payment_reference = reference.trim();
    obligation.payment_proof_path = proofName;
    audit(db, user.full_name, 'finance.user_payment_paid', 'store_financial_obligations', obligation.id, reference.trim(), null, {
      status: 'paid',
      payment_reference: reference.trim(),
      payment_proof_path: proofName,
    });
    writeDb(db);
  }

  async storePaymentReports(storeId: string): Promise<StorePaymentReport[]> {
    const db = readDb();
    requireOwner(db, storeId);
    return db.paymentReports
      .filter((row) => row.store_id === storeId)
      .sort((a, b) => b.submitted_at.localeCompare(a.submitted_at));
  }

  async previewStorePaymentReport(
    storeId: string,
    periodStart: string,
    periodEnd: string,
  ): Promise<StorePaymentReportPreview> {
    const db = readDb();
    const { store } = requireOwner(db, storeId);
    return paymentReportPreview(db, store, periodStart, periodEnd);
  }

  async submitStorePaymentReport(
    storeId: string,
    periodStart: string,
    periodEnd: string,
    notes: string,
  ): Promise<StorePaymentReport> {
    if (notes.trim().length > 1000) throw new ApiError('A observação é demasiado longa.', 'invalid_input');
    const db = readDb();
    const { user, store } = requireOwner(db, storeId);
    const preview = paymentReportPreview(db, store, periodStart, periodEnd);
    if (preview.existing_report) throw new ApiError('Já existe um relatório para este período.', 'duplicate');
    if (!preview.can_submit || !preview.currency) {
      throw new ApiError('Não há pagamentos a utilizadores neste período.', 'invalid_input');
    }
    const report: StorePaymentReport = {
      id: uid(),
      store_id: store.id,
      store_name: store.name,
      country: store.country,
      period_start: periodStart,
      period_end: periodEnd,
      currency: preview.currency,
      total_due: preview.total_due,
      total_paid: preview.total_paid,
      shortfall: preview.shortfall,
      items_count: preview.items_count,
      status: 'submitted',
      notes: notes.trim(),
      submitted_at: new Date().toISOString(),
      reviewed_at: null,
      review_reason: null,
      items: preview.items,
    };
    db.paymentReports.unshift(report);
    audit(db, user.full_name, 'store.payment_report_submitted', 'store_payment_reports', report.id, report.notes, null, {
      store_id: store.id,
      period_start: periodStart,
      period_end: periodEnd,
      currency: report.currency,
      total_due: report.total_due,
      total_paid: report.total_paid,
    });
    writeDb(db);
    return report;
  }

  async adminStorePaymentReports(): Promise<AdminStorePaymentReport[]> {
    const db = readDb();
    requireFinance(db);
    return db.paymentReports
      .slice()
      .sort((a, b) => b.submitted_at.localeCompare(a.submitted_at))
      .map((row) => {
        const store = db.stores.find((item) => item.id === row.store_id);
        const compliance = storeComplianceFor(db, row.store_id);
        return {
          ...row,
          items: row.items ?? [],
          store_country: store?.country ?? row.country,
          submitted_by_name: row.submitted_by ? db.profiles.find((item) => item.id === row.submitted_by)?.full_name ?? null : null,
          compliance_status: compliance.status,
          compliance_reason: compliance.reason,
        };
      });
  }

  async reviewStorePaymentReport(
    id: string,
    decision: 'approved' | 'rejected',
    reason: string,
  ): Promise<void> {
    const db = readDb();
    const admin = requireFinance(db);
    const report = db.paymentReports.find((row) => row.id === id);
    if (!report) throw new ApiError('Relatório não encontrado.', 'not_found');
    if (report.status !== 'submitted') throw new ApiError('Este relatório já foi revisto.', 'invalid_state');
    if (reason.trim().length < 3) throw new ApiError('Indique o motivo da decisão.', 'invalid_input');
    report.status = decision;
    report.reviewed_at = new Date().toISOString();
    report.review_reason = reason.trim();
    const compliance = storeComplianceFor(db, report.store_id);
    if (decision === 'approved') {
      if (report.total_paid >= report.total_due) {
        setStoreCompliance(
          db,
          report.store_id,
          compliance.status === 'suspended' ? 'reinstated' : 'compliant',
          compliance.status === 'suspended' ? 'Relatório aprovado após suspensão.' : 'Relatório de pagamentos aprovado.',
          report.id,
          admin.full_name,
        );
      } else {
        setStoreCompliance(db, report.store_id, 'warning', 'Relatório aprovado com pagamento em falta.', report.id, admin.full_name);
      }
    } else if (compliance.status !== 'suspended') {
      setStoreCompliance(db, report.store_id, 'warning', 'Relatório de pagamentos rejeitado.', report.id, admin.full_name);
    }
    audit(db, admin.full_name, `store.payment_report_${decision}`, 'store_payment_reports', id, reason.trim(), null, {
      status: decision,
      total_due: report.total_due,
      total_paid: report.total_paid,
    });
    writeDb(db);
  }

  async reconcileStorePaymentReport(id: string, reason: string): Promise<PaymentCycleClosure> {
    const db = readDb();
    const admin = requireFinance(db);
    if (reason.trim().length < 3) throw new ApiError('Indique o motivo do fecho.', 'invalid_input');
    const report = db.paymentReports.find((row) => row.id === id);
    if (!report) throw new ApiError('Relatório não encontrado.', 'not_found');
    if (report.status !== 'approved') throw new ApiError('Só um relatório aprovado pode fechar o ciclo.', 'invalid_state');
    if (report.reconciled_at) throw new ApiError('Este ciclo já foi fechado.', 'duplicate');
    if (report.total_paid < report.total_due - 0.005) {
      throw new ApiError('Ainda existe valor em falta neste ciclo.', 'invalid_input');
    }
    const items = report.items ?? [];
    const itemsDue = items.reduce((sum, item) => sum + item.amount_due, 0);
    const itemsPaid = items.reduce((sum, item) => sum + item.amount_paid, 0);
    if (items.length !== report.items_count || Math.abs(itemsDue - report.total_due) > 0.01 || Math.abs(itemsPaid - report.total_paid) > 0.01) {
      throw new ApiError('Os totais do relatório não batem com os itens.', 'invalid_state');
    }
    for (const item of items) {
      const obligation = db.obligations.find((row) => row.id === item.obligation_id);
      if (!obligation || obligation.status !== 'paid' || Math.abs(obligation.amount - item.amount_due) > 0.01) {
        throw new ApiError('Existem obrigações por pagar ou com valor divergente.', 'invalid_state');
      }
    }
    const reserve = db.financialAccounts.find(
      (row) => row.code === 'payment_reserve' && row.currency === 'USD' && row.is_active,
    );
    const closure: PaymentCycleClosure = {
      id: uid(),
      report_id: report.id,
      store_id: report.store_id,
      period_start: report.period_start,
      period_end: report.period_end,
      currency: report.currency,
      total_due: report.total_due,
      total_paid: report.total_paid,
      items_count: items.length,
      reserve_balance_usd: reserve ? accountBalance(db, reserve.id) : 0,
      notes: reason.trim(),
      reconciled_by_name: admin.full_name,
      reconciled_at: new Date().toISOString(),
    };
    db.paymentClosures.unshift(closure);
    report.reconciled_at = closure.reconciled_at;
    report.reconciled_by_name = admin.full_name;
    audit(db, admin.full_name, 'store.payment_cycle_closed', 'store_payment_cycle_closures', closure.id, closure.notes, null, {
      report_id: report.id,
      store_id: report.store_id,
      total_due: report.total_due,
      total_paid: report.total_paid,
      items_count: items.length,
      reserve_balance_usd: closure.reserve_balance_usd,
    });
    writeDb(db);
    return closure;
  }

  async paymentCycleOverview(): Promise<PaymentCycleOverview> {
    const db = readDb();
    requireFinance(db);
    const reserve = db.financialAccounts.find(
      (row) => row.code === 'payment_reserve' && row.currency === 'USD' && row.is_active,
    );
    const today = new Date().toISOString().slice(0, 10);
    return {
      reserve_usd: reserve ? accountBalance(db, reserve.id) : 0,
      approved_reports: db.paymentReports.filter((row) => row.status === 'approved').length,
      closed_cycles: db.paymentClosures.length,
      open_cycles: db.paymentReports.filter((row) => row.status === 'approved' && !row.reconciled_at).length,
      pending_user_payouts: db.obligations.filter(
        (row) => row.kind === 'user_payout' && (row.status === 'pending' || row.status === 'approved'),
      ).length,
      overdue_user_payouts: db.obligations.filter(
        (row) => row.kind === 'user_payout'
          && (row.status === 'pending' || row.status === 'approved')
          && row.due_date !== null
          && row.due_date < today,
      ).length,
      pending_platform_fees: db.obligations.filter(
        (row) => row.kind === 'platform_fee' && (row.status === 'pending' || row.status === 'approved'),
      ).length,
    };
  }

  async storeCompliance(storeId: string): Promise<StoreCompliance> {
    const db = readDb();
    const user = requireUser(db);
    const staff = user.roles.some((role) => role === 'admin' || role === 'finance');
    if (!isOwner(db, user, storeId) && !staff) throw new ApiError('Sem permissão para esta loja.', 'forbidden');
    return storeComplianceFor(db, storeId);
  }

  async adminStoreCompliances(): Promise<AdminStoreCompliance[]> {
    const db = readDb();
    requireFinance(db);
    return db.stores
      .filter((store) => store.status === 'active')
      .map((store) => {
        const compliance = storeComplianceFor(db, store.id);
        return {
          store_id: store.id,
          store_name: store.name,
          store_country: store.country,
          status: compliance.status,
          reason: compliance.reason,
          updated_at: compliance.updated_at,
        };
      })
      .sort((a, b) => a.store_name.localeCompare(b.store_name));
  }

  async adminSetStoreCompliance(
    storeId: string,
    status: StoreComplianceStatus,
    reason: string,
  ): Promise<StoreCompliance> {
    const db = readDb();
    const admin = requireFinance(db);
    if (!db.stores.some((row) => row.id === storeId)) throw new ApiError('Loja não encontrada.', 'not_found');
    if (reason.trim().length < 3) throw new ApiError('Indique o motivo da conformidade.', 'invalid_input');
    setStoreCompliance(db, storeId, status, reason.trim(), null, admin.full_name);
    writeDb(db);
    return storeComplianceFor(db, storeId);
  }

  async adminRefreshStoreCompliance(): Promise<{ checked: number; marked_overdue: number; cleared: number }> {
    const db = readDb();
    const admin = requireFinance(db);
    let checked = 0;
    let markedOverdue = 0;
    let cleared = 0;
    const today = new Date().toISOString().slice(0, 10);
    for (const store of db.stores.filter((row) => row.status === 'active' && !row.is_house)) {
      checked += 1;
      const current = storeComplianceFor(db, store.id);
      if (current.status === 'suspended') continue;
      const overdue = db.obligations.some(
        (row) => row.store_id === store.id
          && row.kind === 'user_payout'
          && (row.status === 'pending' || row.status === 'approved')
          && row.due_date !== null
          && row.due_date < today,
      );
      if (overdue && current.status !== 'overdue') {
        setStoreCompliance(db, store.id, 'overdue', 'Existem pagamentos a utilizadores vencidos.', null, admin.full_name);
        markedOverdue += 1;
      } else if (!overdue && current.status === 'overdue') {
        setStoreCompliance(db, store.id, 'compliant', 'Sem pagamentos vencidos após regularização.', null, admin.full_name);
        cleared += 1;
      }
    }
    writeDb(db);
    return { checked, marked_overdue: markedOverdue, cleared };
  }

  async myAffiliate(): Promise<AffiliateSummary> {
    const db = readDb();
    const user = requireUser(db);
    const code = affiliateCodeFor(user.id);
    const referrals = db.profiles
      .filter((row) => row.referred_by === user.id)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((row) => ({
        id: row.id,
        name: row.full_name,
        email: row.email,
        created_at: row.created_at,
        status: 'active' as const,
      }));
    return {
      code,
      invite_url: `${publicUrl}/registar?ref=${code}`,
      max_referrals: 30,
      referral_count: referrals.length,
      remaining: Math.max(0, 30 - referrals.length),
      commission_pct: 5,
      commission_total: 0,
      commission_total_usd: 0,
      referrals,
      commissions: [],
    };
  }

  async publicExternalManager(slug: string): Promise<ExternalManagerPublic> {
    const db = readDb();
    const store = db.stores.find((row) => row.slug === slug && row.status === 'active');
    if (!store) return { available: false, reason: 'Link inválido ou loja inativa.' };
    if (!externalEligible(db, store)) {
      return { available: false, reason: 'O gestor ainda não tem um plano elegível.' };
    }
    const plan = externalPlan(db, store)!;
    const settings = db.externalSettings[store.id];
    if (!settings?.is_active || settings.price_amount <= 0) {
      return { available: false, reason: 'O gestor ainda não ativou o portal de publicidade.' };
    }
    if (activeSuspension(db, store.owner_id)) {
      return { available: false, reason: 'O gestor está temporariamente suspenso.' };
    }
    const methods = db.externalMethods
      .filter((row) => row.store_id === store.id && row.is_active !== false)
      .filter((row) => row.method !== 'redotpay' || plan.external_redotpay)
      .sort((a, b) => Number(b.is_default) - Number(a.is_default) || (a.created_at ?? '').localeCompare(b.created_at ?? ''));
    if (methods.length === 0) {
      return { available: false, reason: 'O gestor ainda não configurou um método de recebimento.' };
    }
    const owner = db.profiles.find((row) => row.id === store.owner_id);
    return {
      available: true,
      manager: {
        store_id: store.id,
        store_name: store.name,
        store_slug: store.slug,
        owner_name: owner?.full_name ?? '',
        country: store.country,
        plan_code: plan.code,
        plan_name: plan.name,
        limit: plan.external_ad_limit,
        redotpay: plan.external_redotpay,
      },
      settings,
      methods,
    };
  }

  async createExternalAdRequest(
    slug: string,
    payload: ExternalAdRequestPayload,
  ): Promise<ExternalAdRequestCreated> {
    const db = readDb();
    const store = db.stores.find((row) => row.slug === slug && row.status === 'active');
    if (!store) throw new ApiError('Link de publicidade inválido.', 'not_found');
    assertStoreCompliant(db, store.id);
    if (!externalEligible(db, store)) throw new ApiError('O gestor não tem um plano elegível.', 'forbidden');
    if (activeSuspension(db, store.owner_id)) {
      throw new ApiError('O gestor está temporariamente suspenso.', 'forbidden');
    }
    const plan = externalPlan(db, store)!;
    const settings = db.externalSettings[store.id];
    if (!settings?.is_active || settings.price_amount <= 0) {
      throw new ApiError('O portal de publicidade não está disponível.', 'unavailable');
    }
    if (
      !db.externalMethods.some(
        (row) =>
          row.store_id === store.id &&
          row.is_active !== false &&
          (row.method !== 'redotpay' || plan.external_redotpay),
      )
    ) {
      throw new ApiError('O gestor ainda não configurou um método de recebimento.', 'unavailable');
    }
    const used = db.externalRequests.filter(
      (row) => row.manager_store_id === store.id && row.status === 'submitted' && row.ad_status !== 'rejected',
    ).length;
    if (used >= plan.external_ad_limit) {
      throw new ApiError('O limite de anúncios externos deste plano foi atingido.', 'limit_reached');
    }
    const recentDrafts = db.externalRequests.filter(
      (row) =>
        row.manager_store_id === store.id &&
        row.status === 'draft' &&
        new Date(row.created_at).getTime() > Date.now() - 86_400_000,
    );
    if (recentDrafts.length >= Math.max(plan.external_ad_limit * 2, 10)) {
      throw new ApiError('O portal tem demasiados pedidos em aberto. Tente mais tarde.', 'rate_limited');
    }
    if (
      recentDrafts.filter((row) => row.contact_email === payload.contact_email.trim().toLowerCase()).length >= 3
    ) {
      throw new ApiError('Já existem demasiados pedidos em aberto para este email. Tente mais tarde.', 'rate_limited');
    }
    if (payload.company_name.trim().length < 2) throw new ApiError('Indique o nome da empresa.', 'invalid_input');
    if (payload.contact_name.trim().length < 2) throw new ApiError('Indique o nome do contacto.', 'invalid_input');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(payload.contact_email.trim())) {
      throw new ApiError('Indique um email de contacto válido.', 'invalid_input');
    }
    if (!/^https?:\/\//i.test(payload.video_url.trim())) {
      throw new ApiError('Indique um link de vídeo ou anúncio válido.', 'invalid_input');
    }
    if (payload.company_description.trim().length < 10) {
      throw new ApiError('Descreva a empresa com pelo menos 10 caracteres.', 'invalid_input');
    }
    if (payload.products_description.trim().length < 10) {
      throw new ApiError('Descreva os produtos ou serviços.', 'invalid_input');
    }
    if (payload.benefits.trim().length < 5) {
      throw new ApiError('Indique os benefícios da publicidade.', 'invalid_input');
    }
    if (payload.location.trim().length < 2) {
      throw new ApiError('Indique a localização da empresa.', 'invalid_input');
    }
    const now = new Date().toISOString();
    const token = uid();
    const request: ExternalAdRequest = {
      id: uid(),
      code: `EXT-${uid().replace(/-/g, '').slice(0, 10).toUpperCase()}`,
      public_token: token,
      manager_store_id: store.id,
      manager_id: store.owner_id,
      company_name: payload.company_name.trim(),
      contact_name: payload.contact_name.trim(),
      contact_email: payload.contact_email.trim().toLowerCase(),
      contact_phone: payload.contact_phone.trim(),
      video_url: payload.video_url.trim(),
      company_description: payload.company_description.trim(),
      products_description: payload.products_description.trim(),
      benefits: payload.benefits.trim(),
      location: payload.location.trim(),
      extra_info: payload.extra_info.trim(),
      amount: settings.price_amount,
      currency: settings.currency,
      status: 'draft',
      payment_status: 'pending',
      ad_status: 'pending',
      payment_reference: null,
      paid_on: null,
      proof_path: null,
      payment_declared_at: null,
      payment_confirm_due_at: null,
      review_due_at: null,
      manager_confirmed_at: null,
      manager_rejected_at: null,
      manager_rejection_reason: null,
      admin_rejection_reason: null,
      ad_id: null,
      created_at: now,
      overdue_payment: false,
      overdue_review: false,
      metrics: emptyMetrics(),
    };
    db.externalRequests.unshift(request);
    audit(db, 'sistema', 'external_ad.requested', 'external_ad_requests', request.id, request.company_name, null, {
      code: request.code,
      amount: request.amount,
      currency: request.currency,
    });
    writeDb(db);
    return {
      request_id: request.id,
      public_token: token,
      code: request.code,
      amount: request.amount,
      currency: request.currency,
      manager_name: store.name,
    };
  }

  async submitExternalAdPayment(
    requestId: string,
    publicToken: string,
    payload: ExternalAdPaymentPayload,
  ): Promise<void> {
    const db = readDb();
    const request = db.externalRequests.find(
      (row) => row.id === requestId && row.public_token === publicToken,
    );
    if (!request || request.status !== 'draft') {
      throw new ApiError('Pedido não encontrado ou já submetido.', 'not_found');
    }
    const store = db.stores.find((row) => row.id === request.manager_store_id);
    if (!store || !externalEligible(db, store)) {
      throw new ApiError('O gestor já não tem um plano elegível.', 'forbidden');
    }
    if (activeSuspension(db, store.owner_id)) {
      throw new ApiError('O gestor está temporariamente suspenso.', 'forbidden');
    }
    const method = db.externalMethods.find(
      (row) => row.id === payload.method_id && row.store_id === store.id && row.is_active !== false,
    );
    if (!method) throw new ApiError('Método de pagamento inválido.', 'invalid_input');
    const plan = externalPlan(db, store)!;
    if (method.method === 'redotpay' && !plan.external_redotpay) {
      throw new ApiError('RedotPay indisponível para este plano.', 'forbidden');
    }
    if (payload.reference.trim().length < 3) {
      throw new ApiError('Indique a referência do pagamento.', 'invalid_input');
    }
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(payload.paid_on) ||
      Number.isNaN(new Date(payload.paid_on).getTime()) ||
      new Date(payload.paid_on).getTime() > Date.now()
    ) {
      throw new ApiError('Indique uma data de pagamento válida.', 'invalid_input');
    }
    const used = db.externalRequests.filter(
      (row) =>
        row.manager_store_id === store.id &&
        row.status === 'submitted' &&
        row.ad_status !== 'rejected' &&
        row.id !== request.id,
    ).length;
    if (used >= plan.external_ad_limit) {
      throw new ApiError('O limite de anúncios externos deste plano foi atingido.', 'limit_reached');
    }
    const fileError = validateProofFile(payload.proof_file);
    if (fileError) throw new ApiError(fileError, 'invalid_input');

    const now = new Date();
    const adId = uid();
    const ad: Ad = {
      id: adId,
      store_id: store.id,
      store_name: store.name,
      store_slug: store.slug,
      title: request.company_name.slice(0, 120),
      description: request.products_description || request.company_description || 'Publicidade externa',
      video_url: request.video_url,
      category: 'Publicidade externa',
      price: 0,
      currency: request.currency,
      status: 'submitted',
      rejection_reason: null,
      created_at: now.toISOString(),
      submitted_at: now.toISOString(),
      approved_at: null,
      metrics: emptyMetrics(),
      is_external: true,
      external_company_name: request.company_name,
      external_request_id: request.id,
    };
    db.ads.unshift(ad);

    request.status = 'submitted';
    request.payment_status = 'declared';
    request.payment_reference = payload.reference.trim();
    request.paid_on = payload.paid_on;
    request.proof_path = `${request.id}/${publicToken}/${payload.proof_name}`;
    request.payment_declared_at = now.toISOString();
    request.payment_confirm_due_at = new Date(
      now.getTime() + db.validation.external_payment_confirm_hours * 3600_000,
    ).toISOString();
    request.review_due_at = new Date(
      now.getTime() + db.validation.external_ad_review_hours * 3600_000,
    ).toISOString();
    request.ad_id = adId;
    request.payment_method_id = method.id;

    audit(db, 'sistema', 'external_ad.payment_declared', 'external_ad_requests', request.id, request.company_name, null, {
      ad_id: adId,
      method: method.method,
      amount: request.amount,
      currency: request.currency,
    });
    writeDb(db);
  }

  async externalAdProofUrl(): Promise<string | null> {
    return null;
  }

  async myExternalAds(storeId: string): Promise<ExternalManagerData> {
    const db = readDb();
    const { store } = requireOwner(db, storeId);
    const plan = externalPlan(db, store);
    if (!plan || !externalEligible(db, store)) {
      return {
        available: false,
        reason: 'Este plano não inclui gestão de publicidade externa.',
        store,
        plan,
        settings: null,
        methods: [],
        requests: [],
        usage: { used: 0, limit: plan?.external_ad_limit ?? 0 },
        suspended: Boolean(activeSuspension(db, store.owner_id)),
        link_path: `/publicidade/${store.slug}`,
      };
    }
    const requests = db.externalRequests
      .filter((row) => row.manager_store_id === store.id)
      .map((row) => {
        const ad = row.ad_id ? db.ads.find((item) => item.id === row.ad_id) : undefined;
        return {
          ...row,
          metrics: ad?.metrics ?? emptyMetrics(),
          overdue_payment:
            row.payment_status === 'declared' &&
            Boolean(row.payment_confirm_due_at) &&
            new Date(row.payment_confirm_due_at!).getTime() < Date.now(),
          overdue_review:
            row.ad_status === 'pending' &&
            row.payment_status !== 'rejected' &&
            Boolean(row.review_due_at) &&
            new Date(row.review_due_at!).getTime() < Date.now(),
        };
      });
    return {
      available: true,
      store: withActiveAds(db, store),
      plan,
      settings: db.externalSettings[store.id] ?? null,
      methods: db.externalMethods
        .filter(
          (row) =>
            row.store_id === store.id &&
            row.is_active !== false &&
            (row.method !== 'redotpay' || plan.external_redotpay),
        )
        .sort((a, b) => Number(b.is_default) - Number(a.is_default) || (a.created_at ?? '').localeCompare(b.created_at ?? '')),
      requests,
      usage: {
        used: requests.filter((row) => row.status === 'submitted' && row.ad_status !== 'rejected').length,
        limit: plan.external_ad_limit,
      },
      suspended: Boolean(activeSuspension(db, store.owner_id)),
      link_path: `/publicidade/${store.slug}`,
    };
  }

  async importAdFromUrl(sourceUrl: string): Promise<AdImportResult> {
    if (!/^https?:\/\//i.test(sourceUrl.trim())) {
      throw new ApiError('Indique um URL http(s) válido.', 'invalid_input');
    }
    throw new ApiError('O importador IA está disponível apenas na versão online com Supabase.', 'not_supported');
  }

  async saveExternalManagerSettings(input: ExternalManagerSettingsInput): Promise<ExternalManagerSettings> {
    const db = readDb();
    const { user, store } = requireExternalManager(db, input.store_id);
    if (input.headline.trim().length < 3) {
      throw new ApiError('Indique um título com pelo menos 3 caracteres.', 'invalid_input');
    }
    if (input.is_active && input.description.trim().length < 10) {
      throw new ApiError('Descreva a oferta com pelo menos 10 caracteres.', 'invalid_input');
    }
    if (input.is_active && (!Number.isFinite(input.price_amount) || input.price_amount <= 0)) {
      throw new ApiError('Defina um preço superior a zero.', 'invalid_input');
    }
    if (input.currency.trim().length !== 3) throw new ApiError('Moeda inválida.', 'invalid_input');
    const now = new Date().toISOString();
    const settings: ExternalManagerSettings = {
      store_id: store.id,
      headline: input.headline.trim(),
      description: input.description.trim(),
      benefits: input.benefits.map((row) => row.trim()).filter(Boolean),
      price_amount: input.price_amount,
      currency: input.currency.trim().toUpperCase(),
      payment_instructions: input.payment_instructions.trim(),
      is_active: input.is_active,
      created_at: db.externalSettings[store.id]?.created_at ?? now,
      updated_at: now,
    };
    db.externalSettings[store.id] = settings;
    audit(
      db,
      user.full_name,
      'external_ad.settings_saved',
      'external_ad_manager_settings',
      store.id,
      settings.headline,
      null,
      settings as unknown as Record<string, unknown>,
    );
    writeDb(db);
    return settings;
  }

  async saveExternalPayoutMethod(input: ExternalPayoutMethodInput): Promise<ExternalPayoutMethod> {
    const db = readDb();
    const { user, store, plan } = requireExternalManager(db, input.store_id);
    if (!['bank_transfer', 'paypal', 'redotpay', 'visa'].includes(input.method)) {
      throw new ApiError('Método de recebimento inválido.', 'invalid_input');
    }
    if (input.method === 'redotpay' && !plan.external_redotpay) {
      throw new ApiError('RedotPay está disponível apenas no último plano.', 'forbidden');
    }
    if (
      input.method === 'bank_transfer' &&
      (!input.account_holder.trim() || !input.bank_name.trim() || !input.account_number.trim())
    ) {
      throw new ApiError('Preencha titular, banco e conta bancária.', 'invalid_input');
    }
    if (input.method === 'paypal' && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(input.account_number.trim())) {
      throw new ApiError('Indique um email PayPal válido.', 'invalid_input');
    }
    if (input.method === 'redotpay' && !input.account_number.trim()) {
      throw new ApiError('Indique o identificador RedotPay.', 'invalid_input');
    }
    if (input.method === 'visa' && (!input.account_holder.trim() || !input.account_number.trim())) {
      throw new ApiError('Indique o titular e o identificador Visa Direct.', 'invalid_input');
    }
    if (input.currency.trim().length !== 3) {
      throw new ApiError('Moeda inválida.', 'invalid_input');
    }
    const existing = input.id
      ? db.externalMethods.find((row) => row.id === input.id && row.store_id === store.id)
      : undefined;
    if (input.id && !existing) throw new ApiError('Método de recebimento não encontrado.', 'not_found');
    if (input.is_default) {
      for (const row of db.externalMethods) {
        if (row.store_id === store.id) row.is_default = false;
      }
    }
    const now = new Date().toISOString();
    const labels: Record<ExternalPayoutMethod['method'], string> = {
      bank_transfer: 'Transferência bancária',
      paypal: 'PayPal',
      redotpay: 'RedotPay',
      visa: 'Visa Direct',
    };
    const method: ExternalPayoutMethod = {
      id: existing?.id ?? uid(),
      store_id: store.id,
      method: input.method,
      label: input.label.trim() || labels[input.method],
      account_holder: input.account_holder.trim(),
      account_number: input.account_number.trim(),
      bank_name: input.bank_name.trim(),
      country: input.country.trim(),
      currency: input.currency.trim().toUpperCase() || 'USD',
      details: {},
      is_default: input.is_default,
      is_active: true,
      created_at: existing?.created_at ?? now,
      updated_at: now,
    };
    if (existing) Object.assign(existing, method);
    else db.externalMethods.push(method);
    audit(
      db,
      user.full_name,
      'external_ad.payout_method_saved',
      'external_payout_methods',
      method.id,
      method.label,
      null,
      method as unknown as Record<string, unknown>,
    );
    writeDb(db);
    return method;
  }

  async deleteExternalPayoutMethod(id: string): Promise<void> {
    const db = readDb();
    const method = db.externalMethods.find((row) => row.id === id);
    if (!method || !method.store_id) throw new ApiError('Método não encontrado.', 'not_found');
    const { user } = requireOwner(db, method.store_id);
    db.externalMethods = db.externalMethods.filter((row) => row.id !== id);
    audit(
      db,
      user.full_name,
      'external_ad.payout_method_deleted',
      'external_payout_methods',
      id,
      method.label,
      method as unknown as Record<string, unknown>,
      null,
    );
    writeDb(db);
  }

  async managerReviewExternalPayment(
    requestId: string,
    decision: 'confirmed' | 'rejected',
    reason: string,
  ): Promise<void> {
    const db = readDb();
    const request = db.externalRequests.find((row) => row.id === requestId);
    if (!request || !request.manager_store_id) throw new ApiError('Pedido não encontrado.', 'not_found');
    const { user } = requireOwner(db, request.manager_store_id);
    if (request.payment_status !== 'declared') {
      throw new ApiError('O pagamento não está pendente de confirmação.', 'invalid_input');
    }
    if (decision === 'confirmed' && !request.proof_path) {
      throw new ApiError('O comprovativo não foi encontrado.', 'invalid_input');
    }
    if (decision === 'rejected' && reason.trim().length < 3) {
      throw new ApiError('Indique o motivo da rejeição.', 'reason_required');
    }
    const now = new Date().toISOString();
    if (decision === 'confirmed') {
      request.payment_status = 'confirmed';
      request.manager_confirmed_at = now;
      request.manager_rejection_reason = null;
    } else {
      request.payment_status = 'rejected';
      request.ad_status = 'rejected';
      request.manager_rejected_at = now;
      request.manager_rejection_reason = reason.trim();
      if (request.ad_id) {
        const ad = db.ads.find((row) => row.id === request.ad_id);
        if (ad) {
          ad.status = 'paused';
          ad.rejection_reason = `Pagamento externo rejeitado pelo gestor: ${reason.trim()}`;
        }
      }
    }
    audit(
      db,
      user.full_name,
      `external_ad.payment_${decision}`,
      'external_ad_requests',
      request.id,
      reason.trim() || 'Pagamento externo confirmado.',
      { payment_status: 'declared' },
      { payment_status: decision },
    );
    writeDb(db);
  }

  async adminExternalAds(): Promise<AdminExternalAds> {
    const db = readDb();
    requireStaff(db);
    const requests = db.externalRequests.map((row) => {
      const store = db.stores.find((item) => item.id === row.manager_store_id);
      const owner = db.profiles.find((item) => item.id === store?.owner_id);
      const ad = row.ad_id ? db.ads.find((item) => item.id === row.ad_id) : undefined;
      const method = row.payment_method_id
        ? db.externalMethods.find((item) => item.id === row.payment_method_id)
        : undefined;
      return {
        ...row,
        metrics: ad?.metrics ?? emptyMetrics(),
        overdue_payment:
          row.payment_status === 'declared' &&
          Boolean(row.payment_confirm_due_at) &&
          new Date(row.payment_confirm_due_at!).getTime() < Date.now(),
        overdue_review:
          row.ad_status === 'pending' &&
          row.payment_status !== 'rejected' &&
          Boolean(row.review_due_at) &&
          new Date(row.review_due_at!).getTime() < Date.now(),
        manager: store
          ? {
              store_id: store.id,
              store_name: store.name,
              store_slug: store.slug,
              owner_id: store.owner_id,
              owner_name: owner?.full_name ?? '',
              owner_email: owner?.email ?? '',
              owner_phone: owner?.phone ?? null,
              country: store.country,
              plan_code: store.plan_code ?? '',
            }
          : undefined,
        payment_method: method
          ? {
              method: method.method,
              label: method.label,
              account_holder: method.account_holder,
              account_number: method.account_number,
              bank_name: method.bank_name,
              currency: method.currency,
            }
          : null,
      };
    });
    return {
      settings: db.validation,
      plans: db.plans
        .slice()
        .sort((a, b) => a.price_usd - b.price_usd)
        .map((plan) => ({
          code: plan.code,
          name: plan.name,
          price_usd: plan.price_usd,
          is_active: plan.is_active,
          external_ad_limit: plan.external_ad_limit,
          external_redotpay: plan.external_redotpay,
        })),
      requests,
      suspensions: db.suspensions,
      store_requests_overdue: db.joinPayments.filter(
        (row) =>
          ['proof_submitted', 'under_review'].includes(row.status) &&
          Boolean(row.review_due_at) &&
          new Date(row.review_due_at!).getTime() < Date.now(),
      ).length,
    };
  }

  async adminReviewExternalAd(
    requestId: string,
    decision: 'approved' | 'rejected',
    reason: string,
  ): Promise<void> {
    const db = readDb();
    const admin = requireModerate(db);
    const request = db.externalRequests.find((row) => row.id === requestId);
    if (!request || !request.ad_id) throw new ApiError('Pedido ou anúncio não encontrado.', 'not_found');
    if (request.payment_status === 'rejected') {
      throw new ApiError('O pagamento foi rejeitado pelo gestor.', 'invalid_input');
    }
    if (!['declared', 'confirmed'].includes(request.payment_status)) {
      throw new ApiError('O pagamento ainda não foi declarado.', 'invalid_input');
    }
    if (decision === 'approved' && !request.proof_path) {
      throw new ApiError('O comprovativo não foi encontrado.', 'invalid_input');
    }
    const ad = db.ads.find((row) => row.id === request.ad_id);
    if (!ad || !['submitted', 'under_review'].includes(ad.status)) {
      throw new ApiError('O anúncio não está em revisão.', 'invalid_input');
    }
    if (reason.trim().length < 3) throw new ApiError('Indique o motivo da decisão.', 'reason_required');
    const before = { status: ad.status, ad_status: request.ad_status };
    ad.status = decision === 'approved' ? 'active' : 'rejected';
    ad.rejection_reason = decision === 'approved' ? null : reason.trim();
    if (decision === 'approved') ad.approved_at = new Date().toISOString();
    request.ad_status = decision === 'approved' ? 'approved' : 'rejected';
    request.admin_reviewed_at = new Date().toISOString();
    request.admin_rejection_reason = decision === 'rejected' ? reason.trim() : null;
    db.reviews.unshift({
      id: uid(),
      ad_id: ad.id,
      ad_title: ad.title,
      reviewer_name: admin.full_name,
      decision,
      reason: reason.trim(),
      created_at: new Date().toISOString(),
    });
    audit(db, admin.full_name, `external_ad.${decision}`, 'external_ad_requests', requestId, reason.trim(), before, {
      status: ad.status,
      ad_status: request.ad_status,
    });
    writeDb(db);
  }

  async adminSaveExternalPlanLimits(code: string, limit: number, redotpay: boolean): Promise<void> {
    const db = readDb();
    const admin = requireAdminRole(db);
    if (!Number.isInteger(limit) || limit < 0 || limit > 1000) {
      throw new ApiError('Limite inválido.', 'invalid_input');
    }
    const plan = db.plans.find((row) => row.code === code.toLowerCase());
    if (!plan) throw new ApiError('Plano não encontrado.', 'not_found');
    const before = {
      external_ad_limit: plan.external_ad_limit,
      external_redotpay: plan.external_redotpay,
    };
    plan.external_ad_limit = limit;
    plan.external_redotpay = redotpay;
    plan.updated_at = new Date().toISOString();
    audit(db, admin.full_name, 'external_ad.plan_limits', 'subscription_plans', null, plan.code, before, {
      external_ad_limit: limit,
      external_redotpay: redotpay,
    });
    writeDb(db);
  }

  async adminValidationSettings(): Promise<ValidationSettings> {
    const db = readDb();
    requireStaff(db);
    return db.validation;
  }

  async adminSaveValidationSettings(input: ValidationSettings): Promise<ValidationSettings> {
    const db = readDb();
    const admin = requireAdminRole(db);
    const values = [
      input.store_request_hours,
      input.external_ad_review_hours,
      input.external_payment_confirm_hours,
    ];
    if (values.some((value) => !Number.isInteger(value) || value < 1 || value > 720)) {
      throw new ApiError('Prazo inválido.', 'invalid_input');
    }
    if (
      !Number.isInteger(input.external_payment_suspension_days) ||
      input.external_payment_suspension_days < 1 ||
      input.external_payment_suspension_days > 90
    ) {
      throw new ApiError('Duração de suspensão inválida.', 'invalid_input');
    }
    const before = { ...db.validation };
    db.validation = { ...input };
    audit(
      db,
      admin.full_name,
      'external_ad.validation_settings',
      'platform_settings',
      null,
      'Prazos de validação atualizados',
      before,
      db.validation as unknown as Record<string, unknown>,
    );
    writeDb(db);
    return db.validation;
  }

  async adminSuspendUser(userId: string, days: number, reason: string): Promise<void> {
    const db = readDb();
    const admin = requireAdminRole(db);
    if (!Number.isInteger(days) || days < 1 || days > 90) {
      throw new ApiError('Duração inválida.', 'invalid_input');
    }
    if (reason.trim().length < 3) throw new ApiError('Indique o motivo da suspensão.', 'reason_required');
    const profile = db.profiles.find((row) => row.id === userId);
    if (!profile) throw new ApiError('Utilizador não encontrado.', 'not_found');
    const now = new Date();
    const suspension: UserSuspension = {
      id: uid(),
      user_id: userId,
      user_name: profile.full_name,
      user_email: profile.email,
      reason: reason.trim(),
      starts_at: now.toISOString(),
      ends_at: new Date(now.getTime() + days * 86400_000).toISOString(),
      status: 'active',
    };
    db.suspensions.unshift(suspension);
    audit(
      db,
      admin.full_name,
      'external_ad.user_suspended',
      'user_suspensions',
      suspension.id,
      reason.trim(),
      null,
      suspension as unknown as Record<string, unknown>,
    );
    writeDb(db);
  }

  async adminLiftSuspension(id: string): Promise<void> {
    const db = readDb();
    const admin = requireAdminRole(db);
    const suspension = db.suspensions.find((row) => row.id === id && row.status === 'active');
    if (!suspension) throw new ApiError('Suspensão não encontrada ou já levantada.', 'not_found');
    suspension.status = 'lifted';
    audit(
      db,
      admin.full_name,
      'external_ad.suspension_lifted',
      'user_suspensions',
      id,
      'Suspensão levantada',
      { status: 'active' },
      { status: 'lifted' },
    );
    writeDb(db);
  }

  async companyProfile(): Promise<CompanyProfile> {
    return readDb().companyProfile;
  }

  async companyPartners(): Promise<CompanyPartner[]> {
    return readDb().companyPartners
      .filter((row) => row.is_active)
      .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name));
  }

  async adminCompanyProfile(): Promise<CompanyProfile> {
    const db = readDb();
    requireStaff(db);
    return db.companyProfile;
  }

  async adminSaveCompanyProfile(
    input: Omit<CompanyProfile, 'id' | 'updated_at'>,
  ): Promise<CompanyProfile> {
    const db = readDb();
    const admin = requireFinance(db);
    const row: CompanyProfile = { ...input, id: 1, updated_at: new Date().toISOString() };
    db.companyProfile = row;
    audit(db, admin.full_name, 'company.profile_updated', 'company_profile', null, null, null, { ...input });
    writeDb(db);
    return row;
  }

  async adminCompanyPartners(): Promise<CompanyPartner[]> {
    const db = readDb();
    requireStaff(db);
    return [...db.companyPartners].sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name));
  }

  async adminSaveCompanyPartner(
    input: Omit<CompanyPartner, 'id' | 'created_at' | 'updated_at'> & { id?: string },
  ): Promise<CompanyPartner> {
    const db = readDb();
    const admin = requireFinance(db);
    const now = new Date().toISOString();
    const existing = input.id ? db.companyPartners.find((row) => row.id === input.id) : undefined;
    const row: CompanyPartner = {
      ...input,
      id: existing?.id ?? input.id ?? uid(),
      created_at: existing?.created_at ?? now,
      updated_at: now,
    };
    if (existing) {
      Object.assign(existing, row);
    } else {
      db.companyPartners.push(row);
    }
    audit(db, admin.full_name, 'company.partner_saved', 'company_partners', row.id, null, null, { ...row });
    writeDb(db);
    return row;
  }

  async adminDeleteCompanyPartner(id: string): Promise<void> {
    const db = readDb();
    const admin = requireFinance(db);
    db.companyPartners = db.companyPartners.filter((row) => row.id !== id);
    audit(db, admin.full_name, 'company.partner_deleted', 'company_partners', id, null, null, null);
    writeDb(db);
  }

  async myWallet(): Promise<UserWallet> {
    const db = readDb();
    const user = requireUser(db);
    const profile = db.profiles.find((row) => row.id === user.id)!;
    const settings = db.financeSettings;
    return {
      currency: profile.currency,
      limit_usd: settings.withdrawal_limit_usd,
      fee_pct: settings.withdrawal_fee_pct,
      sla_hours: settings.withdrawal_sla_hours,
      units_per_usd: unitsPerUsd(db, profile.currency),
      can_request: !user.isStaff,
      balance: walletBalance(db, profile),
      earnings: db.earnings
        .filter((row) => row.user_id === profile.id)
        .map((row) => ({
          ...row,
          store_name: row.store_id ? db.stores.find((store) => store.id === row.store_id)?.name ?? null : null,
        }))
        .sort((a, b) => b.created_at.localeCompare(a.created_at)),
      withdrawals: db.withdrawals
        .filter((row) => row.user_id === profile.id)
        .sort((a, b) => b.requested_at.localeCompare(a.requested_at)),
    };
  }

  async myPoints(): Promise<PointSummary> {
    const db = readDb();
    const user = requireUser(db);
    const profile = db.profiles.find((row) => row.id === user.id)!;
    return {
      currency: profile.currency,
      balance: { pending: 0, available: 0, locked: 0, consumed: 0 },
      threshold: 10000,
      base_amount: 2000,
      affiliate_bonus: 0,
      qualified_affiliates: 0,
      min_affiliates: 10,
      can_request: false,
      kyc_status: profile.kyc_status ?? 'pending',
      cooldown_days: 30,
      last_request: null,
    };
  }

  async myPointLedger(_limit = 50): Promise<PointLedgerEntry[]> {
    return [];
  }

  async requestPointBonus(_method: string, _details: string): Promise<PointBonusResult> {
    throw new ApiError('O bónus de pontos está disponível apenas no ambiente real.', 'not_available');
  }

  async viewerPackages(): Promise<ViewerPackage[]> {
    return [];
  }

  async myViewerPackage(): Promise<ViewerPackageState> {
    return { active: false, purchase: null, package: null, pending_purchase: null, feed_enabled: false };
  }

  async purchaseViewerPackage(
    _packageId: string,
    _reference: string,
    _paidOn: string,
    _proofName: string,
    _proofFile: File,
  ): Promise<ViewerPackagePurchase> {
    throw new ApiError('A compra de pacotes de espectador está disponível apenas no ambiente real.', 'not_available');
  }

  async myPaidFeedSummary(): Promise<PaidFeedSummary> {
    return {
      viewer_package: await this.myViewerPackage(),
      statements: [],
      earnings: [],
    };
  }

  async nextPaidAd(_viewerRef: string): Promise<AdSession | null> {
    return null;
  }

  async adminViewerPackages(): Promise<ViewerPackage[]> {
    return [];
  }

  async adminViewerPackagePurchases(): Promise<ViewerPackageAdminPurchase[]> {
    return [];
  }

  async adminSaveViewerPackage(_input: ViewerPackageInput): Promise<ViewerPackage> {
    throw new ApiError('O catálogo do feed pago está disponível apenas no ambiente real.', 'not_available');
  }

  async adminReviewViewerPackagePurchase(
    _id: string,
    _decision: 'active' | 'rejected',
    _reason: string,
  ): Promise<ViewerPackagePurchase> {
    throw new ApiError('A revisão do feed pago está disponível apenas no ambiente real.', 'not_available');
  }

  async adminPaidFeedSettings(): Promise<PaidFeedSettings> {
    return {
      paid_feed_enabled: false,
      paid_feed_reward_per_view_aoa: 0,
      paid_feed_daily_limit: 10,
    };
  }

  async adminSavePaidFeedSettings(_input: PaidFeedSettings): Promise<PaidFeedSettings> {
    throw new ApiError('A configuração do feed pago está disponível apenas no ambiente real.', 'not_available');
  }

  async requestWithdrawal(amount: number, method: string, details: string): Promise<void> {
    const db = readDb();
    const user = requireUser(db);
    const profile = db.profiles.find((row) => row.id === user.id)!;
    if (user.isStaff) {
      throw new ApiError('Contas de administração e financeiro não podem pedir levantamento.', 'forbidden');
    }
    amount = Math.round(amount * 100) / 100;
    if (!Number.isFinite(amount) || amount <= 0) throw new ApiError('Indique um valor positivo.', 'invalid_input');
    if (method.trim().length < 3 || method.trim().length > 80) throw new ApiError('Indique um método de pagamento válido.', 'invalid_input');
    if (details.trim().length < 5 || details.trim().length > 240) throw new ApiError('Indique dados de pagamento válidos.', 'invalid_input');
    if (db.withdrawals.some((row) => row.user_id === profile.id && ['requested', 'under_review', 'approved'].includes(row.status))) {
      throw new ApiError('Já existe um levantamento em processamento.', 'invalid_state');
    }
    const amountUsd = amountToUsd(db, amount, profile.currency);
    if (amountUsd > db.financeSettings.withdrawal_limit_usd) {
      throw new ApiError(`O limite por levantamento é de ${db.financeSettings.withdrawal_limit_usd} USD.`, 'limit_exceeded');
    }
    if (amount > walletBalance(db, profile).available) {
      throw new ApiError('Saldo disponível insuficiente.', 'insufficient_funds');
    }
    const flags = suspicionFlags(db, profile);
    const suspicion = flags.length > 0;
    const now = new Date();
    const withdrawal: DemoWithdrawal = {
      id: uid(),
      user_id: profile.id,
      amount,
      currency: profile.currency,
      amount_usd: amountUsd,
      fee_amount: 0,
      status: 'requested',
      payout_method: method.trim(),
      payout_details: details.trim(),
      requested_at: now.toISOString(),
      due_at: new Date(now.getTime() + db.financeSettings.withdrawal_sla_hours * 3600_000).toISOString(),
      paid_at: null,
      payment_reference: null,
      decision_reason: null,
      suspicion,
      suspicion_notes: suspicion ? flags.join('; ') : null,
    };
    db.withdrawals.unshift(withdrawal);
    audit(db, profile.full_name, 'wallet.withdrawal_requested', 'user_withdrawals', withdrawal.id, 'Pedido de levantamento', null, {
      amount,
      currency: profile.currency,
      amount_usd: amountUsd,
    });
    writeDb(db);
  }

  async adminWalletOverview(): Promise<AdminWalletOverview> {
    const db = readDb();
    requireFinance(db);
    const totals = { liability_usd: 0, pending_withdrawals_usd: 0, paid_withdrawals_usd: 0, company_revenue_usd: 0, purchases_usd: 0 };
    for (const profile of db.profiles) {
      const balance = walletBalance(db, profile);
      totals.liability_usd += (balance.approved - balance.paid) / unitsPerUsd(db, profile.currency);
    }
    totals.pending_withdrawals_usd = db.withdrawals
      .filter((row) => ['requested', 'under_review', 'approved'].includes(row.status))
      .reduce((sum, row) => sum + row.amount_usd, 0);
    totals.paid_withdrawals_usd = db.withdrawals
      .filter((row) => row.status === 'paid')
      .reduce((sum, row) => sum + row.amount_usd, 0);
    totals.company_revenue_usd = db.companyRevenues.reduce((sum, row) => sum + row.amount_usd, 0);
    totals.purchases_usd = db.purchases
      .filter((row) => row.status === 'confirmed')
      .reduce((sum, row) => sum + row.amount_usd, 0);
    return {
      settings: db.financeSettings,
      rates: db.currencyRates,
      users: db.profiles.map((profile) => walletUser(db, profile)).sort((a, b) => a.full_name.localeCompare(b.full_name)),
      withdrawals: db.withdrawals.map((row) => adminWithdrawal(db, row)).sort((a, b) => b.requested_at.localeCompare(a.requested_at)),
      revenues: db.companyRevenues,
      purchases: db.purchases,
      totals,
    };
  }

  async reviewWithdrawal(
    id: string,
    status: 'under_review' | 'approved' | 'rejected',
    reason: string,
  ): Promise<void> {
    const db = readDb();
    const admin = requireFinance(db);
    const withdrawal = db.withdrawals.find((row) => row.id === id);
    if (!withdrawal) throw new ApiError('Levantamento não encontrado.', 'not_found');
    if (reason.trim().length < 3) throw new ApiError('Indique o motivo da decisão.', 'reason_required');
    if (['paid', 'rejected', 'cancelled'].includes(withdrawal.status)) {
      throw new ApiError('Este levantamento já está fechado.', 'invalid_state');
    }
    if (status === 'under_review' && withdrawal.status !== 'requested') {
      throw new ApiError('Só um pedido novo pode entrar em análise.', 'invalid_state');
    }
    if (status === 'approved' && !['requested', 'under_review'].includes(withdrawal.status)) {
      throw new ApiError('O pedido tem de estar em análise para ser aprovado.', 'invalid_state');
    }
    const before = { status: withdrawal.status };
    withdrawal.status = status;
    withdrawal.decision_reason = reason.trim();
    audit(db, admin.full_name, `wallet.withdrawal_${status}`, 'user_withdrawals', id, reason.trim(), before, { status });
    writeDb(db);
  }

  async payWithdrawal(id: string, reference: string, reason: string): Promise<void> {
    const db = readDb();
    const admin = requireFinance(db);
    const withdrawal = db.withdrawals.find((row) => row.id === id);
    if (!withdrawal) throw new ApiError('Levantamento não encontrado.', 'not_found');
    if (withdrawal.status !== 'approved') throw new ApiError('O levantamento tem de ser aprovado antes do pagamento.', 'invalid_state');
    if (reference.trim().length < 3) throw new ApiError('Indique a referência do pagamento.', 'invalid_input');
    if (reason.trim().length < 3) throw new ApiError('Indique o motivo/observação.', 'invalid_input');
    const profile = db.profiles.find((row) => row.id === withdrawal.user_id);
    if (!profile) throw new ApiError('Utilizador não encontrado.', 'not_found');
    if (profile.currency !== withdrawal.currency) {
      throw new ApiError('A moeda do utilizador mudou desde o pedido. Reveja o levantamento.', 'invalid_state');
    }
    const balance = walletBalance(db, profile);
    if (balance.approved - balance.paid < withdrawal.amount) {
      throw new ApiError('O saldo aprovado do utilizador não cobre este levantamento.', 'insufficient_funds');
    }
    const reserve = db.financialAccounts.find(
      (row) => row.code === 'payment_reserve' && row.currency === withdrawal.currency && row.is_active,
    );
    if (!reserve || accountBalance(db, reserve.id) < withdrawal.amount) {
      throw new ApiError('Reserva insuficiente para pagar este levantamento.', 'insufficient_funds');
    }
    postFinancialTransaction(db, {
      kind: 'withdrawal_paid',
      referenceType: 'user_withdrawals',
      referenceId: withdrawal.id,
      description: 'Levantamento de utilizador pago',
      currency: withdrawal.currency,
      idempotencyKey: `withdrawal:${withdrawal.id}:paid`,
      debitCode: 'user_wallet_liability',
      creditCode: 'payment_reserve',
      amount: withdrawal.amount,
      actorId: admin.id,
    });
    const before = { status: withdrawal.status };
    withdrawal.status = 'paid';
    withdrawal.paid_at = new Date().toISOString();
    withdrawal.payment_reference = reference.trim();
    withdrawal.decision_reason = reason.trim();
    audit(db, admin.full_name, 'wallet.withdrawal_paid', 'user_withdrawals', id, reason.trim(), before, {
      status: 'paid',
      reference: reference.trim(),
    });
    writeDb(db);
  }

  async declareUserEarning(userId: string, amount: number, currency: string, description: string): Promise<void> {
    const db = readDb();
    const admin = requireFinance(db);
    const profile = db.profiles.find((row) => row.id === userId);
    if (!profile) throw new ApiError('Utilizador não encontrado.', 'not_found');
    if (!Number.isFinite(amount) || amount <= 0) throw new ApiError('Indique um valor positivo.', 'invalid_input');
    if (description.trim().length < 3) throw new ApiError('Descreva a origem do valor.', 'invalid_input');
    const normalized = (currency || profile.currency).toUpperCase();
    if (normalized !== profile.currency) throw new ApiError(`A moeda do utilizador é ${profile.currency}.`, 'invalid_input');
    const earning: DemoEarning = {
      id: uid(),
      user_id: profile.id,
      amount,
      currency: normalized,
      status: 'approved',
      source_type: 'manual',
      description: description.trim(),
      created_at: new Date().toISOString(),
    };
    db.earnings.unshift(earning);
    postFinancialTransaction(db, {
      kind: 'user_earning',
      referenceType: 'user_earnings',
      referenceId: earning.id,
      description: earning.description,
      currency: normalized,
      idempotencyKey: `user_earning:${earning.id}:liability`,
      debitCode: 'platform_expense',
      creditCode: 'user_wallet_liability',
      amount,
      actorId: admin.id,
    });
    audit(db, admin.full_name, 'wallet.earning_declared', 'user_earnings', earning.id, earning.description, null, {
      user_id: profile.id,
      amount,
      currency: normalized,
    });
    writeDb(db);
  }

  async rewardSettings(): Promise<RewardSettings> {
    const db = readDb();
    requireFinance(db);
    return {
      auto_reward_enabled: db.financeSettings.auto_reward_enabled,
      reward_per_complete_usd: db.financeSettings.reward_per_complete_usd,
      store_charge_per_complete_usd: db.financeSettings.store_charge_per_complete_usd,
      store_obligation_due_days: db.financeSettings.store_obligation_due_days,
    };
  }

  async updateRewardSettings(input: RewardSettings): Promise<void> {
    const db = readDb();
    const admin = requireFinance(db);
    if (!Number.isFinite(input.reward_per_complete_usd) || input.reward_per_complete_usd < 0) {
      throw new ApiError('A recompensa não pode ser negativa.', 'invalid_input');
    }
    if (!Number.isFinite(input.store_charge_per_complete_usd) || input.store_charge_per_complete_usd < 0) {
      throw new ApiError('A cobrança à loja não pode ser negativa.', 'invalid_input');
    }
    if (
      !Number.isInteger(input.store_obligation_due_days) ||
      input.store_obligation_due_days < 1 ||
      input.store_obligation_due_days > 90
    ) {
      throw new ApiError('O prazo da obrigação deve estar entre 1 e 90 dias.', 'invalid_input');
    }
    db.financeSettings = {
      ...db.financeSettings,
      auto_reward_enabled: input.auto_reward_enabled,
      reward_per_complete_usd: input.reward_per_complete_usd,
      store_charge_per_complete_usd: input.store_charge_per_complete_usd,
      store_obligation_due_days: input.store_obligation_due_days,
    };
    audit(db, admin.full_name, 'wallet.reward_settings', 'finance_settings', null, 'Configuração de remuneração atualizada', null, {
      ...input,
    });
    writeDb(db);
  }

  async packageMarginPolicy(): Promise<boolean> {
    const db = readDb();
    requireFinance(db);
    return db.financeSettings.package_margin_enforced !== false;
  }

  async setPackageMarginPolicy(enforced: boolean): Promise<void> {
    const db = readDb();
    const admin = requireFinance(db);
    if (typeof enforced !== 'boolean') {
      throw new ApiError('Indique se a proteção de margem fica ativa.', 'invalid_input');
    }
    const before = db.financeSettings.package_margin_enforced ?? true;
    db.financeSettings.package_margin_enforced = enforced;
    audit(db, admin.full_name, 'finance.package_margin_policy', 'finance_settings', null,
      'Política de margem dos pacotes', { package_margin_enforced: before },
      { package_margin_enforced: enforced });
    writeDb(db);
  }

  async companyModelSettings(): Promise<CompanyModelSettings> {
    const db = readDb();
    requireFinance(db);
    const s = db.financeSettings;
    return {
      company_model_enabled: s.company_model_enabled ?? true,
      company_vault_tax_pct: s.company_vault_tax_pct ?? 20,
      company_vault_participants_pct: s.company_vault_participants_pct ?? 60,
      company_vault_profit_pct: s.company_vault_profit_pct ?? 20,
      store_partner_commission_pct: s.store_partner_commission_pct ?? 10,
      task_share_reward_usd: s.task_share_reward_usd ?? 0.12,
      task_publish_reward_usd: s.task_publish_reward_usd ?? 0.15,
      free_entry_enabled: s.free_entry_enabled ?? true,
      weekly_cycle_days: s.weekly_cycle_days ?? 7,
      monthly_cycle_days: s.monthly_cycle_days ?? 30,
      declaration_fee_stages: s.declaration_fee_stages ?? [15, 10, 5],
    };
  }

  async updateCompanyModelSettings(input: CompanyModelSettings): Promise<void> {
    const db = readDb();
    const admin = requireFinance(db);
    const total = input.company_vault_tax_pct + input.company_vault_participants_pct + input.company_vault_profit_pct;
    if (Math.round(total * 100) !== 10000) {
      throw new ApiError('Os três cofres da empresa têm de somar 100%.', 'invalid_input');
    }
    if (input.store_partner_commission_pct < 0 || input.store_partner_commission_pct > 100) {
      throw new ApiError('A comissão do parceiro deve estar entre 0% e 100%.', 'invalid_input');
    }
    if (input.task_share_reward_usd < 0 || input.task_publish_reward_usd < 0) {
      throw new ApiError('As recompensas não podem ser negativas.', 'invalid_input');
    }
    if (input.weekly_cycle_days < 1 || input.monthly_cycle_days < 1) {
      throw new ApiError('Os ciclos têm de ser positivos.', 'invalid_input');
    }
    db.financeSettings = {
      ...db.financeSettings,
      company_model_enabled: input.company_model_enabled,
      company_vault_tax_pct: input.company_vault_tax_pct,
      company_vault_participants_pct: input.company_vault_participants_pct,
      company_vault_profit_pct: input.company_vault_profit_pct,
      store_partner_commission_pct: input.store_partner_commission_pct,
      task_share_reward_usd: input.task_share_reward_usd,
      task_publish_reward_usd: input.task_publish_reward_usd,
      free_entry_enabled: input.free_entry_enabled,
      weekly_cycle_days: input.weekly_cycle_days,
      monthly_cycle_days: input.monthly_cycle_days,
      declaration_fee_stages: input.declaration_fee_stages,
    };
    audit(db, admin.full_name, 'finance.company_model', 'finance_settings', null, 'Modelo empresa/cofres atualizado', null, { ...input });
    writeDb(db);
  }

  async companyVaultSummary(): Promise<CompanyVaultBalance[]> {
    const db = readDb();
    requireFinance(db);
    const kinds: Record<string, CompanyVaultBalance['kind']> = {
      company_tax: 'tax',
      company_participants: 'participants',
      company_profit: 'profit',
    };
    const rows = db.financialAccounts
      .filter((account) => account.is_active && kinds[account.code])
      .map((account) => ({
        kind: kinds[account.code]!,
        currency: account.currency,
        balance: accountBalance(db, account.id),
      }))
      .filter((row) => Math.abs(row.balance) > 0.005)
      .sort((a, b) => a.currency.localeCompare(b.currency) || a.kind.localeCompare(b.kind));
    if (rows.length > 0) return rows;
    return (['tax', 'participants', 'profit'] as const).map((kind) => ({
      kind,
      currency: 'USD',
      balance: 0,
    }));
  }

  async companyPaymentAccount(country: string): Promise<PayoutAccount | null> {
    const db = readDb();
    const bank = db.bankAccounts.find((row) => row.status === 'active' && row.country === country)
      ?? db.bankAccounts.find((row) => row.status === 'active');
    if (!bank) return null;
    return {
      id: bank.id,
      store_id: '',
      bank_name: bank.bank_name,
      account_holder: bank.account_holder,
      country: bank.country,
      currency: bank.currency,
      account_number: bank.account_number,
      status: 'verified',
      review_reason: null,
      updated_at: bank.created_at,
    };
  }

  async submitAdTaskProof(
    adId: string,
    taskType: AdTaskType,
    proofName: string,
    proofFile: File,
    note: string,
  ): Promise<AdTaskSubmission> {
    const db = readDb();
    const user = requireUser(db);
    const ad = db.ads.find((row) => row.id === adId);
    if (!ad || ad.status !== 'active') throw new ApiError('Anúncio indisponível.', 'invalid_input');
    if ((ad.task_type ?? 'view') !== taskType) throw new ApiError('Tipo de tarefa inválido.', 'invalid_input');
    if (taskType === 'view') throw new ApiError('A visualização é registada pelo player.', 'invalid_input');
    if (!proofFile) throw new ApiError('Anexe a prova.', 'invalid_input');
    const reward = ad.task_reward_usd
      ?? (taskType === 'share' ? db.financeSettings.task_share_reward_usd : db.financeSettings.task_publish_reward_usd)
      ?? 0;
    const row: AdTaskSubmission = {
      id: uid(),
      ad_id: ad.id,
      ad_title: ad.title,
      user_id: user.id,
      user_name: user.full_name,
      task_type: taskType,
      proof_path: `demo/${user.id}/${proofName}`,
      note: note.trim(),
      reward_usd: reward,
      status: 'submitted',
      review_reason: null,
      created_at: new Date().toISOString(),
      reviewed_at: null,
    };
    db.taskSubmissions.unshift(row);
    audit(db, user.full_name, 'task.proof_submitted', 'ad_task_submissions', row.id, note.trim(), null, { ad_id: ad.id, task_type: taskType });
    writeDb(db);
    return row;
  }

  async adminTaskSubmissions(): Promise<AdTaskSubmission[]> {
    const db = readDb();
    requireFinance(db);
    return [...db.taskSubmissions].sort((a, b) => b.created_at.localeCompare(a.created_at));
  }

  async reviewAdTaskSubmission(id: string, decision: 'approved' | 'rejected', reason: string): Promise<void> {
    const db = readDb();
    const admin = requireFinance(db);
    const row = db.taskSubmissions.find((item) => item.id === id);
    if (!row) throw new ApiError('Submissão não encontrada.', 'not_found');
    if (row.status !== 'submitted') throw new ApiError('Submissão já decidida.', 'invalid_status');
    if (decision === 'rejected' && reason.trim().length < 3) throw new ApiError('Indique o motivo.', 'invalid_input');
    row.status = decision;
    row.review_reason = decision === 'rejected' ? reason.trim() : null;
    row.reviewed_at = new Date().toISOString();
    if (decision === 'approved') {
      const profile = db.profiles.find((item) => item.id === row.user_id);
      const currency = profile?.currency ?? 'AOA';
      const amount = Math.round(row.reward_usd * unitsPerUsd(db, currency) * 100) / 100;
      db.earnings.unshift({
        id: uid(),
        user_id: row.user_id,
        amount,
        currency,
        status: 'approved',
        description: `Tarefa ${row.task_type}: ${row.ad_title}`,
        source_type: 'ad_task',
        source_id: row.id,
        created_at: new Date().toISOString(),
      });
    }
    audit(db, admin.full_name, `task.proof_${decision}`, 'ad_task_submissions', row.id, reason.trim(), null, { ad_id: row.ad_id });
    writeDb(db);
  }

  async recordCompanyRevenue(
    companyName: string,
    amount: number,
    currency: string,
    reference: string,
    notes: string,
  ): Promise<void> {
    const db = readDb();
    const admin = requireFinance(db);
    if (companyName.trim().length < 2) throw new ApiError('Indique a empresa.', 'invalid_input');
    if (!Number.isFinite(amount) || amount <= 0) throw new ApiError('Indique um valor positivo.', 'invalid_input');
    const normalized = (currency || 'USD').toUpperCase();
    const amountUsd = amountToUsd(db, amount, normalized);
    const revenue: CompanyRevenue = {
      id: uid(),
      company_name: companyName.trim(),
      amount,
      currency: normalized,
      amount_usd: amountUsd,
      reference: reference.trim(),
      received_on: new Date().toISOString().slice(0, 10),
      notes: notes.trim(),
      created_at: new Date().toISOString(),
    };
    db.companyRevenues.unshift(revenue);
    postCompanySplit(db, {
      amount,
      currency: normalized,
      referenceType: 'company_revenues',
      referenceId: revenue.id,
      description: `Receita de empresa: ${revenue.company_name}`,
      idempotencyKey: `company_revenue:${revenue.id}`,
      actorId: admin.id,
    });
    audit(db, admin.full_name, 'wallet.company_revenue', 'company_revenues', revenue.id, revenue.company_name, null, {
      amount,
      currency: normalized,
      amount_usd: amountUsd,
    });
    writeDb(db);
  }

  async recordPurchase(
    buyerId: string,
    kind: 'ad' | 'subscription',
    amount: number,
    currency: string,
    reference: string,
    notes: string,
  ): Promise<void> {
    const db = readDb();
    const admin = requireFinance(db);
    const buyer = db.profiles.find((row) => row.id === buyerId);
    if (!buyer) throw new ApiError('Comprador não encontrado.', 'not_found');
    if (!['ad', 'subscription'].includes(kind)) throw new ApiError('Tipo de compra inválido.', 'invalid_input');
    if (!Number.isFinite(amount) || amount <= 0) throw new ApiError('Indique um valor positivo.', 'invalid_input');
    const normalized = (currency || 'USD').toUpperCase();
    const purchase: PlatformPurchase = {
      id: uid(),
      buyer_id: buyer.id,
      buyer_name: buyer.full_name,
      buyer_email: buyer.email,
      kind,
      amount,
      currency: normalized,
      amount_usd: amountToUsd(db, amount, normalized),
      status: 'confirmed',
      reference: reference.trim(),
      notes: notes.trim(),
      created_at: new Date().toISOString(),
    };
    db.purchases.unshift(purchase);
    postFinancialTransaction(db, {
      kind: 'purchase_confirmed',
      referenceType: 'platform_purchases',
      referenceId: purchase.id,
      description: kind === 'ad' ? 'Compra de anúncio' : 'Compra de assinatura',
      currency: normalized,
      idempotencyKey: `purchase:${purchase.id}:profit`,
      debitCode: 'platform_profit',
      creditCode: 'platform_revenue',
      amount,
      actorId: admin.id,
    });
    audit(db, admin.full_name, 'wallet.purchase_confirmed', 'platform_purchases', purchase.id, kind === 'ad' ? 'Compra de anúncio' : 'Compra de assinatura', null, {
      buyer_id: buyer.id,
      amount,
      currency: normalized,
    });
    writeDb(db);
  }

  async setCurrencyRate(currency: string, unitsPerUsd: number): Promise<void> {
    const db = readDb();
    const admin = requireFinance(db);
    const normalized = currency.trim().toUpperCase();
    if (!normalized) throw new ApiError('Indique a moeda.', 'invalid_input');
    if (!Number.isFinite(unitsPerUsd) || unitsPerUsd <= 0) throw new ApiError('A taxa tem de ser positiva.', 'invalid_input');
    const existing = db.currencyRates.find((row) => row.currency === normalized);
    if (existing) existing.units_per_usd = unitsPerUsd;
    else db.currencyRates.push({ currency: normalized, units_per_usd: unitsPerUsd });
    audit(db, admin.full_name, 'wallet.currency_rate', 'currency_rates', null, 'Taxa de câmbio atualizada', null, {
      currency: normalized,
      units_per_usd: unitsPerUsd,
    });
    writeDb(db);
  }

  async updateFinanceSettings(limitUsd: number, feePct: number, slaHours: number): Promise<void> {
    const db = readDb();
    const admin = requireFinance(db);
    if (!Number.isFinite(limitUsd) || limitUsd <= 0) throw new ApiError('O limite tem de ser positivo.', 'invalid_input');
    if (!Number.isFinite(feePct) || feePct < 0 || feePct > 100) throw new ApiError('A taxa tem de estar entre 0 e 100.', 'invalid_input');
    if (!Number.isFinite(slaHours) || slaHours < 1 || slaHours > 720) throw new ApiError('O prazo tem de estar entre 1 e 720 horas.', 'invalid_input');
    db.financeSettings = {
      ...db.financeSettings,
      withdrawal_limit_usd: limitUsd,
      withdrawal_fee_pct: feePct,
      withdrawal_sla_hours: slaHours,
    };
    audit(db, admin.full_name, 'wallet.finance_settings', 'finance_settings', null, 'Configuração de levantamentos atualizada', null, {
      limit_usd: limitUsd,
      fee_pct: feePct,
      sla_hours: slaHours,
    });
    writeDb(db);
  }

  async myAds(): Promise<Ad[]> {
    const db = readDb();
    const user = requireUser(db);
    return db.ads
      .filter((ad) => db.stores.some((store) => store.id === ad.store_id && store.owner_id === user.id))
      .map((ad) => hydrateAd(db, ad))
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  }

  async nextAd(viewerRef: string): Promise<AdSession | null> {
    const db = readDb();
    const rules = db.rules;
    const today = new Date().toDateString();
    const startsToday = db.distributions.filter(
      (row) => row.event === 'start' && new Date(row.created_at).toDateString() === today,
    );
    const storeForAd = (adId: string) => {
      const ad = db.ads.find((item) => item.id === adId);
      return db.stores.find((store) => store.id === ad?.store_id);
    };
    const startsForStore = (storeId: string) =>
      startsToday.filter((row) => storeForAd(row.ad_id)?.id === storeId).length;
    const totalToday = startsToday.length;
    const houseToday = startsToday.filter((row) => storeForAd(row.ad_id)?.is_house).length;
    const preferHouse = totalToday === 0 || (houseToday * 100) / totalToday < rules.house_share_pct;

    const activeStores = new Map(
      db.stores
        .filter((store) => store.status === 'active' && isSubscriptionActive(store))
        .filter((store) => startsForStore(store.id) < (store.daily_start_cap ?? 50))
        .map((store) => [store.id, store]),
    );

    const available = db.ads
      .filter((ad) => ad.status === 'active' && activeStores.has(ad.store_id))
      .map((ad) => ({ ad, store: activeStores.get(ad.store_id)! }));

    const packageByAd = new Map<string, PackagePurchase>();
    const now = Date.now();
    for (const purchase of db.packagePurchases) {
      if (
        !purchase.ad_id ||
        purchase.status !== 'confirmed' ||
        purchase.views_remaining <= 0 ||
        !purchase.starts_at ||
        !purchase.expires_at ||
        new Date(purchase.starts_at).getTime() > now ||
        new Date(purchase.expires_at).getTime() <= now
      ) {
        continue;
      }
      if (purchase.views_daily > 0) {
        const usedToday = db.distributions.filter(
          (row) =>
            row.package_purchase_id === purchase.id &&
            row.event === 'start' &&
            new Date(row.created_at).toDateString() === today,
        ).length;
        if (usedToday >= purchase.views_daily) continue;
      }
      if (!packageByAd.has(purchase.ad_id)) packageByAd.set(purchase.ad_id, purchase);
    }

    const packageAvailable = available.filter((item) => packageByAd.has(item.ad.id));
    const externalAvailable = available.filter((item) => item.ad.is_external);
    const preferred = available.filter((item) => Boolean(item.store.is_house) === preferHouse);
    const pool =
      packageAvailable.length > 0
        ? packageAvailable
        : externalAvailable.length > 0
          ? externalAvailable
          : preferred.length > 0
            ? preferred
            : available;

    const candidates = pool.map(({ ad }) => {
      const served = db.distributions.filter((d) => d.ad_id === ad.id && d.viewer_ref === viewerRef && d.event === 'start');
      const last = served[0]?.created_at ?? null;
      return {
        ad: hydrateAd(db, ad),
        storeImpressions: db.ads
          .filter((x) => x.store_id === ad.store_id)
          .reduce((sum, x) => sum + x.metrics.impressions, 0),
        lastServedAt: last ? new Date(last).getTime() : null,
      };
    });

    const servedInLastHour = new Map<string, number[]>();
    for (const row of db.distributions) {
      if (row.viewer_ref !== viewerRef || row.event !== 'start') continue;
      const list = servedInLastHour.get(row.ad_id) ?? [];
      list.push(new Date(row.created_at).getTime());
      servedInLastHour.set(row.ad_id, list);
    }
    const result = selectNextAd(candidates, rules, {
      viewerRef,
      now: Date.now(),
      servedInLastHour,
      totalServedLastHour: 0,
    });
    if (!result.ad) return null;
    const ad = db.ads.find((a) => a.id === result.ad!.id)!;
    ad.metrics.impressions += 1;
    ad.metrics.starts += 1;
    const packagePurchase = packageByAd.get(ad.id);
    if (packagePurchase) {
      packagePurchase.views_remaining = Math.max(0, packagePurchase.views_remaining - 1);
      packagePurchase.updated_at = new Date().toISOString();
    }
    const token = uid();
    db.distributions.unshift({
      id: uid(),
      ad_id: ad.id,
      ad_title: ad.title,
      store_name: ad.store_name,
      event: 'start',
      watched_seconds: 0,
      viewer_ref: viewerRef,
      package_purchase_id: packagePurchase?.id ?? null,
      session_token: token,
      closed_at: null,
      created_at: new Date().toISOString(),
    });
    writeDb(db);
    const hydrated = hydrateAd(db, ad);
    return {
      ad: hydrated,
      token,
      task_type: hydrated.task_type ?? 'view',
      reward_usd: hydrated.task_reward_usd
        ?? (hydrated.task_type === 'share'
          ? db.financeSettings.task_share_reward_usd
          : hydrated.task_type === 'publish'
            ? db.financeSettings.task_publish_reward_usd
            : db.financeSettings.reward_per_complete_usd),
    };
  }

  async recordAdEvent(
    adId: string,
    event: DistributionEvent,
    watchedSeconds: number,
    viewerRef: string,
    token: string,
  ): Promise<void> {
    const db = readDb();
    const ad = db.ads.find((a) => a.id === adId);
    if (!ad) throw new ApiError('Anúncio não encontrado.', 'not_found');
    if (event === 'start') throw new ApiError('O início é emitido por next_ad.', 'invalid_input');
    if (!token) throw new ApiError('Token de distribuição obrigatório.', 'invalid_input');

    const start = db.distributions.find(
      (row) =>
        row.session_token === token &&
        row.ad_id === adId &&
        row.viewer_ref === viewerRef &&
        row.event === 'start',
    );
    if (!start) throw new ApiError('Sessão de distribuição inválida.', 'invalid_input');
    if (start.closed_at) throw new ApiError('Sessão de distribuição já concluída.', 'invalid_state');
    if (Date.now() - new Date(start.created_at).getTime() > 2 * 3600_000) {
      throw new ApiError('Sessão de distribuição expirada.', 'invalid_state');
    }

    const distribution: DistributionEventRow = {
      id: uid(),
      ad_id: adId,
      ad_title: ad.title,
      store_name: ad.store_name,
      event,
      watched_seconds: Math.max(0, Math.round(watchedSeconds)),
      viewer_ref: viewerRef,
      session_token: token,
      closed_at: null,
      created_at: new Date().toISOString(),
    };
    db.distributions.unshift(distribution);
    if (['complete', 'abandon', 'complaint'].includes(event)) {
      start.closed_at = new Date().toISOString();
    }
    if (event === 'complete') {
      ad.metrics.completions += 1;
      settleCompletedDistribution(db, distribution);
    }
    if (event === 'abandon') ad.metrics.abandonments += 1;
    if (event === 'complaint') ad.metrics.complaints += 1;
    const totalWatched =
      ad.metrics.avg_watched_seconds * Math.max(1, ad.metrics.starts - 1) + Math.max(0, watchedSeconds);
    ad.metrics.avg_watched_seconds = Math.round(totalWatched / Math.max(1, ad.metrics.starts));
    writeDb(db);
  }

  async adMetrics(adId: string): Promise<AdMetrics> {
    const db = readDb();
    const ad = db.ads.find((a) => a.id === adId);
    return ad?.metrics ?? emptyMetrics();
  }

  async myReviews(storeId: string): Promise<AdReview[]> {
    const db = readDb();
    requireOwner(db, storeId);
    const adIds = new Set(db.ads.filter((a) => a.store_id === storeId).map((a) => a.id));
    return db.reviews.filter((r) => adIds.has(r.ad_id));
  }
}
