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
  FinanceSummary,
  PackageFinanceReport,
  JoinPayment,
  PlatformBankAccount,
  PayoutAccount,
  RewardSettings,
  Role,
  Sale,
  SessionUser,
  StaffMember,
  Store,
  StoreDashboard,
  StoreDebtNotice,
  StoreFinance,
  StoreMetrics,
  StorePackageOffer,
  PackagePurchase,
  SubscriptionPlan,
  AdPackage,
  FinancialObligationKind,
  FinancialObligationStatus,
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
  StorePaymentReportPreview,
  AdminStorePaymentReport,
  StoreCompliance,
  AdminStoreCompliance,
  PaymentCycleClosure,
  PaymentCycleOverview,
  StoreComplianceStatus,
  CurrencyRate,
  PublicPlatformTerms,
  OfficialAppSettings,
  ExternalManagerPublic,
  ExternalAdRequestCreated,
  ExternalManagerData,
  ExternalManagerSettings,
  ExternalPayoutMethod,
  AdminExternalAds,
  AdImportResult,
  ValidationSettings,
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
  CommunityType,
  StoreCommunity,
  StoreCommunityAdminRow,
  StoreCoupon,
  StoreCouponRedemption,
  StoreCouponValidation,
  ParticipationPlan,
  ParticipationStoreOffer,
  StoreVaultSummary,
  StoreVaultSettings,
  ParticipationSummary,
  ParticipationPurchase,
  AdminParticipationRow,
  DeclarationSettings,
  DeclarationRecord,
  CommunitySettings,
} from '../types';

export interface StoreFilters {
  query?: string;
  category?: string;
  country?: string;
  store?: string;
}

export interface AdFilters extends StoreFilters {
  storeId?: string;
  onlyActive?: boolean;
}

export interface NewStoreInput {
  name: string;
  description: string;
  country: string;
  plan_code?: string;
  community_type?: CommunityType | null;
  community_url?: string | null;
  community_name?: string | null;
  community_members?: number | null;
  community_authorized?: boolean;
  coupon_code?: string | null;
}

export interface StoreCouponPayload {
  id?: string;
  code: string;
  description: string;
  max_uses: number;
  starts_at: string | null;
  ends_at: string | null;
  is_active: boolean;
}

export interface JoinProofPayload {
  reference: string;
  paid_on: string;
  proof_name: string;
  proof_file?: File | null;
  bank_account_id: string | null;
}

export interface ParticipationPlanPayload {
  id?: string;
  code: string;
  name: string;
  description: string;
  price_usd: number;
  participation_pct: number;
  declaration_threshold_pct: number;
  declaration_fee_pct: number;
  declaration_bonus_pct: number;
  ad_limit: number;
  daily_start_cap: number;
  duration_days: number;
  terms_version: string;
  is_active: boolean;
  sort_order: number;
}

export interface ParticipationPurchasePayload {
  plan_id: string;
  reference: string;
  paid_on: string;
  proof_name: string;
  proof_file?: File | null;
}

export interface StoreParticipationPurchasePayload {
  offer_id: string;
  reference: string;
  paid_on: string;
  proof_name: string;
  proof_file?: File | null;
}

export interface StoreParticipationOfferPayload {
  store_id: string;
  plan_id: string;
  resale_amount: number;
  currency: string;
  commission_pct: number;
  is_active: boolean;
}

export interface DeclarationPayload {
  purchase_id: string;
  period_start: string;
  period_end: string;
  reference: string;
  paid_on: string;
  proof_name: string;
  proof_file?: File | null;
}

export interface AdPayload {
  title: string;
  description: string;
  video_url: string;
  category: string;
  price: number;
  currency: string;
  task_type?: AdTaskType;
  task_reward_usd?: number | null;
}

export interface PayoutPayload {
  bank_name: string;
  account_holder: string;
  country: string;
  currency: string;
  account_number: string;
}

