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
  phone: string | null;
  created_at: string;
}

export interface SessionUser extends Profile {
  roles: Role[];
  isAdmin: boolean;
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
  is_house?: boolean;
}

export interface StoreMember {
  store_id: string;
  user_id: string;
  role: 'owner' | 'manager';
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
  created_at: string;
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
  reference: string;
  paid_on: string | null;
  proof_path: string | null;
  bank_account_id: string | null;
  bank_name?: string | null;
  bank_account_number?: string | null;
  bank_holder?: string | null;
  bank_currency?: string | null;
  status: JoinStatus;
  review_reason: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
  plan_code?: string | null;
  period_months?: number;
  period_start?: string | null;
  period_end?: string | null;
}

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
  created_at: string;
  submitted_at: string | null;
  approved_at: string | null;
  metrics: AdMetrics;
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
  created_at: string;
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
  obligations: StoreFinancialObligation[];
}
