export type Role = 'admin' | 'finance' | 'moderator' | 'support';

export type StoreStatus =
  | 'draft'
  | 'payment_pending'
  | 'under_review'
  | 'active'
  | 'suspended'
  | 'rejected'
  | 'closed';

export type JoinStatus =
  | 'initiated'
  | 'proof_submitted'
  | 'under_review'
  | 'confirmed'
  | 'rejected'
  | 'refunded';

export type CommunityType = 'whatsapp' | 'telegram';

export type CommunityStatus = 'pending' | 'under_review' | 'approved' | 'rejected' | 'unavailable';

export type AdStatus =
  | 'draft'
  | 'submitted'
  | 'under_review'
  | 'approved'
  | 'active'
  | 'paused'
  | 'rejected'
  | 'archived';

export type PayoutStatus = 'draft' | 'submitted' | 'under_review' | 'verified' | 'rejected' | 'disabled';

export type SaleStatus =
  | 'created'
  | 'awaiting_payment'
  | 'payment_reported'
  | 'confirmed'
  | 'cancelled'
  | 'disputed';

export type BankAccountStatus = 'active' | 'inactive';

export type DistributionEvent = 'start' | 'complete' | 'abandon' | 'complaint';

export interface Profile {
  id: string;
  full_name: string;
  email: string;
  country: string;
  currency: string;
  phone: string | null;
  iban?: string | null;
  iban_holder?: string | null;
  bank_name?: string | null;
  viewer_ref?: string | null;
  viewer_ref_rebound_at?: string | null;
  referral_code?: string | null;
  referred_by?: string | null;
  terms_accepted_at?: string | null;
  terms_version?: string | null;
  age_confirmed_at?: string | null;
  kyc_status?: KycStatusValue;
  kyc_submitted_at?: string | null;
  kyc_reviewed_at?: string | null;
  kyc_review_reason?: string | null;
  created_at: string;
}

export type KycStatusValue = 'unverified' | 'pending' | 'verified' | 'rejected';

export interface KycStatus {
  status: KycStatusValue;
  submitted_at: string | null;
  reviewed_at: string | null;
  review_reason: string | null;
  document_type: string | null;
  document_path: string | null;
  tiktok_url: string | null;
  profile_photo_path: string | null;
  terms_accepted_at: string | null;
  age_confirmed_at: string | null;
  can_submit: boolean;
}

export interface KycSubmission {
  full_name: string;
  date_of_birth: string;
  country: string;
  document_type: 'passport' | 'national_id' | 'drivers_license' | 'residence_permit';
  document_number: string;
  document_path: string;
  tiktok_url: string;
  profile_photo_path: string;
}

export interface AdminKycRequest {
  user_id: string;
  full_name: string;
  email: string;
  country: string;
  currency: string;
  status: KycStatusValue;
  submitted_at: string | null;
  reviewed_at: string | null;
  review_reason: string | null;
  legal_full_name: string | null;
  date_of_birth: string | null;
  document_type: string | null;
  document_number: string | null;
  document_path: string | null;
  tiktok_url: string | null;
  profile_photo_path: string | null;
}

export interface ReserveOverviewRow {
  currency: string;
  reserve_balance: number;
  profit_balance: number;
}

export interface SecuritySettings {
  email_confirmation_required: boolean;
  terms_version: string;
  privacy_version: string;
  min_watch_seconds: number;
  max_completes_per_user_hour: number;
  max_completes_per_user_day: number;
  auto_reward_enabled: boolean;
  mfa_factors: number;
  aal: string;
}

export interface LaunchReadiness {
  active_bank_accounts: number;
  reserve_funded_currencies: number;
  pending_kyc: number;
  active_admins: number;
  admins_without_mfa: number;
  email_confirmation_required: boolean;
  company_legal_complete: boolean;
  terms_version: string;
  ready_for_store_adhesion: boolean;
  ready_for_withdrawals: boolean;
  ready_for_admin_operations: boolean;
}

export type FraudRiskLevel = 'low' | 'medium' | 'high' | 'critical';