export interface SalePayload {
  ad_id: string | null;
  buyer_name: string;
  buyer_contact: string;
  amount: number;
  currency: string;
  note: string;
}

export interface BankAccountPayload {
  id?: string;
  country: string;
  bank_name: string;
  account_holder: string;
  currency: string;
  account_number: string;
  instructions: string;
  is_preferred: boolean;
  method: 'iban' | 'multicaixa';
  label: string;
}

export interface SignUpProfile {
  currency?: string;
  iban?: string;
  bank_name?: string;
  iban_holder?: string;
  referral_code?: string;
  terms_accepted: boolean;
  age_confirmed: boolean;
  terms_version: string;
}

export interface StoreObligationPayload {
  store_id: string;
  kind: FinancialObligationKind;
  amount: number;
  currency: string;
  due_date: string;
  description: string;
}

export interface ExternalAdRequestPayload {
  company_name: string;
  contact_name: string;
  contact_email: string;
  contact_phone: string;
  video_url: string;
  company_description: string;
  products_description: string;
  benefits: string;
  location: string;
  extra_info: string;
}

export interface ExternalAdPaymentPayload {
  method_id: string;
  reference: string;
  paid_on: string;
  proof_name: string;
  proof_file: File;
}

export interface ExternalManagerSettingsInput {
  store_id: string;
  headline: string;
  description: string;
  benefits: string[];
  price_amount: number;
  currency: string;
  payment_instructions: string;
  is_active: boolean;
}

export interface ExternalPayoutMethodInput {
  id?: string;
  store_id: string;
  method: ExternalPayoutMethod['method'];
  label: string;
  account_holder: string;
  account_number: string;
  bank_name: string;
  country: string;
  currency: string;
  is_default: boolean;
}

export interface PlanPayload {
  code: string;
  name: string;
  description: string;
  price_usd: number;
  period_months: number;
  daily_start_cap: number;
  ad_limit: number;
  retention_pct: number;
  priority: number;
  max_stores: number;
  features: string[];
  is_active: boolean;
  is_featured: boolean;
}

export interface PackagePayload {
  id?: string;
  code: string;
  name: string;
  description: string;
  price_amount: number;
  currency: string;
  total_views: number;
  daily_views: number;
  duration_days: number;
  reward_per_view_usd: number;
  is_active: boolean;
  sort_order: number;
  price_assistant?: boolean;
}

export interface StorePackageOfferPayload {
  store_id: string;
  package_id: string;
  resale_amount: number;
  currency: string;
  commission_pct: number;
  is_active: boolean;
}

export interface PackagePurchasePayload {
  store_id: string;
  package_id: string;
  reference: string;
  paid_on: string;
  proof_name: string;
  proof_file?: File | null;
  ad_id: string;
}

export interface TikTokCashPayApi {
  readonly mode: 'demo' | 'supabase';
  signIn(email: string, password: string): Promise<SessionUser>;
  signInWithFacebook(): Promise<void>;
  signUp(
    fullName: string,
    email: string,
    password: string,
    country: string,
    profile?: SignUpProfile,
  ): Promise<SessionUser>;
  signOut(): Promise<void>;
  getSession(): Promise<SessionUser | null>;
  onAuthStateChange(callback: (user: SessionUser | null) => void): () => void;
  resetPassword(email: string): Promise<void>;
  updatePassword(password: string): Promise<void>;
  changePassword(currentPassword: string, newPassword: string): Promise<void>;
  resendConfirmation(email: string): Promise<void>;
  mfaStatus(): Promise<MfaStatus>;
  enrollMfa(): Promise<MfaEnrollment>;
  verifyMfa(factorId: string, code: string): Promise<void>;
  unenrollMfa(factorId: string): Promise<void>;
  updateProfile(patch: {
    full_name: string;
    country: string;
    phone: string | null;
    iban?: string | null;
    bank_name?: string | null;
    iban_holder?: string | null;
  }): Promise<SessionUser>;

  listSiteMedia(): Promise<SiteMedia[]>;
  adminSiteMedia(): Promise<SiteMedia[]>;
  uploadSiteImage(file: File): Promise<string>;
  uploadSiteVideo(file: File): Promise<string>;
  saveSiteMedia(input: {
    id?: string;
    slot: SiteMediaSlot;
    title: string;
    subtitle: string;
    image_url: string;
    link_url: string | null;
    sort_order: number;
    is_active: boolean;
  }): Promise<SiteMedia>;
  deleteSiteMedia(id: string): Promise<void>;

  listSiteStats(): Promise<SiteStat[]>;
  adminSiteStats(): Promise<SiteStat[]>;
  saveSiteStat(input: {
    id?: string;
    label_pt: string;
    label_en: string;
    label_fr: string;
    value: string;
    suffix: string;
    sort_order: number;
    is_active: boolean;
  }): Promise<SiteStat>;
  deleteSiteStat(id: string): Promise<void>;

  listSiteVideos(): Promise<SiteVideo[]>;
  adminSiteVideos(): Promise<SiteVideo[]>;
  saveSiteVideo(input: {
    id?: string;
    youtube_url: string;
    title: string;
    subtitle: string;
    sort_order: number;
    is_active: boolean;
    autoplay: boolean;
  }): Promise<SiteVideo>;
  deleteSiteVideo(id: string): Promise<void>;
  adminVideoCatalog(): Promise<VideoCatalog>;

  listStores(filters?: StoreFilters): Promise<Store[]>;
  getStoreBySlug(slug: string): Promise<Store | null>;
  listAds(filters?: AdFilters): Promise<Ad[]>;
  getAd(id: string): Promise<Ad | null>;

  myStores(): Promise<Store[]>;
  myJoinPayments(): Promise<JoinPayment[]>;
  joinBankAvailability(country: string, currency?: string): Promise<boolean>;
  assignedJoinBankAccount(storeId: string): Promise<PlatformBankAccount | null>;
  reserveJoinBankAccount(storeId: string, method: 'iban' | 'multicaixa'): Promise<PlatformBankAccount | null>;
  requestStore(input: NewStoreInput): Promise<Store>;
  submitJoinProof(storeId: string, payload: JoinProofPayload): Promise<JoinPayment>;
  proofUrl(path: string): Promise<string | null>;
  validateStoreCoupon(code: string): Promise<StoreCouponValidation>;
  myStoreCommunity(storeId: string): Promise<StoreCommunity | null>;
  adminStoreCommunities(): Promise<StoreCommunityAdminRow[]>;
  reviewStoreCommunity(
    storeId: string,
    decision: 'approved' | 'rejected' | 'under_review',
    confirmedMembers: number | null,
    reason: string,
  ): Promise<void>;
  adminStoreCoupons(): Promise<StoreCoupon[]>;
  saveStoreCoupon(payload: StoreCouponPayload): Promise<StoreCoupon>;
  adminStoreCouponRedemptions(couponId: string): Promise<StoreCouponRedemption[]>;
  adminCommunitySettings(): Promise<CommunitySettings>;
  saveCommunitySettings(required: boolean, minMembers: number): Promise<CommunitySettings>;