export interface FraudWatchAccount {
  id: string;
  label: string;
  account_hash: string;
  account_masked: string;
  bank_name: string;
  country: string;
  currency: string;
  risk_level: FraudRiskLevel;
  status: 'active' | 'inactive';
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface FraudWatchAccountPayload {
  id?: string;
  label: string;
  account_hash: string;
  account_masked: string;
  bank_name: string;
  country: string;
  currency: string;
  risk_level: FraudRiskLevel;
  notes: string;
}

export interface FraudRiskDay {
  day: string;
  entries_usd: number;
  exits_usd: number;
  new_users: number;
  unique_recipients: number;
}

export interface AdminRiskOverview {
  days: FraudRiskDay[];
  entries_24h_usd: number;
  exits_24h_usd: number;
  pending_withdrawals_usd: number;
  reserve_balance_usd: number;
  watchlist_hits: number;
  suspicious_withdrawals: number;
  active_watch_accounts: number;
  generated_at: string;
}

export interface MfaFactor {
  id: string;
  friendly_name: string | null;
  factor_type: string;
  status: string;
  created_at: string;
}

export interface MfaStatus {
  currentLevel: string | null;
  nextLevel: string | null;
  factors: MfaFactor[];
}

export interface MfaEnrollment {
  id: string;
  qr_code: string;
  secret: string;
  uri: string;
}

export interface SessionUser extends Profile {
  roles: Role[];
  isStaff: boolean;
  isAdmin: boolean;
}


export type SiteMediaSlot = 'hero' | 'carousel';

export interface SiteMedia {
  id: string;
  slot: SiteMediaSlot;
  title: string;
  subtitle: string;
  image_url: string;
  link_url: string | null;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface SiteStat {
  id: string;
  label_pt: string;
  label_en: string;
  label_fr: string;
  value: string;
  suffix: string;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface SiteVideo {
  id: string;
  youtube_url: string;
  title: string;
  subtitle: string;
  sort_order: number;
  is_active: boolean;
  autoplay: boolean;
  created_at: string;
  updated_at: string;
}

export interface VideoCatalog {
  platform: SiteVideo[];
  store: Ad[];
}

export interface Store {
  id: string;
  owner_id: string;
  owner_name: string;
  name: string;
  slug: string;
  description: string;
  country: string;
  status: StoreStatus;
  ad_limit: number;
  active_ads: number;
  created_at: string;
  plan_code?: string | null;
  subscription_started_at?: string | null;
  subscription_expires_at?: string | null;
  daily_start_cap?: number;
  retention_pct?: number;
  is_house?: boolean;
  community_status?: CommunityStatus | null;
  community_type?: CommunityType | null;
  community_url?: string | null;
  community_name?: string | null;
  members_declared?: number | null;
  members_confirmed?: number | null;
  community_review_reason?: string | null;
  tiktok_url?: string;
}

export interface StoreCommunity {
  store_id: string;
  community_type: CommunityType;
  community_url: string;
  community_name: string;
  members_declared: number;
  members_confirmed: number | null;
  status: CommunityStatus;
  authorized: boolean;
  min_members_at_creation: number;
  submitted_by?: string | null;
  submitted_at: string;
  reviewed_at: string | null;
  reviewed_by: string | null;
  review_reason: string | null;
}

export interface StoreCommunityAdminRow {
  store_id: string;
  store_name: string;
  store_slug: string;
  store_status: StoreStatus;
  owner_id: string;
  owner_name: string;
  owner_email: string;
  community_type: CommunityType;
  community_url: string;
  community_name: string;
  members_declared: number;
  members_confirmed: number | null;
  status: CommunityStatus;
  authorized: boolean;
  min_members_at_creation: number;
  submitted_by?: string | null;
  submitted_at: string;
  reviewed_at: string | null;
  reviewed_by: string | null;
  review_reason: string | null;
}

export interface StoreCoupon {
  id: string;
  code: string;
  description: string;
  max_uses: number;
  used_count: number;
  remaining: number;
  starts_at: string | null;
  ends_at: string | null;
  is_active: boolean;
  applies_to: 'store_creation';
  created_at: string;
  updated_at: string;
}

export interface StoreCouponValidation {
  valid: boolean;
  reason?: string;
  code?: string;
  description?: string;
  remaining?: number;
}

export interface StoreCouponRedemption {
  id: string;
  coupon_id: string;
  user_id: string;
  user_name: string;
  user_email: string;
  store_id: string;
  store_name: string;
  store_slug: string;
  redeemed_at: string;
}

export interface StoreMember {
  store_id: string;
  user_id: string;
  role: 'owner' | 'manager';
}

export interface SubscriptionPlan {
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
  external_ad_limit: number;
  external_redotpay: boolean;
  created_at: string;
  updated_at: string;
}

export interface AdPackage {
  id: string;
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
  created_at: string;
  updated_at: string;
}

export interface StorePackageOffer {
  store_id: string;
  package_id: string;
  resale_amount: number;
  currency: string;
  commission_pct: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export type PackagePurchaseStatus =
  | 'requested'
  | 'proof_submitted'
  | 'confirmed'
  | 'rejected'
  | 'cancelled'
  | 'expired';

export interface PackagePurchase {
  id: string;
  buyer_id: string;
  buyer_name: string;
  store_id: string;
  store_name: string;
  store_slug: string;
  package_id: string;
  package_name: string;
  package_code: string;
  ad_id?: string | null;
  ad_title?: string | null;
  amount: number;
  currency: string;
  status: PackagePurchaseStatus;
  reference: string;
  paid_on: string | null;
  proof_path: string | null;
  payment_bank_name: string | null;
  payment_account_holder: string | null;
  payment_account_number: string | null;
  views_total: number;
  views_daily: number;
  views_remaining: number;
  duration_days: number;
  starts_at: string | null;
  expires_at: string | null;
  review_reason: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface PlatformBankAccount {
  id: string;
  country: string;
  bank_name: string;
  account_holder: string;
  currency: string;
  account_number: string;
  instructions: string;
  is_preferred: boolean;
  status: BankAccountStatus;
  method: 'iban' | 'multicaixa';
  label: string;
  reserved_until?: string | null;
  last_assigned_at?: string | null;
  created_at: string;
}

export interface PackageCooldown {
  package_id: string;
  last_used_at: string;
  available_at: string;
}

export interface AffiliateReferral {
  id: string;
  name: string;
  email: string;
  created_at: string;
  status: 'active' | 'cancelled';
}

export interface AffiliateCommission {
  id: string;
  amount: number;
  currency: string;
  amount_usd: number;
  created_at: string;
}

export interface AffiliateSummary {
  code: string;
  invite_url: string;
  max_referrals: number;
  referral_count: number;
  remaining: number;
  commission_pct: number;
  store_commission_pct?: number;
  commission_total: number;
  commission_total_usd: number;
  referrals: AffiliateReferral[];
  commissions: AffiliateCommission[];
}

export interface StorePayoutBeneficiary {
  obligation_id: string;
  user_id: string | null;
  name: string | null;
  email: string | null;
  phone?: string | null;
  country?: string | null;
  kyc_status?: string | null;
  iban: string | null;
  iban_holder: string | null;
  bank_name: string | null;
  amount: number;
  currency: string;
  status: 'pending' | 'approved' | 'paid' | 'cancelled';
  due_date: string | null;
  description: string;
  affiliate_id: string | null;
  affiliate_name: string | null;
}

export type ExternalPayoutMethodType = 'bank_transfer' | 'paypal' | 'redotpay' | 'visa';

export interface ExternalPayoutMethod {
  id: string;
  store_id?: string;
  method: ExternalPayoutMethodType;
  label: string;
  account_holder: string;
  account_number: string;
  bank_name: string;
  country: string;
  currency: string;
  details?: Record<string, unknown>;
  is_default: boolean;
  is_active?: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface ExternalManagerSettings {
  store_id?: string;
  headline: string;
  description: string;
  benefits: string[];
  price_amount: number;
  currency: string;
  payment_instructions: string;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface ExternalManagerPublic {
  available: boolean;
  reason?: string;
  manager?: {
    store_id: string;
    store_name: string;
    store_slug: string;
    owner_name: string;
    country: string;
    plan_code: string;
    plan_name: string;
    limit: number;
    redotpay: boolean;
  };
  settings?: ExternalManagerSettings;
  methods?: ExternalPayoutMethod[];
}

export interface ExternalAdRequestCreated {
  request_id: string;
  public_token: string;
  code: string;
  amount: number;
  currency: string;
  manager_name: string;
}

export interface ExternalAdRequest {
  id: string;
  code: string;
  public_token?: string;
  manager_store_id?: string;
  manager_id?: string;
  payment_method_id?: string | null;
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
  amount: number;
  currency: string;
  status: 'draft' | 'submitted' | 'cancelled';
  payment_status: 'pending' | 'declared' | 'confirmed' | 'rejected';
  ad_status: 'pending' | 'approved' | 'rejected';
  payment_reference: string | null;
  paid_on: string | null;
  proof_path: string | null;
  payment_declared_at: string | null;
  payment_confirm_due_at: string | null;
  review_due_at: string | null;
  manager_confirmed_at: string | null;
  manager_rejected_at: string | null;
  manager_rejection_reason: string | null;
  admin_reviewed_at?: string | null;
  admin_rejection_reason: string | null;
  ad_id: string | null;
  created_at: string;
  overdue_payment: boolean;
  overdue_review: boolean;
  metrics: {
    impressions: number;
    starts: number;
    completions: number;
    abandonments: number;
    complaints: number;
    avg_watched_seconds: number;
  };
  manager?: {
    store_id: string;
    store_name: string;
    store_slug: string;
    owner_id: string;
    owner_name: string;
    owner_email: string;
    owner_phone: string | null;
    country: string;
    plan_code: string;
  };
  payment_method?: {
    method: ExternalPayoutMethodType;
    label: string;
    account_holder: string;
    account_number: string;
    bank_name: string;
    currency: string;
  } | null;
}

export interface ExternalManagerData {
  available: boolean;
  reason?: string;
  store?: Store;
  plan?: SubscriptionPlan;
  settings: ExternalManagerSettings | null;
  methods: ExternalPayoutMethod[];
  requests: ExternalAdRequest[];
  usage: { used: number; limit: number };
  suspended: boolean;
  link_path: string;
}

export interface AdImportExtracted {
  company_name: string;
  company_description: string;
  products_description: string;
  benefits: string[];
  location: string;
  video_url: string | null;
  risk_flags: string[];
}

export interface AdImportResult {
  job_id: string;
  status: 'completed';
  model: string | null;
  extracted: AdImportExtracted;
}

export interface ValidationSettings {
  store_request_hours: number;
  external_ad_review_hours: number;
  external_payment_confirm_hours: number;
  external_payment_suspension_days: number;
}

export interface UserSuspension {
  id: string;
  user_id: string;
  user_name: string;
  user_email: string;
  reason: string;
  starts_at: string;
  ends_at: string;
  status: 'active' | 'lifted';
}

export interface AdminExternalAds {
  settings: ValidationSettings;
  plans: Array<Pick<SubscriptionPlan, 'code' | 'name' | 'price_usd' | 'is_active' | 'external_ad_limit' | 'external_redotpay'>>;
  requests: ExternalAdRequest[];
  suspensions: UserSuspension[];
  store_requests_overdue: number;
}

export interface CompanyProfile {
  id: number;
  display_name: string;
  legal_name: string;
  tax_id: string;
  email: string;
  phone: string;
  address: string;
  company_type: string;
  registered_office: string;
  sic_code: string;
  director_name: string;
  website: string;
  description: string;
  logo_url: string;
  updated_at: string;
}

export interface CompanyPartner {
  id: string;
  name: string;
  partnership_type: string;
  description: string;
  website: string;
  logo_url: string;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface PayoutAccount {
  id: string;
  store_id: string;
  bank_name: string;
  account_holder: string;
  country: string;
  currency: string;
  account_number: string;
  status: PayoutStatus;
  review_reason: string | null;
  updated_at: string;
}

export interface JoinPayment {
  id: string;
  store_id: string;
  store_name: string;
  requested_by: string;
  amount_usd: number;
  currency: string;
  amount_local?: number | null;
  local_currency?: string | null;
  exchange_rate?: number | null;
  reference: string;
  paid_on: string | null;
  proof_path: string | null;
  bank_account_id: string | null;
  bank_name?: string | null;
  bank_account_number?: string | null;
  bank_holder?: string | null;
  bank_currency?: string | null;
  payment_method?: string | null;
  coupon_id?: string | null;
  waived_amount_usd?: number | null;
  community_status?: CommunityStatus | null;
  community_url?: string | null;
  members_declared?: number | null;
  members_confirmed?: number | null;
  status: JoinStatus;
  review_reason: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
  plan_code?: string | null;
  period_months?: number;
  period_start?: string | null;
  period_end?: string | null;
  review_due_at?: string | null;
}

export type AdTaskType = 'view' | 'share' | 'publish';

export interface Ad {
  id: string;
  store_id: string;
  store_name: string;
  store_slug: string;
  title: string;
  description: string;
  video_url: string;
  category: string;
  price: number;
  currency: string;
  status: AdStatus;
  rejection_reason: string | null;
  task_type?: AdTaskType;
  task_reward_usd?: number | null;
  created_at: string;
  submitted_at: string | null;
  approved_at: string | null;
  metrics: AdMetrics;
  is_external?: boolean;
  external_company_name?: string | null;
  external_request_id?: string | null;
}

export interface AdReview {
  id: string;
  ad_id: string;
  ad_title: string;
  reviewer_name: string;
  decision: 'approved' | 'rejected' | 'changes_requested';
  reason: string;
  created_at: string;
}

export interface Sale {
  id: string;
  store_id: string;
  ad_id: string | null;
  ad_title: string | null;
  buyer_name: string;
  buyer_contact: string;
  amount: number;
  currency: string;
  status: SaleStatus;
  note: string | null;
  created_at: string;
  updated_at: string;
}

export interface DistributionRules {
  frequency_cap_per_hour: number;
  min_quality_score: number;
  max_share_per_store_pct: number;
  house_share_pct: number;
  updated_at: string;
}

export interface DistributionEventRow {
  id: string;
  ad_id: string;
  ad_title: string;
  store_name: string;
  event: DistributionEvent;
  watched_seconds: number;
  viewer_ref: string;
  package_purchase_id?: string | null;
  session_token?: string;
  closed_at?: string | null;
  created_at: string;
}

export interface AdSession {
  ad: Ad;
  token: string;
  reward_usd?: number;
  task_type?: AdTaskType;
  feed_type?: 'free' | 'paid';
  paid_reward_amount?: number;
  paid_reward_currency?: string;
  remaining_today?: number;
}

export interface AdMetrics {
  impressions: number;
  starts: number;
  completions: number;
  abandonments: number;
  complaints: number;
  avg_watched_seconds: number;
}

export interface AuditLog {
  id: string;
  actor_name: string;
  action: string;
  entity: string;
  entity_id: string | null;
  reason: string | null;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  created_at: string;
}

export interface AdminOverview {
  pending_stores: number;
  pending_payments: number;
  ads_in_review: number;
  active_stores: number;
  active_ads: number;
  open_complaints: number;
  join_confirmed_usd: number;
  distributions_24h: number;
}

export interface StoreMetrics {
  ad_id: string;
  ad_title: string;
  status: AdStatus;
  impressions: number;
  starts: number;
  completions: number;
  abandonments: number;
  complaints: number;
  avg_watched_seconds: number;
}

export interface StoreDashboard {
  store: Store;
  ads_active: number;
  ads_pending: number;
  sales_confirmed: number;
  sales_total: number;
  currency: string;
  payout_status: PayoutStatus | null;
  subscription_active: boolean;
  subscription_started_at: string | null;
  subscription_expires_at: string | null;
}

export interface ActivityEvent {
  id: string;
  ad_id: string;
  ad_title: string;
  store_name: string;
  event: DistributionEvent;
  watched_seconds: number;
  created_at: string;
}

export interface StaffMember {
  id: string;
  full_name: string;
  email: string;
  country: string;
  roles: Role[];
  created_at: string;
}

export interface AdminReports {
  stores: { total: number; active: number; pending: number; suspended: number; rejected: number };
  joins: { confirmed_count: number; confirmed_usd: number; pending_count: number; rejected_count: number };
  ads: { in_review: number; approved: number; active: number; paused: number; rejected: number };
  distribution: {
    starts_24h: number;
    completes_24h: number;
    abandons_24h: number;
    complaints_24h: number;
    starts_7d: number;
    avg_watched_seconds_24h: number;
  };
  payouts: { verified: number; pending: number };
}

export type FinancialObligationKind = 'user_payout' | 'platform_fee' | 'adjustment';
export type FinancialObligationStatus = 'pending' | 'approved' | 'paid' | 'cancelled';

export interface FinanceVault {
  code: string;
  name: string;
  currency: string;
  balance: number;
}

export interface FinanceMovement {
  id: string;
  kind: string;
  description: string;
  reference_type: string | null;
  reference_id: string | null;
  currency: string;
  amount: number;
  debit_account: string | null;
  credit_account: string | null;
  created_at: string;
  created_by_name: string | null;
}

export interface FinanceSalesTotal {
  currency: string;
  confirmed_total: number;
  confirmed_count: number;
}

export interface FinanceObligationTotal {
  currency: string;
  pending_total: number;
  paid_total: number;
  pending_count: number;
  paid_count: number;
}

export interface FinanceStoreSummary {
  store_id: string;
  store_name: string;
  status: StoreStatus;
  sales: FinanceSalesTotal[];
  obligations: FinanceObligationTotal[];
  subscription_confirmed_usd: number;
}

export interface StoreFinancialObligation {
  id: string;
  store_id: string;
  store_name: string;
  kind: FinancialObligationKind;
  amount: number;
  currency: string;
  status: FinancialObligationStatus;
  due_date: string | null;
  description: string;
  payment_reference: string | null;
  payment_proof_path?: string | null;
  source_type?: string | null;
  source_id?: string | null;
  created_at: string;
  paid_at: string | null;
}

export interface FinanceSummary {
  vaults: FinanceVault[];
  subscriptions: { confirmed_count: number; confirmed_usd: number };
  stores: FinanceStoreSummary[];
  movements: FinanceMovement[];
  obligations: StoreFinancialObligation[];
}

export interface PackageFinanceReportRow {
  currency: string;
  sales_count: number;
  gross: number;
  commission: number;
  platform: number;
  recognized: number;
  received: number;
  pending: number;
  gross_usd: number;
  revenue_usd: number;
  received_usd: number;
}

export interface PackageFinanceReportStoreRow extends PackageFinanceReportRow {
  store_id: string;
  store_name: string;
}

export interface PackageFinanceReportPackageRow extends PackageFinanceReportRow {
  package_id: string;
  package_code: string;
  package_name: string;
}

export interface PackageFinanceReportDayRow {
  day: string;
  sales_count: number;
  gross_usd: number;
  revenue_usd: number;
  commission_usd: number;
  received_usd: number;
}

export interface PackageFinanceReport {
  period: { from: string | null; to: string | null };
  totals: {
    sales_count: number;
    gross_usd: number;
    commission_usd: number;
    revenue_recognized_usd: number;
    revenue_received_usd: number;
    pending_usd: number;
  };
  by_currency: PackageFinanceReportRow[];
  by_store: PackageFinanceReportStoreRow[];
  by_package: PackageFinanceReportPackageRow[];
  by_day: PackageFinanceReportDayRow[];
}

export interface StoreDebtNotice {
  store_id: string;
  store_name: string;
  owner_name: string;
  phone: string | null;
  amount: number;
  currency: string;
  overdue_count: number;
  message: string;
  whatsapp_url: string | null;
}

export interface StoreRevenueSummary {
  gross_usd: number;
  subscription_usd: number;
  threshold_usd: number;
  declaration_started_at: string | null;
  bonus_applied: boolean;
  ad_limit: number;
  daily_start_cap: number;
}

export interface StoreDeclaration {
  id: string;
  amount: number;
  currency: string;
  amount_usd: number;
  status: 'pending' | 'paid' | 'cancelled';
  source_type: string;
  source_id: string | null;
  due_date: string | null;
  reference: string | null;
  paid_on?: string | null;
  paid_at: string | null;
  created_at: string;
}

export interface AdminStoreDeclaration extends StoreDeclaration {
  store_id: string;
  store_name: string;
  country: string;
}

export interface StoreFinance {
  store_id: string;
  store_name: string;
  status: StoreStatus;
  sales: FinanceSalesTotal[];
  subscriptions: {
    confirmed_count: number;
    confirmed_usd: number;
    payments: Pick<JoinPayment, 'id' | 'amount_usd' | 'currency' | 'reference' | 'paid_on' | 'status' | 'period_start' | 'period_end' | 'created_at'>[];
  };
  revenue: StoreRevenueSummary;
  vaults: StoreVaultSummary;
  declarations: StoreDeclaration[];
  obligations: StoreFinancialObligation[];
}


export type StoreComplianceStatus = 'compliant' | 'warning' | 'overdue' | 'suspended' | 'reinstated';

export interface AdminStoreCompliance {
  store_id: string;
  store_name: string;
  store_country: string;
  status: StoreComplianceStatus;
  reason: string;
  updated_at: string | null;
}

export interface StoreCompliance {
  store_id: string;
  status: StoreComplianceStatus;
  reason: string;
  source_report_id: string | null;
  updated_at: string | null;
}

export type StorePaymentReportStatus = 'submitted' | 'approved' | 'rejected';

export interface StorePaymentReportItem {
  obligation_id: string;
  user_id: string | null;
  user_name: string | null;
  user_phone: string | null;
  amount_due: number;
  amount_paid: number;
  currency: string;
  obligation_status: StoreFinancialObligation['status'];
  paid_at: string | null;
  payment_reference: string | null;
  payment_proof_path: string | null;
  due_date: string | null;
  description: string;
}

export interface StorePaymentReport {
  id: string;
  store_id: string;
  store_name?: string;
  country: string;
  period_start: string;
  period_end: string;
  currency: string;
  total_due: number;
  total_paid: number;
  shortfall: number;
  items_count: number;
  status: StorePaymentReportStatus;
  notes: string;
  submitted_by?: string | null;
  submitted_at: string;
  reviewed_at: string | null;
  review_reason: string | null;
  reconciled_at?: string | null;
  reconciled_by_name?: string | null;
  items?: StorePaymentReportItem[];
}

export interface PaymentCycleClosure {
  id: string;
  report_id: string;
  store_id: string;
  period_start: string;
  period_end: string;
  currency: string;
  total_due: number;
  total_paid: number;
  items_count: number;
  reserve_balance_usd: number;
  notes: string;
  reconciled_by_name: string | null;
  reconciled_at: string;
}

export interface PaymentCycleOverview {
  reserve_usd: number;
  approved_reports: number;
  closed_cycles: number;
  open_cycles: number;
  pending_user_payouts: number;
  overdue_user_payouts: number;
  pending_platform_fees: number;
}

export interface StorePaymentReportPreview {
  store_id: string;
  period_start: string;
  period_end: string;
  currency: string | null;
  total_due: number;
  total_paid: number;
  shortfall: number;
  items_count: number;
  can_submit: boolean;
  existing_report: StorePaymentReport | null;
  items: StorePaymentReportItem[];
}

export interface AdminStorePaymentReport extends StorePaymentReport {
  store_country: string;
  submitted_by_name: string | null;
  compliance_status: StoreComplianceStatus;
  compliance_reason: string;
  items: StorePaymentReportItem[];
}

export type WithdrawalStatus = 'requested' | 'under_review' | 'approved' | 'paid' | 'rejected' | 'cancelled';

export interface WalletBalance {
  currency: string;
  pending: number;
  approved: number;
  reserved: number;
  paid: number;
  available: number;
}

export interface WalletEarning {
  id: string;
  amount: number;
  currency: string;
  status: 'pending' | 'approved' | 'cancelled';
  description: string;
  source_type: string;
  source_id?: string | null;
  store_id?: string | null;
  store_name?: string | null;
  created_at: string;
}

export interface UserWithdrawal {
  id: string;
  amount: number;
  currency: string;
  amount_usd: number;
  fee_amount: number;
  status: WithdrawalStatus;
  payout_method: string;
  payout_details: string;
  requested_at: string;
  due_at: string;
  paid_at: string | null;
  payment_reference: string | null;
  decision_reason: string | null;
}

export interface UserWallet {
  currency: string;
  limit_usd: number;
  fee_pct: number;
  sla_hours: number;
  units_per_usd: number;
  can_request: boolean;
  balance: WalletBalance;
  earnings: WalletEarning[];
  withdrawals: UserWithdrawal[];
}

export interface PointBalance {
  pending: number;
  available: number;
  locked: number;
  consumed: number;
}

export type PointBonusStatus = 'requested' | 'under_review' | 'approved' | 'paid' | 'rejected' | 'cancelled';

export interface PointBonusRequest {
  id: string;
  points_used: number;
  base_amount: number;
  affiliate_bonus: number;
  total_amount: number;
  currency: string;
  status: PointBonusStatus;
  method: string;
  details: string;
  requested_at: string;
  paid_at: string | null;
  decision_reason: string | null;
}

export interface PointSummary {
  currency: string;
  balance: PointBalance;
  threshold: number;
  base_amount: number;
  affiliate_bonus: number;
  qualified_affiliates: number;
  min_affiliates: number;
  can_request: boolean;
  kyc_status: string;
  cooldown_days: number;
  last_request: PointBonusRequest | null;
}

export interface PointLedgerEntry {
  id: string;
  points: number;
  kind: string;
  status: 'pending' | 'available' | 'locked' | 'consumed' | 'reversed' | 'expired';
  source_type: string;
  source_id: string | null;
  available_at: string | null;
  expires_at: string | null;
  description: string;
  created_at: string;
}

export interface PointBonusResult {
  id: string;
  withdrawal_id: string;
  points: number;
  base_amount: number;
  affiliate_bonus: number;
  total_amount: number;
  currency: string;
  status: PointBonusStatus;
}

export interface ViewerPackage {
  id: string;
  code: string;
  name: string;
  description: string;
  price_amount: number;
  currency: string;
  duration_days: number;
  daily_paid_views: number;
  reward_mode: 'cash' | 'points_cash';
  is_active: boolean;
  sort_order: number;
}

export interface ViewerPackageInput {
  id?: string;
  code: string;
  name: string;
  description: string;
  price_amount: number;
  currency: string;
  duration_days: number;
  daily_paid_views: number;
  reward_mode: 'cash';
  is_active: boolean;
  sort_order: number;
}

export interface ViewerPackageAdminPurchase extends ViewerPackagePurchase {
  user_id: string;
  user_name: string;
  user_email: string;
}

export interface PaidFeedSettings {
  paid_feed_enabled: boolean;
  paid_feed_reward_per_view_aoa: number;
  paid_feed_daily_limit: number;
}

export type ViewerPackagePurchaseStatus =
  | 'requested'
  | 'proof_submitted'
  | 'active'
  | 'rejected'
  | 'cancelled'
  | 'expired';

export interface ViewerPackagePurchase {
  id: string;
  package_id: string;
  package_code: string;
  package_name: string;
  amount: number;
  currency: string;
  status: ViewerPackagePurchaseStatus;
  reference: string;
  paid_on: string | null;
  proof_path: string | null;
  starts_at: string | null;
  expires_at: string | null;
  duration_days: number;
  daily_paid_views: number;
  reward_mode: 'cash' | 'points_cash';
  review_reason: string | null;
  created_at: string;
}

export interface ViewerPackageState {
  active: boolean;
  purchase: ViewerPackagePurchase | null;
  package: ViewerPackage | null;
  used_today?: number;
  remaining_today?: number;
  pending_purchase?: ViewerPackagePurchase | null;
  feed_enabled?: boolean;
  reward_per_view?: number;
}

export interface PaidFeedStatement {
  id: string;
  day: string;
  paid_views: number;
  gross_amount: number;
  package_daily_cost: number;
  adjustments: number;
  net_amount: number;
  currency: string;
  status: 'open' | 'closed' | 'paid' | 'reversed';
}

export interface PaidFeedEarning {
  id: string;
  statement_id: string;
  amount: number;
  currency: string;
  status: 'pending' | 'available' | 'paid' | 'reversed';
  created_at: string;
}

export interface PaidFeedSummary {
  viewer_package: ViewerPackageState;
  paid_feed_enabled?: boolean;
  reward_per_view?: number;
  statements: PaidFeedStatement[];
  earnings: PaidFeedEarning[];
}

export interface WalletUser {
  user_id: string;
  full_name: string;
  email: string;
  country: string;
  currency: string;
  is_store: boolean;
  balance: WalletBalance;
  starts: number;
  completes: number;
}

export interface AdminWithdrawal extends UserWithdrawal {
  user_id: string;
  user_name: string;
  user_email: string;
  overdue: boolean;
  suspicion: boolean;
  suspicion_notes: string | null;
  starts: number;
  completes: number;
}

export interface CompanyRevenue {
  id: string;
  company_name: string;
  amount: number;
  currency: string;
  amount_usd: number;
  reference: string;
  received_on: string;
  notes: string;
  source_type?: string | null;
  source_id?: string | null;
  created_at: string;
}

export interface PlatformPurchase {
  id: string;
  buyer_id: string;
  buyer_name: string;
  buyer_email: string;
  kind: 'ad' | 'subscription';
  amount: number;
  currency: string;
  amount_usd: number;
  status: 'pending' | 'confirmed' | 'cancelled';
  reference: string;
  notes: string;
  created_at: string;
}

export interface CurrencyRate {
  currency: string;
  units_per_usd: number;
}

export interface PublicPlatformTerms {
  auto_reward_enabled: boolean;
  reward_per_complete_usd: number;
  store_charge_per_complete_usd: number;
  store_vault_clients_pct?: number;
  company_model_enabled?: boolean;
  company_vault_tax_pct?: number;
  company_vault_participants_pct?: number;
  company_vault_profit_pct?: number;
  store_partner_commission_pct?: number;
  task_share_reward_usd?: number;
  task_publish_reward_usd?: number;
  free_entry_enabled?: boolean;
  weekly_cycle_days?: number;
  monthly_cycle_days?: number;
  declaration_fee_stages?: number[];
  withdrawal_limit_usd: number;
  withdrawal_fee_pct: number;
  withdrawal_sla_hours: number;
  kyc_verification_fee_usd?: number;
  terms_version?: string;
  privacy_version?: string;
  kyc_required_for_withdrawal?: boolean;
  email_confirmation_required?: boolean;
  community_required?: boolean;
  community_min_members?: number;
  participation_enabled?: boolean;
  declaration_enabled?: boolean;
  participation_requires_kyc?: boolean;
  declaration_threshold_pct?: number;
  declaration_fee_pct?: number;
  declaration_bonus_pct?: number;
  declaration_near_limit_pct?: number;
  declaration_period_days?: number;
  official_app_url?: string | null;
  official_app_version?: string;
  official_app_enabled?: boolean;
  official_app_updated_at?: string;
}

export interface OfficialAppSettings {
  url: string | null;
  version: string;
  enabled: boolean;
  updated_at?: string;
}

export interface WalletSettings {
  withdrawal_limit_usd: number;
  withdrawal_fee_pct: number;
  withdrawal_sla_hours: number;
  auto_reward_enabled: boolean;
  reward_per_complete_usd: number;
  store_charge_per_complete_usd: number;
  store_vault_clients_pct?: number;
  store_obligation_due_days: number;
  package_margin_enforced?: boolean;
  company_model_enabled?: boolean;
  company_vault_tax_pct?: number;
  company_vault_participants_pct?: number;
  company_vault_profit_pct?: number;
  store_partner_commission_pct?: number;
  task_share_reward_usd?: number;
  task_publish_reward_usd?: number;
  free_entry_enabled?: boolean;
  weekly_cycle_days?: number;
  monthly_cycle_days?: number;
  declaration_fee_stages?: number[];
}

export interface RewardSettings {
  auto_reward_enabled: boolean;
  reward_per_complete_usd: number;
  store_charge_per_complete_usd: number;
  store_vault_clients_pct?: number;
  store_obligation_due_days: number;
}

export interface CompanyModelSettings {
  company_model_enabled: boolean;
  company_vault_tax_pct: number;
  company_vault_participants_pct: number;
  company_vault_profit_pct: number;
  store_partner_commission_pct: number;
  task_share_reward_usd: number;
  task_publish_reward_usd: number;
  free_entry_enabled: boolean;
  weekly_cycle_days: number;
  monthly_cycle_days: number;
  declaration_fee_stages: number[];
  updated_at?: string;
}

export interface CompanyVaultBalance {
  kind: 'tax' | 'participants' | 'profit';
  currency: string;
  balance: number;
}

export interface AdTaskSubmission {
  id: string;
  ad_id: string;
  ad_title: string;
  user_id: string;
  user_name: string;
  task_type: AdTaskType;
  proof_path: string;
  note: string;
  reward_usd: number;
  status: 'submitted' | 'approved' | 'rejected';
  review_reason: string | null;
  created_at: string;
  reviewed_at: string | null;
}

export interface AdminWalletOverview {
  settings: WalletSettings;
  rates: CurrencyRate[];
  users: WalletUser[];
  withdrawals: AdminWithdrawal[];
  revenues: CompanyRevenue[];
  purchases: PlatformPurchase[];
  totals: {
    liability_usd: number;
    pending_withdrawals_usd: number;
    paid_withdrawals_usd: number;
    company_revenue_usd: number;
    purchases_usd: number;
  };
}

export type ParticipationPurchaseStatus =
  | 'pending_payment'
  | 'active'
  | 'completed'
  | 'cancelled'
  | 'suspended';

export type DeclarationStatus =
  | 'required'
  | 'payment_pending'
  | 'completed'
  | 'rejected'
  | 'cancelled';

export type DeclarationUiStatus =
  | 'not_eligible'
  | 'near_limit'
  | 'required'
  | 'payment_pending'
  | 'completed';

export type DeclarationBenefitStatus = 'pending' | 'applied' | 'expired';

export interface ParticipationPlan {
  id: string;
  code: string;
  name: string;
  description: string;
  price_usd: number;
  currency: string;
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
  return_multiplier: number;
  created_at: string;
  updated_at: string;
}

export interface ParticipationStoreOffer {
  id: string;
  store_id: string;
  store_name: string;
  store_slug: string;
  plan_id: string;
  plan_code: string;
  plan_name: string;
  plan_description: string;
  resale_amount: number;
  currency: string;
  commission_pct: number;
  return_multiplier: number;
  duration_days: number;
  threshold_pct: number;
  fee_pct: number;
  bonus_pct: number;
}

export interface StoreVaultBalance {
  kind: 'declaration' | 'clients' | 'profit';
  currency: string;
  balance: number;
}

export interface StoreVaultSummary {
  store_id: string;
  vaults: StoreVaultBalance[];
}

export interface StoreVaultSettings {
  declaration_pct: number;
  clients_pct: number;
  profit_pct: number;
  return_multiplier: number;
  free_ad_fee_usd: number;
  updated_at: string;
}

export interface ParticipationPayment {
  id: string;
  purchase_id: string;
  user_id: string;
  amount: number;
  currency: string;
  method: string;
  reference: string;
  paid_on: string;
  proof_path: string;
  status: 'submitted' | 'confirmed' | 'rejected';
  review_reason: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ParticipationPurchase {
  id: string;
  user_id: string;
  plan_id: string;
  plan_code: string;
  plan_name: string;
  amount_usd: number;
  amount_local: number;
  local_currency: string;
  exchange_rate: number;
  status: ParticipationPurchaseStatus;
  return_accrued: number;
  declaration_threshold_pct: number;
  declaration_fee_pct: number;
  declaration_bonus_pct: number;
  declaration_near_limit_pct: number;
  threshold_amount: number;
  ad_limit: number;
  daily_start_cap: number;
  duration_days: number;
  terms_version: string;
  accepted_at: string;
  started_at: string | null;
  expires_at: string | null;
  created_at: string;
  updated_at: string;
  declaration_status: DeclarationUiStatus;
  percent_achieved: number;
  remaining_to_threshold: number;
  latest_declaration: DeclarationRecord | null;
  store_id?: string | null;
  store_name?: string;
  resale_amount?: number | null;
  payout_multiplier?: number;
  payout_target?: number | null;
}

export interface ParticipationReturn {
  id: string;
  purchase_id: string;
  user_id: string;
  amount: number;
  currency: string;
  source_type: 'manual' | 'pool' | 'adjustment';
  source_id: string | null;
  period_start: string | null;
  period_end: string | null;
  description: string;
  earning_id: string | null;
  idempotency_key: string | null;
  created_by: string | null;
  created_at: string;
}

export interface DeclarationRecord {
  id: string;
  purchase_id: string;
  user_id: string;
  period_start: string;
  period_end: string;
  revision: number;
  transactions_total: number;
  fee_pct: number;
  fee_amount: number;
  currency: string;
  status: DeclarationStatus;
  snapshot: Record<string, unknown>;
  payment_id: string | null;
  seal_id: string | null;
  superseded_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface DeclarationPayment {
  id: string;
  declaration_id: string;
  user_id: string;
  amount: number;
  currency: string;
  method: string;
  reference: string;
  paid_on: string;
  proof_path: string;
  status: 'submitted' | 'confirmed' | 'rejected';
  review_reason: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface DeclarationSeal {
  id: string;
  declaration_id: string;
  user_id: string;
  purchase_id: string;
  code: string;
  issued_at: string;
  valid_until: string | null;
  status: 'active' | 'revoked' | 'expired';
}

export interface DeclarationBenefit {
  id: string;
  declaration_id: string;
  user_id: string;
  purchase_id: string;
  store_id: string | null;
  bonus_pct: number;
  ad_limit_bonus: number;
  daily_start_cap_bonus: number;
  applied_ad_limit: number;
  applied_daily_start_cap: number;
  status: DeclarationBenefitStatus;
  applied_at: string | null;
  expires_at: string | null;
  reversed_at: string | null;
  created_at: string;
}

export interface ParticipationSummary {
  currency: string;
  participation_enabled: boolean;
  declaration_enabled: boolean;
  settings: {
    threshold_pct: number;
    fee_pct: number;
    bonus_pct: number;
    near_limit_pct: number;
    period_days: number;
  };
  week: { start: string; end: string };
  weekly_total: number;
  estimated_fee: number;
  purchases: ParticipationPurchase[];
  declarations: DeclarationRecord[];
  declaration_payments: DeclarationPayment[];
  purchase_payments: ParticipationPayment[];
  seals: DeclarationSeal[];
  benefits: DeclarationBenefit[];
}

export interface AdminParticipationRow {
  purchase_id: string;
  user_id: string;
  user_name: string;
  user_email: string;
  plan_code: string;
  plan_name: string;
  amount_local: number;
  currency: string;
  return_accrued: number;
  threshold_amount: number;
  threshold_pct: number;
  percent_achieved: number;
  declaration_status: DeclarationUiStatus;
  status: ParticipationPurchaseStatus;
  created_at: string;
  purchase_payment: ParticipationPayment | null;
  latest_declaration: DeclarationRecord | null;
  latest_payment: DeclarationPayment | null;
  latest_seal: DeclarationSeal | null;
  latest_benefit: DeclarationBenefit | null;
}

export interface DeclarationSettings {
  participation_enabled: boolean;
  declaration_enabled: boolean;
  participation_requires_kyc: boolean;
  declaration_threshold_pct: number;
  declaration_fee_pct: number;
  declaration_bonus_pct: number;
  declaration_near_limit_pct: number;
  declaration_period_days: number;
  updated_at?: string;
}

export interface CommunitySettings {
  community_required: boolean;
  community_min_members: number;
  updated_at?: string;
}