  publicParticipationPlans(): Promise<ParticipationPlan[]>;
  publicStoreParticipationOffers(storeId?: string): Promise<ParticipationStoreOffer[]>;
  myParticipationSummary(): Promise<ParticipationSummary>;
  purchaseParticipationPlan(payload: ParticipationPurchasePayload): Promise<ParticipationPurchase>;
  purchaseParticipationFromStore(payload: StoreParticipationPurchasePayload): Promise<ParticipationPurchase>;
  storeVaultSummary(storeId: string): Promise<StoreVaultSummary>;
  storeSetTiktokChannel(storeId: string, url: string): Promise<Store>;
  storeParticipationOffers(storeId: string): Promise<ParticipationStoreOffer[]>;
  saveStoreParticipationOffer(payload: StoreParticipationOfferPayload): Promise<ParticipationStoreOffer>;
  adminStoreVaultSettings(): Promise<StoreVaultSettings>;
  updateStoreVaultSettings(settings: Omit<StoreVaultSettings, 'updated_at'>): Promise<StoreVaultSettings>;
  submitParticipationDeclaration(payload: DeclarationPayload): Promise<DeclarationRecord>;
  participationProofUrl(path: string): Promise<string | null>;
  declarationProofUrl(path: string): Promise<string | null>;
  adminDeclarationSettings(): Promise<DeclarationSettings>;
  updateDeclarationSettings(settings: Omit<DeclarationSettings, 'updated_at'>): Promise<void>;
  adminParticipationPlans(): Promise<ParticipationPlan[]>;
  saveParticipationPlan(payload: ParticipationPlanPayload): Promise<ParticipationPlan>;
  adminParticipationOverview(): Promise<AdminParticipationRow[]>;
  reviewParticipationPayment(
    paymentId: string,
    decision: 'confirmed' | 'rejected',
    reason: string,
  ): Promise<void>;
  creditParticipationReturn(
    purchaseId: string,
    amount: number,
    description: string,
    idempotencyKey: string,
  ): Promise<void>;
  reviewDeclarationPayment(
    declarationId: string,
    decision: 'confirmed' | 'rejected',
    reason: string,
  ): Promise<void>;
  expireDeclarationBenefits(): Promise<number>;

  storeDashboard(storeId: string): Promise<StoreDashboard>;
  updateStore(storeId: string, patch: { name: string; description: string; country: string }): Promise<Store>;
  listStoreAds(storeId: string): Promise<Ad[]>;
  createAd(storeId: string, payload: AdPayload): Promise<Ad>;
  updateAd(adId: string, payload: AdPayload): Promise<Ad>;
  submitAd(adId: string): Promise<Ad>;
  setAdStatus(adId: string, status: 'paused' | 'active' | 'archived' | 'draft'): Promise<Ad>;
  listSales(storeId: string): Promise<Sale[]>;
  createSale(storeId: string, payload: SalePayload): Promise<Sale>;
  updateSaleStatus(saleId: string, status: Sale['status']): Promise<Sale>;
  getPayoutAccount(storeId: string): Promise<PayoutAccount | null>;
  submitPayoutAccount(storeId: string, payload: PayoutPayload): Promise<PayoutAccount>;
  storeMetrics(storeId: string): Promise<StoreMetrics[]>;

  adminOverview(): Promise<AdminOverview>;
  adminStores(): Promise<Store[]>;
  adminJoinPayments(): Promise<JoinPayment[]>;
  reviewJoinPayment(paymentId: string, decision: 'confirmed' | 'rejected', reason: string): Promise<void>;
  renewSubscription(storeId: string, months: number, reason: string): Promise<void>;
  createHouseStore(input: NewStoreInput): Promise<Store>;
  setStoreDistribution(storeId: string, dailyStartCap: number, isHouse: boolean, reason: string): Promise<void>;
  setStoreStatus(storeId: string, status: 'active' | 'suspended' | 'closed', reason: string): Promise<void>;
  setStoreAdLimit(storeId: string, limit: number, reason: string): Promise<void>;
  adminBankAccounts(): Promise<PlatformBankAccount[]>;
  saveBankAccount(payload: BankAccountPayload): Promise<PlatformBankAccount>;
  setBankAccountStatus(id: string, status: 'active' | 'inactive'): Promise<void>;
  plans(): Promise<SubscriptionPlan[]>;
  publicCurrencyRates(): Promise<CurrencyRate[]>;
  publicPlatformTerms(): Promise<PublicPlatformTerms>;
  adminOfficialApp(): Promise<OfficialAppSettings>;
  adminSaveOfficialApp(input: { url: string; version: string; enabled: boolean }): Promise<OfficialAppSettings>;
  uploadOfficialApp(file: File): Promise<string>;
  adminPlans(): Promise<SubscriptionPlan[]>;
  savePlan(payload: PlanPayload): Promise<SubscriptionPlan>;
  packages(): Promise<AdPackage[]>;
  adminPackages(): Promise<AdPackage[]>;
  savePackage(payload: PackagePayload): Promise<AdPackage>;
  storePackageOffers(storeId: string): Promise<StorePackageOffer[]>;
  publicPackageOffers(): Promise<StorePackageOffer[]>;
  saveStorePackageOffer(payload: StorePackageOfferPayload): Promise<StorePackageOffer>;
  storePaymentAccount(storeId: string): Promise<PayoutAccount | null>;
  purchasePackage(payload: PackagePurchasePayload): Promise<PackagePurchase>;
  myPackagePurchases(): Promise<PackagePurchase[]>;
  myPackageCooldowns(): Promise<PackageCooldown[]>;
  storePackagePurchases(storeId: string): Promise<PackagePurchase[]>;
  reviewPackagePurchase(
    purchaseId: string,
    decision: 'confirmed' | 'rejected',
    reason: string,
  ): Promise<PackagePurchase>;
  packageProofUrl(path: string): Promise<string | null>;
  adminModerationQueue(): Promise<Ad[]>;
  reviewAd(adId: string, decision: 'approved' | 'rejected' | 'changes_requested', reason: string): Promise<void>;
  getDistributionRules(): Promise<DistributionRules>;
  saveDistributionRules(patch: Omit<DistributionRules, 'updated_at'>): Promise<DistributionRules>;
  adminDistributions(limit?: number): Promise<DistributionEventRow[]>;
  adminAudit(): Promise<AuditLog[]>;
  adminPayouts(): Promise<PayoutAccount[]>;
  reviewPayoutAccount(id: string, decision: 'verified' | 'rejected', reason: string): Promise<void>;

  linkViewerRef(ref: string): Promise<void>;
  myActivity(limit?: number): Promise<ActivityEvent[]>;

  adminStaff(): Promise<StaffMember[]>;
  grantStaffRole(email: string, role: Role): Promise<void>;
  revokeStaffRole(userId: string, role: Role): Promise<void>;
  adminReports(): Promise<AdminReports>;

  adminFinanceSummary(): Promise<FinanceSummary>;
  adminPackageFinanceReport(from?: string, to?: string): Promise<PackageFinanceReport>;
  adminStoreDeclarations(status?: 'pending' | 'paid' | 'cancelled'): Promise<AdminStoreDeclaration[]>;
  adminPayStoreDeclaration(id: string, reference: string): Promise<void>;
  adminFundStoreClients(storeId: string, amount: number, currency: string, reference: string): Promise<void>;
  adminStoreDebtNotice(storeId: string): Promise<StoreDebtNotice>;
  transferToReserve(amount: number, reason: string, currency?: string): Promise<void>;
  createStoreObligation(payload: StoreObligationPayload): Promise<void>;
  setStoreObligationStatus(
    id: string,
    status: Extract<FinancialObligationStatus, 'approved' | 'paid' | 'cancelled'>,
    reason: string,
  ): Promise<void>;
  storeFinance(storeId: string): Promise<StoreFinance>;
  storePayoutBeneficiaries(storeId: string): Promise<StorePayoutBeneficiary[]>;
  storeMarkUserPaymentPaid(storeId: string, obligationId: string, reference: string, proof: File | string): Promise<void>;
  storePaymentReports(storeId: string): Promise<StorePaymentReport[]>;
  previewStorePaymentReport(storeId: string, periodStart: string, periodEnd: string): Promise<StorePaymentReportPreview>;
  submitStorePaymentReport(storeId: string, periodStart: string, periodEnd: string, notes: string): Promise<StorePaymentReport>;
  adminStorePaymentReports(): Promise<AdminStorePaymentReport[]>;
  reviewStorePaymentReport(id: string, decision: 'approved' | 'rejected', reason: string): Promise<void>;
  reconcileStorePaymentReport(id: string, reason: string): Promise<PaymentCycleClosure>;
  paymentCycleOverview(): Promise<PaymentCycleOverview>;
  storeCompliance(storeId: string): Promise<StoreCompliance>;
  adminStoreCompliances(): Promise<AdminStoreCompliance[]>;
  adminSetStoreCompliance(storeId: string, status: StoreComplianceStatus, reason: string): Promise<StoreCompliance>;
  adminRefreshStoreCompliance(): Promise<{ checked: number; marked_overdue: number; cleared: number }>;
  myAffiliate(): Promise<AffiliateSummary>;

  publicExternalManager(slug: string): Promise<ExternalManagerPublic>;
  createExternalAdRequest(slug: string, payload: ExternalAdRequestPayload): Promise<ExternalAdRequestCreated>;
  submitExternalAdPayment(
    requestId: string,
    publicToken: string,
    payload: ExternalAdPaymentPayload,
  ): Promise<void>;
  externalAdProofUrl(path: string): Promise<string | null>;
  myExternalAds(storeId: string): Promise<ExternalManagerData>;
  importAdFromUrl(sourceUrl: string): Promise<AdImportResult>;
  saveExternalManagerSettings(input: ExternalManagerSettingsInput): Promise<ExternalManagerSettings>;
  saveExternalPayoutMethod(input: ExternalPayoutMethodInput): Promise<ExternalPayoutMethod>;
  deleteExternalPayoutMethod(id: string): Promise<void>;
  managerReviewExternalPayment(
    requestId: string,
    decision: 'confirmed' | 'rejected',
    reason: string,
  ): Promise<void>;
  adminExternalAds(): Promise<AdminExternalAds>;
  adminReviewExternalAd(requestId: string, decision: 'approved' | 'rejected', reason: string): Promise<void>;
  adminSaveExternalPlanLimits(code: string, limit: number, redotpay: boolean): Promise<void>;
  adminValidationSettings(): Promise<ValidationSettings>;
  adminSaveValidationSettings(input: ValidationSettings): Promise<ValidationSettings>;
  adminSuspendUser(userId: string, days: number, reason: string): Promise<void>;
  adminLiftSuspension(id: string): Promise<void>;

  companyProfile(): Promise<CompanyProfile>;
  companyPartners(): Promise<CompanyPartner[]>;
  adminCompanyProfile(): Promise<CompanyProfile>;
  adminSaveCompanyProfile(input: Omit<CompanyProfile, 'id' | 'updated_at'>): Promise<CompanyProfile>;
  adminCompanyPartners(): Promise<CompanyPartner[]>;
  adminSaveCompanyPartner(
    input: Omit<CompanyPartner, 'id' | 'created_at' | 'updated_at'> & { id?: string },
  ): Promise<CompanyPartner>;
  adminDeleteCompanyPartner(id: string): Promise<void>;

  myWallet(): Promise<UserWallet>;
  myPoints(): Promise<PointSummary>;
  myPointLedger(limit?: number): Promise<PointLedgerEntry[]>;
  requestPointBonus(method: string, details: string): Promise<PointBonusResult>;
  viewerPackages(): Promise<ViewerPackage[]>;
  myViewerPackage(): Promise<ViewerPackageState>;
  purchaseViewerPackage(
    packageId: string,
    reference: string,
    paidOn: string,
    proofName: string,
    proofFile: File,
  ): Promise<ViewerPackagePurchase>;
  myPaidFeedSummary(): Promise<PaidFeedSummary>;
  nextPaidAd(viewerRef: string): Promise<AdSession | null>;
  adminViewerPackages(): Promise<ViewerPackage[]>;
  adminViewerPackagePurchases(): Promise<ViewerPackageAdminPurchase[]>;
  adminSaveViewerPackage(input: ViewerPackageInput): Promise<ViewerPackage>;
  adminReviewViewerPackagePurchase(
    id: string,
    decision: 'active' | 'rejected',
    reason: string,
  ): Promise<ViewerPackagePurchase>;
  adminPaidFeedSettings(): Promise<PaidFeedSettings>;
  adminSavePaidFeedSettings(input: PaidFeedSettings): Promise<PaidFeedSettings>;
  requestWithdrawal(amount: number, method: string, details: string): Promise<void>;
  myKycStatus(): Promise<KycStatus>;
  submitKyc(payload: KycSubmission): Promise<void>;
  uploadKycDocument(file: File): Promise<string>;
  uploadKycProfilePhoto(file: File): Promise<string>;
  kycDocumentUrl(path: string): Promise<string>;
  kycProfilePhotoUrl(path: string): Promise<string>;
  deleteAccount(): Promise<void>;
  acceptLegalTerms(version: string, ageConfirmed: boolean): Promise<void>;
  repairViewerRef(ref: string): Promise<{ viewer_ref: string; changed: boolean }>;
  adminKycQueue(): Promise<AdminKycRequest[]>;
  adminReviewKyc(userId: string, status: 'verified' | 'rejected', reason: string): Promise<void>;
  adminReserveOverview(): Promise<ReserveOverviewRow[]>;
  adminSecuritySettings(): Promise<SecuritySettings>;
  adminUpdateSecuritySettings(minWatchSeconds: number, maxHour: number, maxDay: number): Promise<void>;
  platformLaunchReadiness(): Promise<LaunchReadiness>;
  adminRiskOverview(days?: number): Promise<AdminRiskOverview>;
  adminFraudWatchAccounts(): Promise<FraudWatchAccount[]>;
  saveFraudWatchAccount(payload: FraudWatchAccountPayload): Promise<void>;
  setFraudWatchAccountStatus(id: string, status: 'active' | 'inactive'): Promise<void>;
  adminWalletOverview(): Promise<AdminWalletOverview>;
  reviewWithdrawal(
    id: string,
    status: 'under_review' | 'approved' | 'rejected',
    reason: string,
  ): Promise<void>;
  payWithdrawal(id: string, reference: string, reason: string): Promise<void>;
  declareUserEarning(userId: string, amount: number, currency: string, description: string): Promise<void>;
  rewardSettings(): Promise<RewardSettings>;
  updateRewardSettings(input: RewardSettings): Promise<void>;
  packageMarginPolicy(): Promise<boolean>;
  setPackageMarginPolicy(enforced: boolean): Promise<void>;
  companyModelSettings(): Promise<CompanyModelSettings>;
  updateCompanyModelSettings(input: CompanyModelSettings): Promise<void>;
  companyVaultSummary(): Promise<CompanyVaultBalance[]>;
  companyPaymentAccount(country: string): Promise<PayoutAccount | null>;
  submitAdTaskProof(adId: string, taskType: AdTaskType, proofName: string, proofFile: File, note: string): Promise<AdTaskSubmission>;
  adminTaskSubmissions(): Promise<AdTaskSubmission[]>;
  reviewAdTaskSubmission(id: string, decision: 'approved' | 'rejected', reason: string): Promise<void>;
  recordCompanyRevenue(
    companyName: string,
    amount: number,
    currency: string,
    reference: string,
    notes: string,
  ): Promise<void>;
  recordPurchase(
    buyerId: string,
    kind: 'ad' | 'subscription',
    amount: number,
    currency: string,
    reference: string,
    notes: string,
  ): Promise<void>;
  setCurrencyRate(currency: string, unitsPerUsd: number): Promise<void>;
  updateFinanceSettings(limitUsd: number, feePct: number, slaHours: number): Promise<void>;

  nextAd(viewerRef: string): Promise<AdSession | null>;
  myAds(): Promise<Ad[]>;
  recordAdEvent(
    adId: string,
    event: DistributionEvent,
    watchedSeconds: number,
    viewerRef: string,
    token: string,
  ): Promise<void>;
  adMetrics(adId: string): Promise<AdMetrics>;
  myReviews(storeId: string): Promise<AdReview[]>;
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly code?: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}
