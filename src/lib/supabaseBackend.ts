import { createClient, type SupabaseClient } from '@supabase/supabase-js';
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
  SiteMedia,
  SiteMediaSlot,
  SiteStat,
  SiteVideo,
  VideoCatalog,
  AffiliateSummary,
  CompanyPartner,
  CompanyProfile,
  PackageCooldown,
  CurrencyRate,
  PublicPlatformTerms,
  OfficialAppSettings,
  StorePayoutBeneficiary,
  StorePaymentReport,
  StorePaymentReportPreview,
  AdminStorePaymentReport,
  StoreCompliance,
  AdminStoreCompliance,
  PaymentCycleClosure,
  PaymentCycleOverview,
  StoreComplianceStatus,
  ExternalManagerPublic,
  ExternalAdRequestCreated,
  ExternalManagerData,
  ExternalManagerSettings,
  ExternalPayoutMethod,
  AdminExternalAds,
  AdImportExtracted,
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
import { DEFAULT_CURRENCY, publicUrl, supabaseConfig } from './config';
import { isAppRuntime } from './runtime';
import { compressImageFile, compressProofFile, compressProfilePhoto, MAX_KYC_FILE_BYTES } from './imageCompression';
import { normalizeVideoUrl } from './validation';

const EMPTY_METRICS: AdMetrics = {
  impressions: 0,
  starts: 0,
  completions: 0,
  abandonments: 0,
  complaints: 0,
  avg_watched_seconds: 0,
};

type Row = Record<string, unknown>;

function fail(error: { message: string; code?: string } | null): never {
  const message = error?.message ?? 'Operação não concluída.';
  throw new ApiError(message, error?.code);
}

function mapMetrics(value: unknown): AdMetrics {
  if (!value || typeof value !== 'object') return { ...EMPTY_METRICS };
  const m = value as Row;
  return {
    impressions: Number(m.impressions ?? 0),
    starts: Number(m.starts ?? 0),
    completions: Number(m.completions ?? 0),
    abandonments: Number(m.abandonments ?? 0),
    complaints: Number(m.complaints ?? 0),
    avg_watched_seconds: Number(m.avg_watched_seconds ?? 0),
  };
}

function mapAd(row: Row): Ad {
  return {
    id: String(row.id),
    store_id: String(row.store_id),
    store_name: String(row.store_name ?? ''),
    store_slug: String(row.store_slug ?? ''),
    title: String(row.title ?? ''),
    description: String(row.description ?? ''),
    video_url: String(row.video_url ?? ''),
    category: String(row.category ?? ''),
    price: Number(row.price ?? 0),
    currency: String(row.currency ?? DEFAULT_CURRENCY),
    status: row.status as Ad['status'],
    rejection_reason: (row.rejection_reason as string | null) ?? null,
    task_type: (row.task_type as Ad['task_type']) ?? 'view',
    task_reward_usd: row.task_reward_usd == null ? null : Number(row.task_reward_usd),
    created_at: String(row.created_at),
    submitted_at: (row.submitted_at as string | null) ?? null,
    approved_at: (row.approved_at as string | null) ?? null,
    metrics: mapMetrics(row.metrics),
  };
}

function mapStore(row: Row): Store {
  return {
    id: String(row.id),
    owner_id: String(row.owner_id),
    owner_name: String(row.owner_name ?? ''),
    name: String(row.name ?? ''),
    slug: String(row.slug ?? ''),
    description: String(row.description ?? ''),
    country: String(row.country ?? ''),
    status: row.status as Store['status'],
    ad_limit: Number(row.ad_limit ?? 0),
    active_ads: Number(row.active_ads ?? 0),
    created_at: String(row.created_at),
    plan_code: (row.plan_code as string | null) ?? null,
    subscription_started_at: (row.subscription_started_at as string | null) ?? null,
    subscription_expires_at: (row.subscription_expires_at as string | null) ?? null,
    daily_start_cap: Number(row.daily_start_cap ?? 50),
    ...(typeof row.is_house === 'boolean' ? { is_house: row.is_house } : {}),
    community_status: (row.community_status as Store['community_status']) ?? null,
    community_type: (row.community_type as Store['community_type']) ?? null,
    community_url: (row.community_url as string | null) ?? null,
    community_name: (row.community_name as string | null) ?? null,
    members_declared: row.members_declared == null ? null : Number(row.members_declared),
    members_confirmed: row.members_confirmed == null ? null : Number(row.members_confirmed),
    community_review_reason: (row.community_review_reason as string | null) ?? null,
  };
}


function mapSiteMedia(row: Row): SiteMedia {
  return {
    id: String(row.id),
    slot: row.slot as SiteMediaSlot,
    title: String(row.title ?? ''),
    subtitle: String(row.subtitle ?? ''),
    image_url: String(row.image_url ?? ''),
    link_url: row.link_url ? String(row.link_url) : null,
    sort_order: Number(row.sort_order ?? 0),
    is_active: Boolean(row.is_active),
    created_at: String(row.created_at ?? ''),
    updated_at: String(row.updated_at ?? ''),
  };
}

function mapOfficialApp(row: Row): OfficialAppSettings {
  return {
    url: (row.url as string | null | undefined) ?? null,
    version: String(row.version ?? ''),
    enabled: Boolean(row.enabled),
    updated_at: (row.updated_at as string | undefined) ?? undefined,
  };
}

function mapSiteStat(row: Row): SiteStat {
  return {
    id: String(row.id),
    label_pt: String(row.label_pt ?? ''),
    label_en: String(row.label_en ?? ''),
    label_fr: String(row.label_fr ?? ''),
    value: String(row.value ?? ''),
    suffix: String(row.suffix ?? ''),
    sort_order: Number(row.sort_order ?? 0),
    is_active: Boolean(row.is_active),
    created_at: String(row.created_at ?? ''),
    updated_at: String(row.updated_at ?? ''),
  };
}

function mapSiteVideo(row: Row): SiteVideo {
  return {
    id: String(row.id),
    youtube_url: String(row.youtube_url ?? ''),
    title: String(row.title ?? ''),
    subtitle: String(row.subtitle ?? ''),
    sort_order: Number(row.sort_order ?? 0),
    is_active: Boolean(row.is_active),
    autoplay: Boolean(row.autoplay),
    created_at: String(row.created_at ?? ''),
    updated_at: String(row.updated_at ?? ''),
  };
}

export class SupabaseBackend implements TikTokCashPayApi {
  readonly mode = 'supabase' as const;
  private client: SupabaseClient;
  private authListeners = new Set<(user: SessionUser | null) => void>();

  constructor() {
    this.client = createClient(supabaseConfig.url, supabaseConfig.key, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        flowType: 'pkce',
      },
      global: {
        headers: { 'x-app-runtime': isAppRuntime ? 'installed' : 'web' },
      },
    });
    this.client.auth.onAuthStateChange((_event, session) => {
      if (!session?.user) {
        this.emitAuth(null);
        return;
      }
      void this.loadUser(session.user.id)
        .then((user) => this.emitAuth(user))
        .catch(() => undefined);
    });
  }

  private emitAuth(user: SessionUser | null): void {
    for (const listener of this.authListeners) listener(user);
  }

  onAuthStateChange(callback: (user: SessionUser | null) => void): () => void {
    this.authListeners.add(callback);
    return () => this.authListeners.delete(callback);
  }

  private async loadUser(userId: string): Promise<SessionUser> {
    const [{ data: profile, error }, { data: roles }] = await Promise.all([
      this.client.from('profiles').select('*').eq('id', userId).single(),
      this.client.from('user_roles').select('role').eq('user_id', userId),
    ]);
    if (error) fail(error);
    const list = ((roles ?? []) as { role: Role }[]).map((r) => r.role);
    const p = profile as Profile;
    return { ...p, roles: list, isStaff: list.length > 0, isAdmin: list.includes('admin') };
  }

  async signInWithFacebook(): Promise<void> {
    const { error } = await this.client.auth.signInWithOAuth({
      provider: 'facebook',
      options: {
        redirectTo: `${publicUrl}/app`,
        scopes: 'email public_profile',
      },
    });
    if (error) fail(error);
  }

  async signIn(email: string, password: string): Promise<SessionUser> {
    const { data, error } = await this.client.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
    if (error) fail(error);
    if (!data.user) throw new ApiError('Sessão não criada.', 'unauthorized');
    return this.loadUser(data.user.id);
  }

  async signUp(
    fullName: string,
    email: string,
    password: string,
    country: string,
    profile?: SignUpProfile,
  ): Promise<SessionUser> {
    const { data, error } = await this.client.auth.signUp({
      email: email.trim().toLowerCase(),
      password,
      options: {
        emailRedirectTo: `${publicUrl}/entrar`,
        data: {
          full_name: fullName.trim(),
          country,
          currency: profile?.currency ?? '',
          iban: profile?.iban ?? '',
          bank_name: profile?.bank_name ?? '',
          iban_holder: profile?.iban_holder ?? '',
          referral_code: profile?.referral_code ?? '',
          terms_accepted: profile?.terms_accepted ?? false,
          age_confirmed: profile?.age_confirmed ?? false,
          terms_version: profile?.terms_version ?? '2026-12-15',
        },
      },
    });
    if (error) fail(error);
    if (!data.user) throw new ApiError('Não foi possível criar a conta.', 'signup_failed');
    if (!data.session) {
      throw new ApiError('Conta criada. Confirme o email antes de entrar.', 'confirm_email');
    }
    return this.loadUser(data.user.id);
  }

  async signOut(): Promise<void> {
    await this.client.auth.signOut();
  }

  async getSession(): Promise<SessionUser | null> {
    const { data, error } = await this.client.auth.getSession();
    if (error) fail(error);
    if (!data.session?.user) return null;
    return this.loadUser(data.session.user.id);
  }

  async resetPassword(email: string): Promise<void> {
    const { error } = await this.client.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
      redirectTo: `${publicUrl}/redefinir-password`,
    });
    if (error) fail(error);
  }

  async updatePassword(password: string): Promise<void> {
    const { error } = await this.client.auth.updateUser({ password });
    if (error) fail(error);
  }

  async changePassword(currentPassword: string, newPassword: string): Promise<void> {
    const { data, error: sessionError } = await this.client.auth.getUser();
    if (sessionError) fail(sessionError);
    if (!data.user?.email) throw new ApiError('Sessão sem email. Entre novamente.', 'unauthorized');

    const { error: authError } = await this.client.auth.signInWithPassword({
      email: data.user.email,
      password: currentPassword,
    });
    if (authError) {
      if (authError.code === 'invalid_credentials') {
        throw new ApiError('A palavra-passe atual está incorreta.', 'invalid_credentials');
      }
      fail(authError);
    }

    const { error } = await this.client.auth.updateUser({ password: newPassword });
    if (error) fail(error);
  }

  async resendConfirmation(email: string): Promise<void> {
    const { error } = await this.client.auth.resend({
      type: 'signup',
      email: email.trim().toLowerCase(),
      options: { emailRedirectTo: `${publicUrl}/entrar` },
    });
    if (error) fail(error);
  }

  async mfaStatus(): Promise<MfaStatus> {
    const [{ data: factors, error: factorsError }, { data: level, error: levelError }] = await Promise.all([
      this.client.auth.mfa.listFactors(),
      this.client.auth.mfa.getAuthenticatorAssuranceLevel(),
    ]);
    if (factorsError) fail(factorsError);
    if (levelError) fail(levelError);
    return {
      currentLevel: level?.currentLevel ?? null,
      nextLevel: level?.nextLevel ?? null,
      factors: (factors?.all ?? []).map((factor) => ({
        id: factor.id,
        friendly_name: factor.friendly_name ?? null,
        factor_type: factor.factor_type,
        status: factor.status,
        created_at: factor.created_at,
      })),
    };
  }

  async enrollMfa(): Promise<MfaEnrollment> {
    const { data, error } = await this.client.auth.mfa.enroll({
      factorType: 'totp',
      friendlyName: `TikTok CashPay ${new Date().toISOString().slice(0, 10)}`,
    });
    if (error) fail(error);
    if (!data?.totp) throw new ApiError('Não foi possível iniciar a configuração MFA.', 'mfa_failed');
    return {
      id: data.id,
      qr_code: data.totp.qr_code,
      secret: data.totp.secret,
      uri: data.totp.uri,
    };
  }

  async verifyMfa(factorId: string, code: string): Promise<void> {
    const { data: challenge, error: challengeError } = await this.client.auth.mfa.challenge({ factorId });
    if (challengeError) fail(challengeError);
    const { error } = await this.client.auth.mfa.verify({
      factorId,
      challengeId: challenge.id,
      code: code.trim(),
    });
    if (error) fail(error);
  }

  async unenrollMfa(factorId: string): Promise<void> {
    const { error } = await this.client.auth.mfa.unenroll({ factorId });
    if (error) fail(error);
  }

  async updateProfile(patch: {
    full_name: string;
    country: string;
    phone: string | null;
    iban?: string | null;
    bank_name?: string | null;
    iban_holder?: string | null;
  }): Promise<SessionUser> {
    const { data: auth } = await this.client.auth.getUser();
    if (!auth.user) throw new ApiError('Sessão expirada.', 'unauthorized');
    const { error } = await this.client.from('profiles').update(patch).eq('id', auth.user.id);
    if (error) fail(error);
    return this.loadUser(auth.user.id);
  }

  async listSiteMedia(): Promise<SiteMedia[]> {
    const { data, error } = await this.client
      .from('site_media')
      .select('*')
      .eq('is_active', true)
      .order('sort_order');
    if (error) fail(error);
    return ((data ?? []) as Row[]).map(mapSiteMedia);
  }

  async adminSiteMedia(): Promise<SiteMedia[]> {
    const { data, error } = await this.client.from('site_media').select('*').order('sort_order');
    if (error) fail(error);
    return ((data ?? []) as Row[]).map(mapSiteMedia);
  }

  async uploadSiteImage(file: File): Promise<string> {
    const prepared = file.type.startsWith('image/')
      ? await compressImageFile(file, { maxBytes: 1.5 * 1024 * 1024, maxDimension: 1600, quality: 0.8, format: 'webp' })
      : file;
    const extension = prepared.name.split('.').pop()?.toLowerCase() || 'jpg';
    const path = `${Date.now()}-${crypto.randomUUID()}.${extension}`;
    const { error } = await this.client.storage.from('site-media').upload(path, prepared, {
      contentType: prepared.type,
      upsert: false,
    });
    if (error) fail(error);
    const { data } = this.client.storage.from('site-media').getPublicUrl(path);
    return data.publicUrl;
  }

  async uploadSiteVideo(file: File): Promise<string> {
    const extension = file.name.split('.').pop()?.toLowerCase() || 'mp4';
    if (!['mp4', 'webm', 'ogv'].includes(extension)) {
      throw new ApiError('Selecione um ficheiro MP4, WebM ou OGV.', 'invalid_file');
    }
    if (file.size > 50 * 1024 * 1024) {
      throw new ApiError('O vídeo não pode exceder 50 MB.', 'invalid_file');
    }
    const path = `${Date.now()}-${crypto.randomUUID()}.${extension}`;
    const contentType = file.type || (extension === 'ogv' ? 'video/ogg' : `video/${extension}`);
    const { error } = await this.client.storage.from('site-videos').upload(path, file, {
      contentType,
      upsert: false,
    });
    if (error) fail(error);
    const { data } = this.client.storage.from('site-videos').getPublicUrl(path);
    return data.publicUrl;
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
    const payload = { ...input, updated_at: new Date().toISOString() };
    if (input.id) {
      const { data, error } = await this.client
        .from('site_media')
        .update(payload)
        .eq('id', input.id)
        .select('*')
        .single();
      if (error) fail(error);
      return mapSiteMedia(data as Row);
    }
    const { id: _ignored, ...insert } = payload;
    const { data, error } = await this.client.from('site_media').insert(insert).select('*').single();
    if (error) fail(error);
    return mapSiteMedia(data as Row);
  }

  async deleteSiteMedia(id: string): Promise<void> {
    const { error } = await this.client.from('site_media').delete().eq('id', id);
    if (error) fail(error);
  }

  async listSiteStats(): Promise<SiteStat[]> {
    const { data, error } = await this.client
      .from('site_stats')
      .select('*')
      .eq('is_active', true)
      .order('sort_order');
    if (error) fail(error);
    return ((data ?? []) as Row[]).map(mapSiteStat);
  }

  async adminSiteStats(): Promise<SiteStat[]> {
    const { data, error } = await this.client.from('site_stats').select('*').order('sort_order');
    if (error) fail(error);
    return ((data ?? []) as Row[]).map(mapSiteStat);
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
    const payload = { ...input, updated_at: new Date().toISOString() };
    if (input.id) {
      const { data, error } = await this.client
        .from('site_stats')
        .update(payload)
        .eq('id', input.id)
        .select('*')
        .single();
      if (error) fail(error);
      return mapSiteStat(data as Row);
    }
    const { id: _ignored, ...insert } = payload;
    const { data, error } = await this.client.from('site_stats').insert(insert).select('*').single();
    if (error) fail(error);
    return mapSiteStat(data as Row);
  }

  async deleteSiteStat(id: string): Promise<void> {
    const { error } = await this.client.from('site_stats').delete().eq('id', id);
    if (error) fail(error);
  }

  async listSiteVideos(): Promise<SiteVideo[]> {
    const { data, error } = await this.client
      .from('site_videos')
      .select('*')
      .eq('is_active', true)
      .order('sort_order');
    if (error) fail(error);
    return ((data ?? []) as Row[]).map(mapSiteVideo);
  }

  async adminSiteVideos(): Promise<SiteVideo[]> {
    const { data, error } = await this.client.from('site_videos').select('*').order('sort_order');
    if (error) fail(error);
    return ((data ?? []) as Row[]).map(mapSiteVideo);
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
    const payload = { ...input, youtube_url: videoUrl, updated_at: new Date().toISOString() };
    if (input.id) {
      const { data, error } = await this.client
        .from('site_videos')
        .update(payload)
        .eq('id', input.id)
        .select('*')
        .single();
      if (error) fail(error);
      return mapSiteVideo(data as Row);
    }
    const { id: _ignored, ...insert } = payload;
    const { data, error } = await this.client.from('site_videos').insert(insert).select('*').single();
    if (error) fail(error);
    return mapSiteVideo(data as Row);
  }

  async deleteSiteVideo(id: string): Promise<void> {
    const { error } = await this.client.from('site_videos').delete().eq('id', id);
    if (error) fail(error);
  }

  async adminVideoCatalog(): Promise<VideoCatalog> {
    const { data, error } = await this.client.rpc('admin_video_catalog');
    if (error) fail(error);
    const payload = (data ?? {}) as { platform?: Row[]; store?: Row[] };
    return {
      platform: (payload.platform ?? []).map(mapSiteVideo),
      store: (payload.store ?? []).map(mapAd),
    };
  }

  async listStores(filters: StoreFilters = {}): Promise<Store[]> {
    let query = this.client.from('v_public_stores').select('*');
    if (filters.country) query = query.eq('country', filters.country);
    if (filters.query) query = query.or(`name.ilike.%${filters.query}%,description.ilike.%${filters.query}%`);
    const { data, error } = await query.order('name');
    if (error) fail(error);
    return ((data ?? []) as Row[]).map(mapStore);
  }

  async getStoreBySlug(slug: string): Promise<Store | null> {
    const { data, error } = await this.client.from('v_public_stores').select('*').eq('slug', slug).maybeSingle();
    if (error) fail(error);
    return data ? mapStore(data as Row) : null;
  }

  async listAds(filters: AdFilters = {}): Promise<Ad[]> {
    let query = this.client.from('v_public_ads').select('*');
    if (filters.category) query = query.eq('category', filters.category);
    if (filters.country) query = query.eq('store_country', filters.country);
    if (filters.storeId) query = query.eq('store_id', filters.storeId);
    if (filters.store) query = query.eq('store_slug', filters.store);
    if (filters.query) query = query.or(`title.ilike.%${filters.query}%,description.ilike.%${filters.query}%`);
    const { data, error } = await query.order('created_at', { ascending: false });
    if (error) fail(error);
    return ((data ?? []) as Row[]).map(mapAd);
  }

  async getAd(id: string): Promise<Ad | null> {
    const { data, error } = await this.client.from('v_public_ads').select('*').eq('id', id).maybeSingle();
    if (error) fail(error);
    return data ? mapAd(data as Row) : null;
  }

  async myStores(): Promise<Store[]> {
    const { data, error } = await this.client.from('v_my_stores').select('*').order('created_at', { ascending: false });
    if (error) fail(error);
    return ((data ?? []) as Row[]).map(mapStore);
  }

  async myJoinPayments(): Promise<JoinPayment[]> {
    const { data, error } = await this.client
      .from('v_join_payments')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) fail(error);
    return ((data ?? []) as Row[]).map((row) => ({
      id: String(row.id),
      store_id: String(row.store_id),
      store_name: String(row.store_name ?? ''),
      requested_by: String(row.requested_by),
      amount_usd: Number(row.amount_usd ?? 0),
      currency: String(row.currency ?? 'USD'),
      amount_local: row.amount_local == null ? null : Number(row.amount_local),
      local_currency: (row.local_currency as string | null) ?? null,
      exchange_rate: row.exchange_rate == null ? null : Number(row.exchange_rate),
      reference: String(row.reference ?? ''),
      paid_on: (row.paid_on as string | null) ?? null,
      proof_path: (row.proof_path as string | null) ?? null,
      bank_account_id: (row.bank_account_id as string | null) ?? null,
      payment_method: (row.payment_method as string | null) ?? null,
      coupon_id: (row.coupon_id as string | null) ?? null,
      waived_amount_usd: row.waived_amount_usd == null ? null : Number(row.waived_amount_usd),
      community_status: (row.community_status as JoinPayment['community_status']) ?? null,
      community_url: (row.community_url as string | null) ?? null,
      members_declared: row.members_declared == null ? null : Number(row.members_declared),
      members_confirmed: row.members_confirmed == null ? null : Number(row.members_confirmed),
      status: row.status as JoinPayment['status'],
      review_reason: (row.review_reason as string | null) ?? null,
      reviewed_by: (row.reviewed_by as string | null) ?? null,
      reviewed_at: (row.reviewed_at as string | null) ?? null,
      created_at: String(row.created_at),
      plan_code: (row.plan_code as string | null) ?? null,
      period_months: Number(row.period_months ?? 6),
      period_start: (row.period_start as string | null) ?? null,
      period_end: (row.period_end as string | null) ?? null,
    }));
  }

  async proofUrl(path: string): Promise<string | null> {
    const { data, error } = await this.client.storage.from('join-proofs').createSignedUrl(path, 300);
    if (error) fail(error);
    return data?.signedUrl ?? null;
  }

  async validateStoreCoupon(code: string): Promise<StoreCouponValidation> {
    const { data, error } = await this.client.rpc('validate_store_coupon', {
      p_code: code.trim().toUpperCase(),
    });
    if (error) fail(error);
    return (data ?? { valid: false }) as StoreCouponValidation;
  }

  async myStoreCommunity(storeId: string): Promise<StoreCommunity | null> {
    const { data, error } = await this.client.rpc('my_store_community', { p_store_id: storeId });
    if (error) fail(error);
    return (data as StoreCommunity | null) ?? null;
  }

  async adminStoreCommunities(): Promise<StoreCommunityAdminRow[]> {
    const { data, error } = await this.client.rpc('admin_store_communities');
    if (error) fail(error);
    return (data ?? []) as StoreCommunityAdminRow[];
  }

  async reviewStoreCommunity(
    storeId: string,
    decision: 'approved' | 'rejected' | 'under_review',
    confirmedMembers: number | null,
    reason: string,
  ): Promise<void> {
    const { error } = await this.client.rpc('admin_review_community', {
      p_store_id: storeId,
      p_decision: decision,
      p_confirmed_members: confirmedMembers,
      p_reason: reason,
    });
    if (error) fail(error);
  }

  async adminStoreCoupons(): Promise<StoreCoupon[]> {
    const { data, error } = await this.client.rpc('admin_store_coupons');
    if (error) fail(error);
    return (data ?? []) as StoreCoupon[];
  }

  async saveStoreCoupon(payload: StoreCouponPayload): Promise<StoreCoupon> {
    const { data, error } = await this.client.rpc('admin_save_store_coupon', {
      p_id: payload.id ?? null,
      p_code: payload.code,
      p_description: payload.description,
      p_max_uses: payload.max_uses,
      p_starts_at: payload.starts_at,
      p_ends_at: payload.ends_at,
      p_is_active: payload.is_active,
    });
    if (error) fail(error);
    return data as StoreCoupon;
  }

  async adminStoreCouponRedemptions(couponId: string): Promise<StoreCouponRedemption[]> {
    const { data, error } = await this.client.rpc('admin_store_coupon_redemptions', {
      p_coupon_id: couponId,
    });
    if (error) fail(error);
    return (data ?? []) as StoreCouponRedemption[];
  }

  async adminCommunitySettings(): Promise<CommunitySettings> {
    const { data, error } = await this.client.rpc('admin_community_settings');
    if (error) fail(error);
    return data as CommunitySettings;
  }

  async saveCommunitySettings(required: boolean, minMembers: number): Promise<CommunitySettings> {
    const { data, error } = await this.client.rpc('admin_save_community_settings', {
      p_required: required,
      p_min_members: minMembers,
    });
    if (error) fail(error);
    return data as CommunitySettings;
  }

  async publicParticipationPlans(): Promise<ParticipationPlan[]> {
    const { data, error } = await this.client.rpc('public_participation_plans');
    if (error) fail(error);
    return (data ?? []) as ParticipationPlan[];
  }

  async publicStoreParticipationOffers(storeId?: string): Promise<ParticipationStoreOffer[]> {
    const { data, error } = await this.client.rpc('public_store_participation_offers', {
      p_store_id: storeId ?? null,
    });
    if (error) fail(error);
    return (data ?? []) as ParticipationStoreOffer[];
  }

  async myParticipationSummary(): Promise<ParticipationSummary> {
    const { data, error } = await this.client.rpc('my_participation_summary');
    if (error) fail(error);
    return data as ParticipationSummary;
  }

  private async uploadParticipationProof(
    bucket: 'participation-proofs' | 'declaration-proofs',
    name: string,
    file: File,
  ): Promise<string> {
    const { data: authData } = await this.client.auth.getUser();
    const userId = authData.user?.id;
    if (!userId) throw new ApiError('Sessão necessária.', 'unauthorized');
    const path = `${userId}/${Date.now()}-${name.replace(/[^\w.-]+/g, '_')}`;
    const prepared = await compressProofFile(file);
    const { error } = await this.client.storage.from(bucket).upload(path, prepared, { upsert: false });
    if (error) fail(error);
    return path;
  }

  async purchaseParticipationPlan(payload: ParticipationPurchasePayload): Promise<ParticipationPurchase> {
    const proofPath = payload.proof_file
      ? await this.uploadParticipationProof('participation-proofs', payload.proof_name, payload.proof_file)
      : `pending/${payload.proof_name}`;
    const { data, error } = await this.client.rpc('purchase_participation_plan', {
      p_plan_id: payload.plan_id,
      p_reference: payload.reference,
      p_paid_on: payload.paid_on,
      p_proof_path: proofPath,
      p_accept_terms: true,
    });
    if (error) fail(error);
    const row = data as Row;
    return {
      ...(row as unknown as ParticipationPurchase),
      declaration_status: 'not_eligible',
      percent_achieved: 0,
      remaining_to_threshold: Number(row.threshold_amount ?? 0),
      latest_declaration: null,
    };
  }

  async purchaseParticipationFromStore(payload: StoreParticipationPurchasePayload): Promise<ParticipationPurchase> {
    const proofPath = payload.proof_file
      ? await this.uploadParticipationProof('participation-proofs', payload.proof_name, payload.proof_file)
      : `pending/${payload.proof_name}`;
    const { data, error } = await this.client.rpc('purchase_participation_from_store', {
      p_offer_id: payload.offer_id,
      p_reference: payload.reference,
      p_paid_on: payload.paid_on,
      p_proof_path: proofPath,
      p_accept_terms: true,
    });
    if (error) fail(error);
    const row = data as Row;
    return {
      ...(row as unknown as ParticipationPurchase),
      declaration_status: 'not_eligible',
      percent_achieved: 0,
      remaining_to_threshold: Number(row.threshold_amount ?? 0),
      latest_declaration: null,
    };
  }

  async storeVaultSummary(storeId: string): Promise<StoreVaultSummary> {
    const { data, error } = await this.client.rpc('store_vault_summary', {
      p_store_id: storeId,
    });
    if (error) fail(error);
    return data as StoreVaultSummary;
  }

  async storeSetTiktokChannel(storeId: string, url: string): Promise<Store> {
    const { data, error } = await this.client.rpc('store_set_tiktok_channel', {
      p_store_id: storeId,
      p_url: url,
    });
    if (error) fail(error);
    return data as Store;
  }

  async storeParticipationOffers(storeId: string): Promise<ParticipationStoreOffer[]> {
    return this.publicStoreParticipationOffers(storeId);
  }

  async adminStoreVaultSettings(): Promise<StoreVaultSettings> {
    const { data, error } = await this.client.rpc('admin_store_vault_settings');
    if (error) fail(error);
    return data as StoreVaultSettings;
  }

  async updateStoreVaultSettings(settings: Omit<StoreVaultSettings, 'updated_at'>): Promise<StoreVaultSettings> {
    const { data, error } = await this.client.rpc('admin_update_store_vault_settings', {
      p_declaration_pct: settings.declaration_pct,
      p_clients_pct: settings.clients_pct,
      p_profit_pct: settings.profit_pct,
      p_return_multiplier: settings.return_multiplier,
      p_free_ad_fee_usd: settings.free_ad_fee_usd,
    });
    if (error) fail(error);
    return data as StoreVaultSettings;
  }

  async saveStoreParticipationOffer(payload: StoreParticipationOfferPayload): Promise<ParticipationStoreOffer> {
    const { data, error } = await this.client.rpc('store_save_participation_offer', {
      p_store_id: payload.store_id,
      p_plan_id: payload.plan_id,
      p_resale_amount: payload.resale_amount,
      p_currency: payload.currency,
      p_commission_pct: payload.commission_pct,
      p_is_active: payload.is_active,
    });
    if (error) fail(error);
    const offer = data as Row;
    return {
      id: String(offer.id),
      store_id: String(offer.store_id),
      store_name: '',
      store_slug: '',
      plan_id: String(offer.plan_id),
      plan_code: '',
      plan_name: '',
      plan_description: '',
      resale_amount: Number(offer.resale_amount ?? 0),
      currency: String(offer.currency ?? ''),
      commission_pct: Number(offer.commission_pct ?? 0),
      return_multiplier: 2,
      duration_days: 0,
      threshold_pct: 420,
      fee_pct: 15,
      bonus_pct: 18,
    };
  }

  async submitParticipationDeclaration(payload: DeclarationPayload): Promise<DeclarationRecord> {
    const proofPath = payload.proof_file
      ? await this.uploadParticipationProof('declaration-proofs', payload.proof_name, payload.proof_file)
      : `pending/${payload.proof_name}`;
    const { data, error } = await this.client.rpc('submit_participation_declaration', {
      p_purchase_id: payload.purchase_id,
      p_period_start: payload.period_start,
      p_period_end: payload.period_end,
      p_reference: payload.reference,
      p_paid_on: payload.paid_on,
      p_proof_path: proofPath,
    });
    if (error) fail(error);
    return data as DeclarationRecord;
  }

  async participationProofUrl(path: string): Promise<string | null> {
    const { data, error } = await this.client.storage.from('participation-proofs').createSignedUrl(path, 300);
    if (error) fail(error);
    return data?.signedUrl ?? null;
  }

  async declarationProofUrl(path: string): Promise<string | null> {
    const { data, error } = await this.client.storage.from('declaration-proofs').createSignedUrl(path, 300);
    if (error) fail(error);
    return data?.signedUrl ?? null;
  }

  async adminDeclarationSettings(): Promise<DeclarationSettings> {
    const { data, error } = await this.client.rpc('admin_declaration_settings');
    if (error) fail(error);
    const row = (data ?? {}) as Row;
    return {
      participation_enabled: Boolean(row.participation_enabled),
      declaration_enabled: Boolean(row.declaration_enabled),
      participation_requires_kyc: Boolean(row.participation_requires_kyc),
      declaration_threshold_pct: Number(row.declaration_threshold_pct ?? 420),
      declaration_fee_pct: Number(row.declaration_fee_pct ?? 15),
      declaration_bonus_pct: Number(row.declaration_bonus_pct ?? 18),
      declaration_near_limit_pct: Number(row.declaration_near_limit_pct ?? 80),
      declaration_period_days: Number(row.declaration_period_days ?? 10),
      updated_at: (row.updated_at as string | undefined) ?? undefined,
    };
  }

  async updateDeclarationSettings(settings: Omit<DeclarationSettings, 'updated_at'>): Promise<void> {
    const { error } = await this.client.rpc('admin_update_declaration_settings', {
      p_participation_enabled: settings.participation_enabled,
      p_declaration_enabled: settings.declaration_enabled,
      p_requires_kyc: settings.participation_requires_kyc,
      p_threshold_pct: settings.declaration_threshold_pct,
      p_fee_pct: settings.declaration_fee_pct,
      p_bonus_pct: settings.declaration_bonus_pct,
      p_near_limit_pct: settings.declaration_near_limit_pct,
      p_period_days: settings.declaration_period_days,
    });
    if (error) fail(error);
  }

  async adminParticipationPlans(): Promise<ParticipationPlan[]> {
    const { data, error } = await this.client.rpc('admin_participation_plans');
    if (error) fail(error);
    return (data ?? []) as ParticipationPlan[];
  }

  async saveParticipationPlan(payload: ParticipationPlanPayload): Promise<ParticipationPlan> {
    const { data, error } = await this.client.rpc('admin_save_participation_plan', {
      p_id: payload.id ?? null,
      p_code: payload.code,
      p_name: payload.name,
      p_description: payload.description,
      p_price_usd: payload.price_usd,
      p_participation_pct: payload.participation_pct,
      p_threshold_pct: payload.declaration_threshold_pct,
      p_fee_pct: payload.declaration_fee_pct,
      p_bonus_pct: payload.declaration_bonus_pct,
      p_ad_limit: payload.ad_limit,
      p_daily_start_cap: payload.daily_start_cap,
      p_duration_days: payload.duration_days,
      p_terms_version: payload.terms_version,
      p_is_active: payload.is_active,
      p_sort_order: payload.sort_order,
    });
    if (error) fail(error);
    return data as ParticipationPlan;
  }

  async adminParticipationOverview(): Promise<AdminParticipationRow[]> {
    const { data, error } = await this.client.rpc('admin_participation_overview');
    if (error) fail(error);
    return (data ?? []) as AdminParticipationRow[];
  }

  async reviewParticipationPayment(
    paymentId: string,
    decision: 'confirmed' | 'rejected',
    reason: string,
  ): Promise<void> {
    const { error } = await this.client.rpc('admin_review_participation_payment', {
      p_payment_id: paymentId,
      p_decision: decision,
      p_reason: reason,
    });
    if (error) fail(error);
  }

  async creditParticipationReturn(
    purchaseId: string,
    amount: number,
    description: string,
    idempotencyKey: string,
  ): Promise<void> {
    const { error } = await this.client.rpc('admin_credit_participation_return', {
      p_purchase_id: purchaseId,
      p_amount: amount,
      p_description: description,
      p_idempotency_key: idempotencyKey,
    });
    if (error) fail(error);
  }

  async reviewDeclarationPayment(
    declarationId: string,
    decision: 'confirmed' | 'rejected',
    reason: string,
  ): Promise<void> {
    const { error } = await this.client.rpc('admin_review_declaration_payment', {
      p_declaration_id: declarationId,
      p_decision: decision,
      p_reason: reason,
    });
    if (error) fail(error);
  }

  async expireDeclarationBenefits(): Promise<number> {
    const { data, error } = await this.client.rpc('admin_expire_declaration_benefits');
    if (error) fail(error);
    return Number(data ?? 0);
  }

  async joinBankAvailability(country: string, currency?: string): Promise<boolean> {
    const { data, error } = await this.client.rpc('public_join_bank_availability', {
      p_country: country,
      p_currency: currency ?? null,
    });
    if (error) fail(error);
    return Boolean(data);
  }

  async assignedJoinBankAccount(storeId: string): Promise<PlatformBankAccount | null> {
    const { data, error } = await this.client.rpc('join_payment_bank_account', { p_store_id: storeId });
    if (error) fail(error);
    return (data as PlatformBankAccount | null) ?? null;
  }

  async reserveJoinBankAccount(
    storeId: string,
    method: 'iban' | 'multicaixa',
  ): Promise<PlatformBankAccount | null> {
    const { data, error } = await this.client.rpc('reserve_join_bank_account', {
      p_store_id: storeId,
      p_method: method,
    });
    if (error) fail(error);
    return (data as PlatformBankAccount | null) ?? null;
  }

  async requestStore(input: NewStoreInput): Promise<Store> {
    const { data, error } = await this.client.rpc('create_store_request_v3', {
      p_name: input.name,
      p_description: input.description,
      p_country: input.country,
      p_plan_code: input.plan_code ?? 'loja_semestral',
      p_community_type: input.community_type ?? null,
      p_community_url: input.community_url?.trim() || null,
      p_community_name: input.community_name?.trim() || null,
      p_community_members: input.community_members ?? 0,
      p_community_authorized: input.community_authorized ?? false,
      p_coupon_code: input.coupon_code?.trim().toUpperCase() || null,
    });
    if (error) fail(error);
    return mapStore(data as Row);
  }

  async submitJoinProof(storeId: string, payload: JoinProofPayload): Promise<JoinPayment> {
    let proofPath = `pending/${storeId}/${payload.proof_name}`;
    if (payload.proof_file) {
      const path = `${storeId}/${Date.now()}-${payload.proof_name.replace(/[^\w.-]+/g, '_')}`;
      const prepared = await compressProofFile(payload.proof_file);
      const { error: uploadError } = await this.client.storage
        .from('join-proofs')
        .upload(path, prepared, { upsert: false });
      if (uploadError) fail(uploadError);
      proofPath = path;
    }
    const { data, error } = await this.client.rpc('submit_join_proof', {
      p_store_id: storeId,
      p_reference: payload.reference,
      p_paid_on: payload.paid_on,
      p_proof_path: proofPath,
      p_bank_account_id: payload.bank_account_id,
    });
    if (error) fail(error);
    return data as JoinPayment;
  }

  async storeDashboard(storeId: string): Promise<StoreDashboard> {
    const { data, error } = await this.client.rpc('store_dashboard', { p_store_id: storeId });
    if (error) fail(error);
    const payload = data as Row;
    return {
      store: mapStore(payload.store as Row),
      ads_active: Number(payload.ads_active ?? 0),
      ads_pending: Number(payload.ads_pending ?? 0),
      sales_confirmed: Number(payload.sales_confirmed ?? 0),
      sales_total: Number(payload.sales_total ?? 0),
      currency: String(payload.currency ?? DEFAULT_CURRENCY),
      payout_status: (payload.payout_status as PayoutAccount['status'] | null) ?? null,
      subscription_active: payload.subscription_active === undefined ? true : Boolean(payload.subscription_active),
      subscription_started_at: (payload.subscription_started_at as string | null) ?? null,
      subscription_expires_at: (payload.subscription_expires_at as string | null) ?? null,
    };
  }

  async updateStore(storeId: string, patch: { name: string; description: string; country: string }): Promise<Store> {
    const { data, error } = await this.client.rpc('store_update', {
      p_store_id: storeId,
      p_name: patch.name,
      p_description: patch.description,
      p_country: patch.country,
    });
    if (error) fail(error);
    return mapStore(data as Row);
  }

  async listStoreAds(storeId: string): Promise<Ad[]> {
    const { data, error } = await this.client.rpc('store_ads', { p_store_id: storeId });
    if (error) fail(error);
    return ((data ?? []) as Row[]).map(mapAd);
  }

  async createAd(storeId: string, payload: AdPayload): Promise<Ad> {
    const { data, error } = await this.client.rpc('store_create_ad', {
      p_store_id: storeId,
      p_title: payload.title,
      p_description: payload.description,
      p_video_url: payload.video_url,
      p_category: payload.category,
      p_price: payload.price,
      p_currency: payload.currency,
    });
    if (error) fail(error);
    return mapAd(data as Row);
  }

  async updateAd(adId: string, payload: AdPayload): Promise<Ad> {
    const { data, error } = await this.client.rpc('store_update_ad', {
      p_ad_id: adId,
      p_title: payload.title,
      p_description: payload.description,
      p_video_url: payload.video_url,
      p_category: payload.category,
      p_price: payload.price,
      p_currency: payload.currency,
    });
    if (error) fail(error);
    return mapAd(data as Row);
  }

  async submitAd(adId: string): Promise<Ad> {
    const { data, error } = await this.client.rpc('store_submit_ad', { p_ad_id: adId });
    if (error) fail(error);
    return mapAd(data as Row);
  }

  async setAdStatus(adId: string, status: 'paused' | 'active' | 'archived' | 'draft'): Promise<Ad> {
    const { data, error } = await this.client.rpc('store_set_ad_status', { p_ad_id: adId, p_status: status });
    if (error) fail(error);
    return mapAd(data as Row);
  }

  async listSales(storeId: string): Promise<Sale[]> {
    const { data, error } = await this.client
      .from('store_sales')
      .select('*, ads(title)')
      .eq('store_id', storeId)
      .order('created_at', { ascending: false });
    if (error) fail(error);
    return ((data ?? []) as Row[]).map((row) => ({
      id: String(row.id),
      store_id: String(row.store_id),
      ad_id: (row.ad_id as string | null) ?? null,
      ad_title: (row.ads as Row | null)?.title ? String((row.ads as Row).title) : null,
      buyer_name: String(row.buyer_name ?? ''),
      buyer_contact: String(row.buyer_contact ?? ''),
      amount: Number(row.amount ?? 0),
      currency: String(row.currency ?? DEFAULT_CURRENCY),
      status: row.status as Sale['status'],
      note: (row.note as string | null) ?? null,
      created_at: String(row.created_at),
      updated_at: String(row.updated_at),
    }));
  }

  async createSale(storeId: string, payload: SalePayload): Promise<Sale> {
    const { data, error } = await this.client.rpc('store_create_sale', {
      p_store_id: storeId,
      p_ad_id: payload.ad_id,
      p_buyer_name: payload.buyer_name,
      p_buyer_contact: payload.buyer_contact,
      p_amount: payload.amount,
      p_currency: payload.currency,
      p_note: payload.note,
    });
    if (error) fail(error);
    return data as Sale;
  }

  async updateSaleStatus(saleId: string, status: Sale['status']): Promise<Sale> {
    const { data, error } = await this.client.rpc('store_set_sale_status', {
      p_sale_id: saleId,
      p_status: status,
    });
    if (error) fail(error);
    return data as Sale;
  }

  async getPayoutAccount(storeId: string): Promise<PayoutAccount | null> {
    const { data, error } = await this.client
      .from('store_payout_accounts')
      .select('*')
      .eq('store_id', storeId)
      .maybeSingle();
    if (error) fail(error);
    return (data as PayoutAccount | null) ?? null;
  }

  async submitPayoutAccount(storeId: string, payload: PayoutPayload): Promise<PayoutAccount> {
    const { data, error } = await this.client.rpc('store_submit_payout_account', {
      p_store_id: storeId,
      p_bank_name: payload.bank_name,
      p_account_holder: payload.account_holder,
      p_country: payload.country,
      p_currency: payload.currency,
      p_account_number: payload.account_number,
    });
    if (error) fail(error);
    return data as PayoutAccount;
  }

  async storeMetrics(storeId: string): Promise<StoreMetrics[]> {
    const { data, error } = await this.client.rpc('store_metrics', { p_store_id: storeId });
    if (error) fail(error);
    return (data ?? []) as StoreMetrics[];
  }

  async adminOverview(): Promise<AdminOverview> {
    const { data, error } = await this.client.rpc('admin_overview');
    if (error) fail(error);
    return data as AdminOverview;
  }

  async adminStores(): Promise<Store[]> {
    const { data, error } = await this.client.from('v_admin_stores').select('*').order('created_at', { ascending: false });
    if (error) fail(error);
    return ((data ?? []) as Row[]).map(mapStore);
  }

  async adminJoinPayments(): Promise<JoinPayment[]> {
    const { data, error } = await this.client.rpc('admin_join_payments');
    if (error) fail(error);
    return (data ?? []) as JoinPayment[];
  }

  async reviewJoinPayment(paymentId: string, decision: 'confirmed' | 'rejected', reason: string): Promise<void> {
    const { error } = await this.client.rpc('admin_review_join', {
      p_payment_id: paymentId,
      p_decision: decision,
      p_reason: reason,
    });
    if (error) fail(error);
  }

  async renewSubscription(storeId: string, months: number, reason: string): Promise<void> {
    const { error } = await this.client.rpc('admin_renew_subscription', {
      p_store_id: storeId,
      p_months: months,
      p_reason: reason,
    });
    if (error) fail(error);
  }

  async createHouseStore(input: NewStoreInput): Promise<Store> {
    const { data, error } = await this.client.rpc('admin_create_house_store', {
      p_name: input.name,
      p_description: input.description,
      p_country: input.country,
    });
    if (error) fail(error);
    return mapStore(data as Row);
  }

  async setStoreDistribution(storeId: string, dailyStartCap: number, isHouse: boolean, reason: string): Promise<void> {
    const { error } = await this.client.rpc('admin_set_store_distribution', {
      p_store_id: storeId,
      p_daily_start_cap: dailyStartCap,
      p_is_house: isHouse,
      p_reason: reason,
    });
    if (error) fail(error);
  }

  async setStoreStatus(storeId: string, status: 'active' | 'suspended' | 'closed', reason: string): Promise<void> {
    const { error } = await this.client.rpc('admin_set_store_status', {
      p_store_id: storeId,
      p_status: status,
      p_reason: reason,
    });
    if (error) fail(error);
  }

  async setStoreAdLimit(storeId: string, limit: number, reason: string): Promise<void> {
    const { error } = await this.client.rpc('admin_set_ad_limit', {
      p_store_id: storeId,
      p_limit: limit,
      p_reason: reason,
    });
    if (error) fail(error);
  }

  async adminBankAccounts(): Promise<PlatformBankAccount[]> {
    const { data, error } = await this.client.from('platform_bank_accounts').select('*').order('country');
    if (error) fail(error);
    return (data ?? []) as PlatformBankAccount[];
  }

  async saveBankAccount(payload: BankAccountPayload): Promise<PlatformBankAccount> {
    const { data, error } = await this.client.rpc('admin_save_bank_account', { p_payload: payload });
    if (error) fail(error);
    return data as PlatformBankAccount;
  }

  async setBankAccountStatus(id: string, status: 'active' | 'inactive'): Promise<void> {
    const { error } = await this.client.rpc('admin_set_bank_status', { p_id: id, p_status: status });
    if (error) fail(error);
  }

  async plans(): Promise<SubscriptionPlan[]> {
    const { data, error } = await this.client
      .from('subscription_plans')
      .select('*')
      .eq('is_active', true)
      .order('price_usd');
    if (error) fail(error);
    return (data ?? []) as SubscriptionPlan[];
  }

  async publicCurrencyRates(): Promise<CurrencyRate[]> {
    const { data, error } = await this.client.rpc('public_currency_rates');
    if (error) fail(error);
    return ((data ?? []) as Row[]).map((row) => ({
      currency: String(row.currency),
      units_per_usd: Number(row.units_per_usd),
    }));
  }

  async publicPlatformTerms(): Promise<PublicPlatformTerms> {
    const { data, error } = await this.client.rpc('public_platform_terms');
    if (error) fail(error);
    const row = (data ?? {}) as Row;
    return {
      auto_reward_enabled: Boolean(row.auto_reward_enabled),
      reward_per_complete_usd: Number(row.reward_per_complete_usd ?? 0),
      store_charge_per_complete_usd: Number(row.store_charge_per_complete_usd ?? 0),
      withdrawal_limit_usd: Number(row.withdrawal_limit_usd ?? 0),
      withdrawal_fee_pct: Number(row.withdrawal_fee_pct ?? 0),
      withdrawal_sla_hours: Number(row.withdrawal_sla_hours ?? 0),
      kyc_verification_fee_usd: row.kyc_verification_fee_usd == null ? undefined : Number(row.kyc_verification_fee_usd),
      terms_version: (row.terms_version as string | undefined) ?? undefined,
      privacy_version: (row.privacy_version as string | undefined) ?? undefined,
      kyc_required_for_withdrawal: row.kyc_required_for_withdrawal == null ? undefined : Boolean(row.kyc_required_for_withdrawal),
      email_confirmation_required:
        row.email_confirmation_required == null ? undefined : Boolean(row.email_confirmation_required),
      community_required: row.community_required == null ? undefined : Boolean(row.community_required),
      community_min_members: row.community_min_members == null ? undefined : Number(row.community_min_members),
      participation_enabled: row.participation_enabled == null ? undefined : Boolean(row.participation_enabled),
      declaration_enabled: row.declaration_enabled == null ? undefined : Boolean(row.declaration_enabled),
      participation_requires_kyc:
        row.participation_requires_kyc == null ? undefined : Boolean(row.participation_requires_kyc),
      declaration_threshold_pct:
        row.declaration_threshold_pct == null ? undefined : Number(row.declaration_threshold_pct),
      declaration_fee_pct: row.declaration_fee_pct == null ? undefined : Number(row.declaration_fee_pct),
      declaration_bonus_pct: row.declaration_bonus_pct == null ? undefined : Number(row.declaration_bonus_pct),
      declaration_near_limit_pct:
        row.declaration_near_limit_pct == null ? undefined : Number(row.declaration_near_limit_pct),
      declaration_period_days:
        row.declaration_period_days == null ? undefined : Number(row.declaration_period_days),
      official_app_url: (row.official_app_url as string | null | undefined) ?? null,
      official_app_version: (row.official_app_version as string | undefined) ?? undefined,
      official_app_enabled:
        row.official_app_enabled == null ? undefined : Boolean(row.official_app_enabled),
      official_app_updated_at: (row.official_app_updated_at as string | undefined) ?? undefined,
    };
  }

  async adminOfficialApp(): Promise<OfficialAppSettings> {
    const { data, error } = await this.client.rpc('admin_official_app_settings');
    if (error) fail(error);
    return mapOfficialApp(data as Row);
  }

  async adminSaveOfficialApp(input: { url: string; version: string; enabled: boolean }): Promise<OfficialAppSettings> {
    const { data, error } = await this.client.rpc('admin_save_official_app_settings', {
      p_url: input.url,
      p_version: input.version,
      p_enabled: input.enabled,
    });
    if (error) fail(error);
    return mapOfficialApp(data as Row);
  }

  async uploadOfficialApp(file: File): Promise<string> {
    if (!file.name.toLowerCase().endsWith('.apk')) {
      throw new ApiError('Selecione um ficheiro .apk.', 'invalid_file');
    }
    if (file.size > 100 * 1024 * 1024) {
      throw new ApiError('O APK não pode exceder 100 MB.', 'invalid_file');
    }
    const path = `official/tiktok-cashpay-${Date.now()}.apk`;
    const { error } = await this.client.storage.from('official-app').upload(path, file, {
      contentType: 'application/vnd.android.package-archive',
      upsert: false,
    });
    if (error) fail(error);
    const { data } = this.client.storage.from('official-app').getPublicUrl(path);
    return data.publicUrl;
  }

  async adminPlans(): Promise<SubscriptionPlan[]> {
    const { data, error } = await this.client.rpc('admin_plans');
    if (error) fail(error);
    return (data ?? []) as SubscriptionPlan[];
  }

  async savePlan(payload: PlanPayload): Promise<SubscriptionPlan> {
    const { data, error } = await this.client.rpc('admin_save_plan', {
      p_code: payload.code,
      p_name: payload.name,
      p_description: payload.description,
      p_price_usd: payload.price_usd,
      p_period_months: payload.period_months,
      p_daily_start_cap: payload.daily_start_cap,
      p_ad_limit: payload.ad_limit,
      p_retention_pct: payload.retention_pct,
      p_priority: payload.priority,
      p_max_stores: payload.max_stores,
      p_features: payload.features,
      p_is_active: payload.is_active,
      p_is_featured: payload.is_featured,
    });
    if (error) fail(error);
    return data as SubscriptionPlan;
  }

  async packages(): Promise<AdPackage[]> {
    const { data, error } = await this.client
      .from('ad_packages')
      .select('*')
      .eq('is_active', true)
      .order('sort_order');
    if (error) fail(error);
    return (data ?? []) as AdPackage[];
  }

  async adminPackages(): Promise<AdPackage[]> {
    const { data, error } = await this.client.rpc('admin_packages');
    if (error) fail(error);
    return (data ?? []) as AdPackage[];
  }

  async savePackage(payload: PackagePayload): Promise<AdPackage> {
    const { data, error } = await this.client.rpc('admin_save_package', {
      p_id: payload.id ?? null,
      p_code: payload.code,
      p_name: payload.name,
      p_description: payload.description,
      p_price_amount: payload.price_amount,
      p_currency: payload.currency,
      p_total_views: payload.total_views,
      p_daily_views: payload.daily_views,
      p_duration_days: payload.duration_days,
      p_reward_per_view_usd: payload.reward_per_view_usd,
      p_is_active: payload.is_active,
      p_sort_order: payload.sort_order,
      p_price_assistant: payload.price_assistant ?? true,
    });
    if (error) fail(error);
    return data as AdPackage;
  }

  async storePackageOffers(storeId: string): Promise<StorePackageOffer[]> {
    const { data, error } = await this.client
      .from('store_package_offers')
      .select('*')
      .eq('store_id', storeId)
      .order('created_at');
    if (error) fail(error);
    return (data ?? []) as StorePackageOffer[];
  }

  async publicPackageOffers(): Promise<StorePackageOffer[]> {
    const { data, error } = await this.client
      .from('store_package_offers')
      .select('*')
      .eq('is_active', true)
      .order('resale_amount');
    if (error) fail(error);
    return (data ?? []) as StorePackageOffer[];
  }

  async saveStorePackageOffer(payload: StorePackageOfferPayload): Promise<StorePackageOffer> {
    const { data, error } = await this.client.rpc('store_save_package_offer', {
      p_store_id: payload.store_id,
      p_package_id: payload.package_id,
      p_resale_amount: payload.resale_amount,
      p_currency: payload.currency,
      p_commission_pct: payload.commission_pct,
      p_is_active: payload.is_active,
    });
    if (error) fail(error);
    return data as StorePackageOffer;
  }

  async storePaymentAccount(storeId: string): Promise<PayoutAccount | null> {
    const { data, error } = await this.client.rpc('public_store_payment_account', { p_store_id: storeId });
    if (error) fail(error);
    return (data as PayoutAccount | null) ?? null;
  }

  async purchasePackage(payload: PackagePurchasePayload): Promise<PackagePurchase> {
    if (!payload.proof_file) throw new ApiError('Anexe o comprovativo.', 'proof_required');
    const { data: userData, error: userError } = await this.client.auth.getUser();
    if (userError || !userData.user) throw new ApiError('Sessão necessária.', 'auth_required');
    const path = `${userData.user.id}/${Date.now()}-${payload.proof_name.replace(/[^\w.-]+/g, '_')}`;
    const prepared = await compressProofFile(payload.proof_file);
    const { error: uploadError } = await this.client.storage
      .from('package-proofs')
      .upload(path, prepared, { upsert: false });
    if (uploadError) fail(uploadError);
    const { data, error } = await this.client.rpc('purchase_package_v2', {
      p_store_id: payload.store_id,
      p_package_id: payload.package_id,
      p_reference: payload.reference,
      p_paid_on: payload.paid_on,
      p_proof_path: path,
      p_ad_id: payload.ad_id,
    });
    if (error) fail(error);
    return data as PackagePurchase;
  }

  async myPackagePurchases(): Promise<PackagePurchase[]> {
    const { data, error } = await this.client.rpc('my_package_purchases');
    if (error) fail(error);
    return (data ?? []) as PackagePurchase[];
  }

  async myPackageCooldowns(): Promise<PackageCooldown[]> {
    const { data, error } = await this.client.rpc('my_package_cooldowns');
    if (error) fail(error);
    return (data ?? []) as PackageCooldown[];
  }

  async storePackagePurchases(storeId: string): Promise<PackagePurchase[]> {
    const { data, error } = await this.client.rpc('store_package_purchases', { p_store_id: storeId });
    if (error) fail(error);
    return (data ?? []) as PackagePurchase[];
  }

  async reviewPackagePurchase(
    purchaseId: string,
    decision: 'confirmed' | 'rejected',
    reason: string,
  ): Promise<PackagePurchase> {
    const { data, error } = await this.client.rpc('review_package_purchase', {
      p_purchase_id: purchaseId,
      p_decision: decision,
      p_reason: reason,
    });
    if (error) fail(error);
    return data as PackagePurchase;
  }

  async packageProofUrl(path: string): Promise<string | null> {
    const { data, error } = await this.client.storage.from('package-proofs').createSignedUrl(path, 300);
    if (error) fail(error);
    return data?.signedUrl ?? null;
  }

  async adminModerationQueue(): Promise<Ad[]> {
    const { data, error } = await this.client.rpc('admin_moderation_queue');
    if (error) fail(error);
    return ((data ?? []) as Row[]).map(mapAd);
  }

  async reviewAd(adId: string, decision: 'approved' | 'rejected' | 'changes_requested', reason: string): Promise<void> {
    const { error } = await this.client.rpc('admin_review_ad', {
      p_ad_id: adId,
      p_decision: decision,
      p_reason: reason,
    });
    if (error) fail(error);
  }

  async getDistributionRules(): Promise<DistributionRules> {
    const { data, error } = await this.client.from('distribution_rules').select('*').eq('id', 1).single();
    if (error) fail(error);
    return data as DistributionRules;
  }

  async saveDistributionRules(patch: Omit<DistributionRules, 'updated_at'>): Promise<DistributionRules> {
    const { data, error } = await this.client.rpc('admin_save_distribution_rules', { p_payload: patch });
    if (error) fail(error);
    return data as DistributionRules;
  }

  async adminDistributions(limit = 100): Promise<DistributionEventRow[]> {
    const { data, error } = await this.client.rpc('admin_distributions', { p_limit: limit });
    if (error) fail(error);
    return (data ?? []) as DistributionEventRow[];
  }

  async adminAudit(): Promise<AuditLog[]> {
    const { data, error } = await this.client.rpc('admin_audit_logs', { p_limit: 200 });
    if (error) fail(error);
    return (data ?? []) as AuditLog[];
  }

  async adminPayouts(): Promise<PayoutAccount[]> {
    const { data, error } = await this.client.from('store_payout_accounts').select('*').order('updated_at', {
      ascending: false,
    });
    if (error) fail(error);
    return (data ?? []) as PayoutAccount[];
  }

  async reviewPayoutAccount(id: string, decision: 'verified' | 'rejected', reason: string): Promise<void> {
    const { error } = await this.client.rpc('admin_review_payout_account', {
      p_id: id,
      p_decision: decision,
      p_reason: reason,
    });
    if (error) fail(error);
  }

  async linkViewerRef(ref: string): Promise<void> {
    const { error } = await this.client.rpc('link_viewer_ref', { p_ref: ref });
    if (error) fail(error);
  }

  async myActivity(limit = 50): Promise<ActivityEvent[]> {
    const { data, error } = await this.client.rpc('my_activity', { p_limit: limit });
    if (error) fail(error);
    return (data ?? []) as ActivityEvent[];
  }

  async adminStaff(): Promise<StaffMember[]> {
    const { data, error } = await this.client.rpc('admin_staff');
    if (error) fail(error);
    return (data ?? []) as StaffMember[];
  }

  async grantStaffRole(email: string, role: Role): Promise<void> {
    const { error } = await this.client.rpc('admin_grant_role', { p_email: email, p_role: role });
    if (error) fail(error);
  }

  async revokeStaffRole(userId: string, role: Role): Promise<void> {
    const { error } = await this.client.rpc('admin_revoke_role', { p_user_id: userId, p_role: role });
    if (error) fail(error);
  }

  async adminReports(): Promise<AdminReports> {
    const { data, error } = await this.client.rpc('admin_reports');
    if (error) fail(error);
    return data as AdminReports;
  }

  async adminFinanceSummary(): Promise<FinanceSummary> {
    const { data, error } = await this.client.rpc('admin_finance_summary');
    if (error) fail(error);
    return data as FinanceSummary;
  }

  async adminPackageFinanceReport(from?: string, to?: string): Promise<PackageFinanceReport> {
    const { data, error } = await this.client.rpc('admin_package_finance_report', {
      p_from: from || null,
      p_to: to || null,
    });
    if (error) fail(error);
    return data as PackageFinanceReport;
  }

  async adminStoreDeclarations(status?: 'pending' | 'paid' | 'cancelled'): Promise<AdminStoreDeclaration[]> {
    const { data, error } = await this.client.rpc('admin_store_declarations', {
      p_status: status ?? null,
    });
    if (error) fail(error);
    return (data ?? []) as AdminStoreDeclaration[];
  }

  async adminPayStoreDeclaration(id: string, reference: string): Promise<void> {
    const { error } = await this.client.rpc('admin_pay_store_declaration', {
      p_declaration_id: id,
      p_reference: reference,
      p_paid_on: new Date().toISOString().slice(0, 10),
    });
    if (error) fail(error);
  }

  async adminFundStoreClients(storeId: string, amount: number, currency: string, reference: string): Promise<void> {
    const { error } = await this.client.rpc('admin_fund_store_clients', {
      p_store_id: storeId,
      p_amount: amount,
      p_currency: currency,
      p_reference: reference,
    });
    if (error) fail(error);
  }

  async adminStoreDebtNotice(storeId: string): Promise<StoreDebtNotice> {
    const { data, error } = await this.client.rpc('admin_store_debt_notice', { p_store_id: storeId });
    if (error) fail(error);
    return data as StoreDebtNotice;
  }

  async transferToReserve(amount: number, reason: string, currency = 'USD'): Promise<void> {
    const { error } = await this.client.rpc('admin_transfer_to_reserve', {
      p_amount: amount,
      p_reason: reason,
      p_currency: currency,
    });
    if (error) fail(error);
  }

  async createStoreObligation(payload: StoreObligationPayload): Promise<void> {
    const { error } = await this.client.rpc('admin_create_store_obligation', {
      p_store_id: payload.store_id,
      p_kind: payload.kind,
      p_amount: payload.amount,
      p_currency: payload.currency,
      p_due_date: payload.due_date || null,
      p_description: payload.description,
    });
    if (error) fail(error);
  }

  async setStoreObligationStatus(
    id: string,
    status: 'approved' | 'paid' | 'cancelled',
    reason: string,
  ): Promise<void> {
    const { error } = await this.client.rpc('admin_set_store_obligation_status', {
      p_id: id,
      p_status: status,
      p_reason: reason,
    });
    if (error) fail(error);
  }

  async storeFinance(storeId: string): Promise<StoreFinance> {
    const { data, error } = await this.client.rpc('store_finance', { p_store_id: storeId });
    if (error) fail(error);
    return data as StoreFinance;
  }

  async storePayoutBeneficiaries(storeId: string): Promise<StorePayoutBeneficiary[]> {
    const { data, error } = await this.client.rpc('store_payout_beneficiaries', { p_store_id: storeId });
    if (error) fail(error);
    return (data ?? []) as StorePayoutBeneficiary[];
  }

  async storeMarkUserPaymentPaid(
    storeId: string,
    obligationId: string,
    reference: string,
    proof: File | string,
  ): Promise<void> {
    const rows = await this.storePayoutBeneficiaries(storeId);
    if (!rows.some((row) => row.obligation_id === obligationId)) {
      throw new ApiError('Pagamento não encontrado nesta loja.', 'not_found');
    }
    if (typeof proof === 'string') throw new ApiError('Anexe o comprovativo do pagamento.', 'proof_required');
    const prepared = await compressProofFile(proof);
    const path = `${storeId}/${obligationId}/${Date.now()}-${proof.name.replace(/[^\w.-]+/g, '_')}`;
    const { error: uploadError } = await this.client.storage
      .from('user-payment-proofs')
      .upload(path, prepared, { upsert: false });
    if (uploadError) fail(uploadError);
    const { error } = await this.client.rpc('store_mark_user_payment_paid', {
      p_obligation_id: obligationId,
      p_reference: reference.trim(),
      p_proof_path: path,
    });
    if (error) fail(error);
  }

  async storePaymentReports(storeId: string): Promise<StorePaymentReport[]> {
    const { data, error } = await this.client.rpc('store_payment_reports', { p_store_id: storeId });
    if (error) fail(error);
    return (data ?? []) as StorePaymentReport[];
  }

  async previewStorePaymentReport(
    storeId: string,
    periodStart: string,
    periodEnd: string,
  ): Promise<StorePaymentReportPreview> {
    const { data, error } = await this.client.rpc('preview_store_payment_report', {
      p_store_id: storeId,
      p_period_start: periodStart,
      p_period_end: periodEnd,
    });
    if (error) fail(error);
    return data as StorePaymentReportPreview;
  }

  async submitStorePaymentReport(
    storeId: string,
    periodStart: string,
    periodEnd: string,
    notes: string,
  ): Promise<StorePaymentReport> {
    const { data, error } = await this.client.rpc('submit_store_payment_report', {
      p_store_id: storeId,
      p_period_start: periodStart,
      p_period_end: periodEnd,
      p_notes: notes.trim(),
    });
    if (error) fail(error);
    return data as StorePaymentReport;
  }

  async adminStorePaymentReports(): Promise<AdminStorePaymentReport[]> {
    const { data, error } = await this.client.rpc('admin_store_payment_reports');
    if (error) fail(error);
    return (data ?? []) as AdminStorePaymentReport[];
  }

  async reviewStorePaymentReport(
    id: string,
    decision: 'approved' | 'rejected',
    reason: string,
  ): Promise<void> {
    const { error } = await this.client.rpc('admin_review_store_payment_report', {
      p_id: id,
      p_decision: decision,
      p_reason: reason.trim(),
    });
    if (error) fail(error);
  }

  async reconcileStorePaymentReport(id: string, reason: string): Promise<PaymentCycleClosure> {
    const { data, error } = await this.client.rpc('admin_reconcile_store_payment_report', {
      p_id: id,
      p_reason: reason.trim(),
    });
    if (error) fail(error);
    return data as PaymentCycleClosure;
  }

  async paymentCycleOverview(): Promise<PaymentCycleOverview> {
    const { data, error } = await this.client.rpc('admin_payment_cycle_overview');
    if (error) fail(error);
    return data as PaymentCycleOverview;
  }

  async storeCompliance(storeId: string): Promise<StoreCompliance> {
    const { data, error } = await this.client.rpc('store_compliance', { p_store_id: storeId });
    if (error) fail(error);
    return data as StoreCompliance;
  }

  async adminStoreCompliances(): Promise<AdminStoreCompliance[]> {
    const { data, error } = await this.client.rpc('admin_store_compliances');
    if (error) fail(error);
    return (data ?? []) as AdminStoreCompliance[];
  }

  async adminSetStoreCompliance(
    storeId: string,
    status: StoreComplianceStatus,
    reason: string,
  ): Promise<StoreCompliance> {
    const { data, error } = await this.client.rpc('admin_set_store_compliance', {
      p_store_id: storeId,
      p_status: status,
      p_reason: reason.trim(),
    });
    if (error) fail(error);
    return data as StoreCompliance;
  }

  async adminRefreshStoreCompliance(): Promise<{ checked: number; marked_overdue: number; cleared: number }> {
    const { data, error } = await this.client.rpc('admin_refresh_store_compliance');
    if (error) fail(error);
    return data as { checked: number; marked_overdue: number; cleared: number };
  }

  async myAffiliate(): Promise<AffiliateSummary> {
    const { data, error } = await this.client.rpc('my_affiliate');
    if (error) fail(error);
    return data as AffiliateSummary;
  }

  async publicExternalManager(slug: string): Promise<ExternalManagerPublic> {
    const { data, error } = await this.client.rpc('public_external_manager', { p_slug: slug });
    if (error) fail(error);
    return data as ExternalManagerPublic;
  }

  async createExternalAdRequest(
    slug: string,
    payload: ExternalAdRequestPayload,
  ): Promise<ExternalAdRequestCreated> {
    const { data, error } = await this.client.rpc('create_external_ad_request', {
      p_slug: slug,
      p_company_name: payload.company_name,
      p_contact_name: payload.contact_name,
      p_contact_email: payload.contact_email,
      p_contact_phone: payload.contact_phone,
      p_video_url: payload.video_url,
      p_company_description: payload.company_description,
      p_products_description: payload.products_description,
      p_benefits: payload.benefits,
      p_location: payload.location,
      p_extra_info: payload.extra_info,
    });
    if (error) fail(error);
    return data as ExternalAdRequestCreated;
  }

  async submitExternalAdPayment(
    requestId: string,
    publicToken: string,
    payload: ExternalAdPaymentPayload,
  ): Promise<void> {
    const safeName = payload.proof_name.replace(/[^\w.-]+/g, '_');
    const path = `${requestId}/${publicToken}/${Date.now()}-${safeName}`;
    const prepared = await compressProofFile(payload.proof_file);
    const { error: uploadError } = await this.client.storage
      .from('external-ad-proofs')
      .upload(path, prepared, { upsert: false });
    if (uploadError) fail(uploadError);
    const { error } = await this.client.rpc('submit_external_ad_payment', {
      p_request_id: requestId,
      p_public_token: publicToken,
      p_method_id: payload.method_id,
      p_reference: payload.reference,
      p_paid_on: payload.paid_on,
      p_proof_path: path,
    });
    if (error) {
      // Erros de rede podem acontecer depois do commit; só apaga quando o servidor rejeitou.
      if (error.code) {
        await this.client.storage.from('external-ad-proofs').remove([path]);
      }
      fail(error);
    }
  }

  async externalAdProofUrl(path: string): Promise<string | null> {
    const { data, error } = await this.client.storage
      .from('external-ad-proofs')
      .createSignedUrl(path, 300);
    if (error) fail(error);
    return data?.signedUrl ?? null;
  }

  async myExternalAds(storeId: string): Promise<ExternalManagerData> {
    const { data, error } = await this.client.rpc('my_external_ads', { p_store_id: storeId });
    if (error) fail(error);
    return data as ExternalManagerData;
  }

  async importAdFromUrl(sourceUrl: string): Promise<AdImportResult> {
    const { data: job, error: createError } = await this.client.rpc('create_ad_import_job', {
      p_source_url: sourceUrl.trim(),
    });
    if (createError) fail(createError);
    const { data, error } = await this.client.functions.invoke('ai-ad-import', {
      body: { job_id: (job as { id: string }).id },
    });
    if (error) {
      let message = error.message || 'Não foi possível importar a página.';
      const context = (error as { context?: Response }).context;
      if (context) {
        try {
          const body = await context.json() as { error?: string };
          if (body?.error) message = body.error;
        } catch {
          // Mantém a mensagem original quando o corpo não é JSON.
        }
      }
      throw new ApiError(message);
    }
    const payload = data as {
      job_id?: string;
      status?: string;
      model?: string | null;
      extracted?: AdImportExtracted;
      error?: string;
    } | null;
    if (!payload?.extracted || payload.status !== 'completed') {
      throw new ApiError(payload?.error || 'A IA não devolveu dados suficientes.');
    }
    const extracted = payload.extracted;
    return {
      job_id: payload.job_id ?? (job as { id: string }).id,
      status: 'completed',
      model: payload.model ?? null,
      extracted: {
        company_name: extracted.company_name ?? '',
        company_description: extracted.company_description ?? '',
        products_description: extracted.products_description ?? '',
        benefits: Array.isArray(extracted.benefits) ? extracted.benefits.filter(Boolean) : [],
        location: extracted.location ?? '',
        video_url: extracted.video_url ?? null,
        risk_flags: Array.isArray(extracted.risk_flags) ? extracted.risk_flags.filter(Boolean) : [],
      },
    };
  }

  async saveExternalManagerSettings(input: ExternalManagerSettingsInput): Promise<ExternalManagerSettings> {
    const { data, error } = await this.client.rpc('save_external_manager_settings', {
      p_payload: input,
    });
    if (error) fail(error);
    return data as ExternalManagerSettings;
  }

  async saveExternalPayoutMethod(input: ExternalPayoutMethodInput): Promise<ExternalPayoutMethod> {
    const { data, error } = await this.client.rpc('save_external_payout_method', {
      p_payload: input,
    });
    if (error) fail(error);
    return data as ExternalPayoutMethod;
  }

  async deleteExternalPayoutMethod(id: string): Promise<void> {
    const { error } = await this.client.rpc('delete_external_payout_method', { p_id: id });
    if (error) fail(error);
  }

  async managerReviewExternalPayment(
    requestId: string,
    decision: 'confirmed' | 'rejected',
    reason: string,
  ): Promise<void> {
    const { error } = await this.client.rpc('manager_review_external_payment', {
      p_request_id: requestId,
      p_decision: decision,
      p_reason: reason,
    });
    if (error) fail(error);
  }

  async adminExternalAds(): Promise<AdminExternalAds> {
    const { data, error } = await this.client.rpc('admin_external_ads');
    if (error) fail(error);
    return data as AdminExternalAds;
  }

  async adminReviewExternalAd(
    requestId: string,
    decision: 'approved' | 'rejected',
    reason: string,
  ): Promise<void> {
    const { error } = await this.client.rpc('admin_review_external_ad', {
      p_request_id: requestId,
      p_decision: decision,
      p_reason: reason,
    });
    if (error) fail(error);
  }

  async adminSaveExternalPlanLimits(code: string, limit: number, redotpay: boolean): Promise<void> {
    const { error } = await this.client.rpc('admin_save_external_plan_limits', {
      p_code: code,
      p_limit: limit,
      p_redotpay: redotpay,
    });
    if (error) fail(error);
  }

  async adminValidationSettings(): Promise<ValidationSettings> {
    const { data, error } = await this.client.rpc('admin_validation_settings');
    if (error) fail(error);
    return data as ValidationSettings;
  }

  async adminSaveValidationSettings(input: ValidationSettings): Promise<ValidationSettings> {
    const { data, error } = await this.client.rpc('admin_save_validation_settings', {
      p_payload: input,
    });
    if (error) fail(error);
    return data as ValidationSettings;
  }

  async adminSuspendUser(userId: string, days: number, reason: string): Promise<void> {
    const { error } = await this.client.rpc('admin_suspend_user', {
      p_user_id: userId,
      p_days: days,
      p_reason: reason,
    });
    if (error) fail(error);
  }

  async adminLiftSuspension(id: string): Promise<void> {
    const { error } = await this.client.rpc('admin_lift_suspension', { p_id: id });
    if (error) fail(error);
  }

  async companyProfile(): Promise<CompanyProfile> {
    const { data, error } = await this.client
      .from('company_profile')
      .select('*')
      .eq('id', 1)
      .maybeSingle();
    if (error) fail(error);
    return (data ?? {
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
      website: '',
      description: '',
      logo_url: '',
      updated_at: new Date().toISOString(),
    }) as CompanyProfile;
  }

  async companyPartners(): Promise<CompanyPartner[]> {
    const { data, error } = await this.client
      .from('company_partners')
      .select('*')
      .eq('is_active', true)
      .order('sort_order')
      .order('name');
    if (error) fail(error);
    return (data ?? []) as CompanyPartner[];
  }

  async adminCompanyProfile(): Promise<CompanyProfile> {
    const { data, error } = await this.client.rpc('admin_company_profile');
    if (error) fail(error);
    return data as CompanyProfile;
  }

  async adminSaveCompanyProfile(
    input: Omit<CompanyProfile, 'id' | 'updated_at'>,
  ): Promise<CompanyProfile> {
    const { data, error } = await this.client.rpc('admin_save_company_profile', { p_payload: input });
    if (error) fail(error);
    return data as CompanyProfile;
  }

  async adminCompanyPartners(): Promise<CompanyPartner[]> {
    const { data, error } = await this.client.rpc('admin_company_partners');
    if (error) fail(error);
    return (data ?? []) as CompanyPartner[];
  }

  async adminSaveCompanyPartner(
    input: Omit<CompanyPartner, 'id' | 'created_at' | 'updated_at'> & { id?: string },
  ): Promise<CompanyPartner> {
    const { data, error } = await this.client.rpc('admin_save_company_partner', { p_payload: input });
    if (error) fail(error);
    return data as CompanyPartner;
  }

  async adminDeleteCompanyPartner(id: string): Promise<void> {
    const { error } = await this.client.rpc('admin_delete_company_partner', { p_id: id });
    if (error) fail(error);
  }

  async myWallet(): Promise<UserWallet> {
    const { data, error } = await this.client.rpc('my_wallet');
    if (error) fail(error);
    return data as UserWallet;
  }

  async myPoints(): Promise<PointSummary> {
    const { data, error } = await this.client.rpc('my_points');
    if (error) fail(error);
    return data as PointSummary;
  }

  async myPointLedger(limit = 50): Promise<PointLedgerEntry[]> {
    const { data, error } = await this.client.rpc('my_point_ledger', { p_limit: limit });
    if (error) fail(error);
    return (data ?? []) as PointLedgerEntry[];
  }

  async requestPointBonus(method: string, details: string): Promise<PointBonusResult> {
    const { data, error } = await this.client.rpc('request_point_bonus', {
      p_method: method,
      p_details: details,
    });
    if (error) fail(error);
    return data as PointBonusResult;
  }

  async viewerPackages(): Promise<ViewerPackage[]> {
    const { data, error } = await this.client
      .from('viewer_packages')
      .select('*')
      .eq('is_active', true)
      .order('sort_order');
    if (error) fail(error);
    return (data ?? []) as ViewerPackage[];
  }

  async myViewerPackage(): Promise<ViewerPackageState> {
    const { data, error } = await this.client.rpc('my_viewer_package');
    if (error) fail(error);
    return data as ViewerPackageState;
  }

  async purchaseViewerPackage(
    packageId: string,
    reference: string,
    paidOn: string,
    proofName: string,
    proofFile: File,
  ): Promise<ViewerPackagePurchase> {
    const { data: userData, error: userError } = await this.client.auth.getUser();
    if (userError || !userData.user) throw new ApiError('Sessão necessária.', 'auth_required');
    const path = `${userData.user.id}/viewer-${Date.now()}-${proofName.replace(/[^\w.-]+/g, '_')}`;
    const prepared = await compressProofFile(proofFile);
    const { error: uploadError } = await this.client.storage
      .from('package-proofs')
      .upload(path, prepared, { upsert: false });
    if (uploadError) fail(uploadError);
    const { data, error } = await this.client.rpc('purchase_viewer_package', {
      p_package_id: packageId,
      p_reference: reference,
      p_paid_on: paidOn,
      p_proof_path: path,
    });
    if (error) {
      await this.client.storage.from('package-proofs').remove([path]);
      fail(error);
    }
    return data as ViewerPackagePurchase;
  }

  async myPaidFeedSummary(): Promise<PaidFeedSummary> {
    const { data, error } = await this.client.rpc('my_paid_feed_summary');
    if (error) fail(error);
    return data as PaidFeedSummary;
  }

  async nextPaidAd(viewerRef: string): Promise<AdSession | null> {
    const { data, error } = await this.client.rpc('next_paid_ad', { p_viewer_ref: viewerRef });
    if (error) fail(error);
    if (!data) return null;
    const payload = data as Row;
    if (!payload.ad) return null;
    return {
      ad: mapAd(payload.ad as Row),
      token: String(payload.distribution_token ?? ''),
      feed_type: 'paid',
      paid_reward_amount: payload.paid_reward_amount == null ? undefined : Number(payload.paid_reward_amount),
      paid_reward_currency: payload.paid_reward_currency == null ? undefined : String(payload.paid_reward_currency),
      remaining_today: payload.remaining_today == null ? undefined : Number(payload.remaining_today),
    };
  }

  async adminViewerPackages(): Promise<ViewerPackage[]> {
    const { data, error } = await this.client.rpc('admin_viewer_packages');
    if (error) fail(error);
    return (data ?? []) as ViewerPackage[];
  }

  async adminViewerPackagePurchases(): Promise<ViewerPackageAdminPurchase[]> {
    const { data, error } = await this.client.rpc('admin_viewer_package_purchases');
    if (error) fail(error);
    return (data ?? []) as ViewerPackageAdminPurchase[];
  }

  async adminSaveViewerPackage(input: ViewerPackageInput): Promise<ViewerPackage> {
    const { data, error } = await this.client.rpc('admin_save_viewer_package', { p_payload: input });
    if (error) fail(error);
    return data as ViewerPackage;
  }

  async adminReviewViewerPackagePurchase(
    id: string,
    decision: 'active' | 'rejected',
    reason: string,
  ): Promise<ViewerPackagePurchase> {
    const { data, error } = await this.client.rpc('admin_review_viewer_package_purchase', {
      p_id: id,
      p_decision: decision,
      p_reason: reason,
    });
    if (error) fail(error);
    return data as ViewerPackagePurchase;
  }

  async adminPaidFeedSettings(): Promise<PaidFeedSettings> {
    const { data, error } = await this.client.rpc('admin_paid_feed_settings');
    if (error) fail(error);
    return data as PaidFeedSettings;
  }

  async adminSavePaidFeedSettings(input: PaidFeedSettings): Promise<PaidFeedSettings> {
    const { data, error } = await this.client.rpc('admin_save_paid_feed_settings', {
      p_enabled: input.paid_feed_enabled,
      p_reward_aoa: input.paid_feed_reward_per_view_aoa,
      p_daily_limit: input.paid_feed_daily_limit,
    });
    if (error) fail(error);
    return data as PaidFeedSettings;
  }

  async requestWithdrawal(amount: number, method: string, details: string): Promise<void> {
    const { error } = await this.client.rpc('request_user_withdrawal', {
      p_amount: amount,
      p_method: method,
      p_details: details,
    });
    if (error) fail(error);
  }

  async myKycStatus(): Promise<KycStatus> {
    const { data, error } = await this.client.rpc('my_kyc_status');
    if (error) fail(error);
    return data as KycStatus;
  }

  async submitKyc(payload: KycSubmission): Promise<void> {
    const { error } = await this.client.rpc('submit_kyc', { p_payload: payload });
    if (error) fail(error);
  }

  async uploadKycDocument(file: File): Promise<string> {
    const { data: auth } = await this.client.auth.getUser();
    if (!auth.user) throw new ApiError('Sessão expirada.', 'unauthorized');
    const prepared = file.type.startsWith('image/') ? await compressImageFile(file, { maxBytes: MAX_KYC_FILE_BYTES }) : file;
    const extension = prepared.name.split('.').pop()?.toLowerCase() || 'pdf';
    const path = `${auth.user.id}/${Date.now()}-${crypto.randomUUID()}.${extension}`;
    const { error } = await this.client.storage.from('kyc-documents').upload(path, prepared, {
      contentType: prepared.type,
      upsert: false,
    });
    if (error) fail(error);
    return path;
  }

  async uploadKycProfilePhoto(file: File): Promise<string> {
    const { data: auth } = await this.client.auth.getUser();
    if (!auth.user) throw new ApiError('Sessão expirada.', 'unauthorized');
    const prepared = await compressProfilePhoto(file);
    const extension = prepared.name.split('.').pop()?.toLowerCase() || 'jpg';
    const path = `${auth.user.id}/profile-${Date.now()}-${crypto.randomUUID()}.${extension}`;
    const { error } = await this.client.storage.from('kyc-documents').upload(path, prepared, {
      contentType: prepared.type,
      upsert: false,
    });
    if (error) fail(error);
    return path;
  }

  async kycDocumentUrl(path: string): Promise<string> {
    const { data, error } = await this.client.storage.from('kyc-documents').createSignedUrl(path, 600);
    if (error) fail(error);
    return data.signedUrl;
  }

  async kycProfilePhotoUrl(path: string): Promise<string> {
    return this.kycDocumentUrl(path);
  }

  async deleteAccount(): Promise<void> {
    const { error } = await this.client.rpc('delete_my_account');
    if (error) fail(error);
    await this.client.auth.signOut();
  }

  async acceptLegalTerms(version: string, ageConfirmed: boolean): Promise<void> {
    const { error } = await this.client.rpc('accept_legal_terms', {
      p_terms_version: version,
      p_age_confirmed: ageConfirmed,
    });
    if (error) fail(error);
  }

  async repairViewerRef(ref: string): Promise<{ viewer_ref: string; changed: boolean }> {
    const { data, error } = await this.client.rpc('repair_viewer_ref', { p_ref: ref });
    if (error) fail(error);
    return data as { viewer_ref: string; changed: boolean };
  }

  async adminKycQueue(): Promise<AdminKycRequest[]> {
    const { data, error } = await this.client.rpc('admin_kyc_queue');
    if (error) fail(error);
    return (data ?? []) as AdminKycRequest[];
  }

  async adminReviewKyc(userId: string, status: 'verified' | 'rejected', reason: string): Promise<void> {
    const { error } = await this.client.rpc('admin_review_kyc', {
      p_user_id: userId,
      p_status: status,
      p_reason: reason,
    });
    if (error) fail(error);
  }

  async adminReserveOverview(): Promise<ReserveOverviewRow[]> {
    const { data, error } = await this.client.rpc('admin_reserve_overview');
    if (error) fail(error);
    return (data ?? []) as ReserveOverviewRow[];
  }

  async adminSecuritySettings(): Promise<SecuritySettings> {
    const { data, error } = await this.client.rpc('admin_security_settings');
    if (error) fail(error);
    return data as SecuritySettings;
  }

  async adminUpdateSecuritySettings(minWatchSeconds: number, maxHour: number, maxDay: number): Promise<void> {
    const { error } = await this.client.rpc('admin_update_security_settings', {
      p_min_watch_seconds: minWatchSeconds,
      p_max_hour: maxHour,
      p_max_day: maxDay,
    });
    if (error) fail(error);
  }

  async platformLaunchReadiness(): Promise<LaunchReadiness> {
    const { data, error } = await this.client.rpc('platform_launch_readiness');
    if (error) fail(error);
    return data as LaunchReadiness;
  }

  async adminRiskOverview(days = 30): Promise<AdminRiskOverview> {
    const { data, error } = await this.client.rpc('admin_risk_overview', { p_days: days });
    if (error) fail(error);
    return data as AdminRiskOverview;
  }

  async adminFraudWatchAccounts(): Promise<FraudWatchAccount[]> {
    const { data, error } = await this.client
      .from('fraud_watch_accounts')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) fail(error);
    return (data ?? []) as FraudWatchAccount[];
  }

  async saveFraudWatchAccount(payload: FraudWatchAccountPayload): Promise<void> {
    const { error } = await this.client.rpc('admin_save_fraud_watch_account', {
      p_id: payload.id ?? null,
      p_label: payload.label,
      p_account_hash: payload.account_hash,
      p_account_masked: payload.account_masked,
      p_bank_name: payload.bank_name,
      p_country: payload.country,
      p_currency: payload.currency,
      p_risk_level: payload.risk_level,
      p_notes: payload.notes,
    });
    if (error) fail(error);
  }

  async setFraudWatchAccountStatus(id: string, status: 'active' | 'inactive'): Promise<void> {
    const { error } = await this.client.rpc('admin_set_fraud_watch_status', {
      p_id: id,
      p_status: status,
    });
    if (error) fail(error);
  }

  async adminWalletOverview(): Promise<AdminWalletOverview> {
    const { data, error } = await this.client.rpc('admin_wallet_overview');
    if (error) fail(error);
    return data as AdminWalletOverview;
  }

  async reviewWithdrawal(
    id: string,
    status: 'under_review' | 'approved' | 'rejected',
    reason: string,
  ): Promise<void> {
    const { error } = await this.client.rpc('admin_review_user_withdrawal', {
      p_id: id,
      p_status: status,
      p_reason: reason,
    });
    if (error) fail(error);
  }

  async payWithdrawal(id: string, reference: string, reason: string): Promise<void> {
    const { error } = await this.client.rpc('admin_pay_user_withdrawal', {
      p_id: id,
      p_reference: reference,
      p_reason: reason,
    });
    if (error) fail(error);
  }

  async declareUserEarning(userId: string, amount: number, currency: string, description: string): Promise<void> {
    const { error } = await this.client.rpc('admin_declare_user_earning', {
      p_user_id: userId,
      p_amount: amount,
      p_currency: currency,
      p_description: description,
    });
    if (error) fail(error);
  }

  async rewardSettings(): Promise<RewardSettings> {
    const { data, error } = await this.client.rpc('admin_reward_settings');
    if (error) fail(error);
    return data as RewardSettings;
  }

  async updateRewardSettings(input: RewardSettings): Promise<void> {
    const { error } = await this.client.rpc('admin_update_reward_settings', {
      p_enabled: input.auto_reward_enabled,
      p_reward_usd: input.reward_per_complete_usd,
      p_store_charge_usd: input.store_charge_per_complete_usd,
      p_due_days: input.store_obligation_due_days,
    });
    if (error) fail(error);
  }

  async packageMarginPolicy(): Promise<boolean> {
    const { data, error } = await this.client.rpc('admin_package_margin_policy');
    if (error) fail(error);
    return Boolean(data);
  }

  async setPackageMarginPolicy(enforced: boolean): Promise<void> {
    const { error } = await this.client.rpc('admin_set_package_margin_policy', { p_enforced: enforced });
    if (error) fail(error);
  }

  async companyModelSettings(): Promise<CompanyModelSettings> {
    const { data, error } = await this.client.rpc('admin_company_model_settings');
    if (error) fail(error);
    return data as CompanyModelSettings;
  }

  async updateCompanyModelSettings(input: CompanyModelSettings): Promise<void> {
    const { error } = await this.client.rpc('admin_update_company_model_settings', {
      p_enabled: input.company_model_enabled,
      p_tax_pct: input.company_vault_tax_pct,
      p_participants_pct: input.company_vault_participants_pct,
      p_profit_pct: input.company_vault_profit_pct,
      p_partner_pct: input.store_partner_commission_pct,
      p_share_reward_usd: input.task_share_reward_usd,
      p_publish_reward_usd: input.task_publish_reward_usd,
      p_free_entry: input.free_entry_enabled,
      p_weekly_days: input.weekly_cycle_days,
      p_monthly_days: input.monthly_cycle_days,
      p_fee_stages: input.declaration_fee_stages,
    });
    if (error) fail(error);
  }

  async companyVaultSummary(): Promise<CompanyVaultBalance[]> {
    const { data, error } = await this.client.rpc('company_vault_summary');
    if (error) fail(error);
    return (data ?? []) as CompanyVaultBalance[];
  }

  async companyPaymentAccount(country: string): Promise<PayoutAccount | null> {
    const { data, error } = await this.client.rpc('public_company_bank_account', { p_country: country });
    if (error) fail(error);
    if (!data) return null;
    const row = data as Row;
    return {
      id: String(row.id),
      store_id: '',
      bank_name: String(row.bank_name ?? ''),
      account_holder: String(row.account_holder ?? ''),
      country: String(row.country ?? country),
      currency: String(row.currency ?? ''),
      account_number: String(row.account_number ?? ''),
      status: 'verified',
      review_reason: null,
      updated_at: String(row.updated_at ?? ''),
    };
  }

  async submitAdTaskProof(
    adId: string,
    taskType: AdTaskType,
    proofName: string,
    proofFile: File,
    note: string,
  ): Promise<AdTaskSubmission> {
    const { data: authData } = await this.client.auth.getUser();
    const userId = authData.user?.id;
    if (!userId) throw new ApiError('Sessão necessária.', 'unauthorized');
    const path = `${userId}/${Date.now()}-${proofName.replace(/[^\w.-]+/g, '_')}`;
    const prepared = await compressProofFile(proofFile);
    const { error: uploadError } = await this.client.storage.from('task-proofs').upload(path, prepared, { upsert: false });
    if (uploadError) fail(uploadError);
    const { data, error } = await this.client.rpc('submit_ad_task_proof', {
      p_ad_id: adId,
      p_task_type: taskType,
      p_proof_path: path,
      p_note: note,
    });
    if (error) fail(error);
    return data as AdTaskSubmission;
  }

  async adminTaskSubmissions(): Promise<AdTaskSubmission[]> {
    const { data, error } = await this.client.rpc('admin_task_submissions');
    if (error) fail(error);
    return (data ?? []) as AdTaskSubmission[];
  }

  async reviewAdTaskSubmission(id: string, decision: 'approved' | 'rejected', reason: string): Promise<void> {
    const { error } = await this.client.rpc('admin_review_ad_task_submission', {
      p_submission_id: id,
      p_decision: decision,
      p_reason: reason,
    });
    if (error) fail(error);
  }

  async recordCompanyRevenue(
    companyName: string,
    amount: number,
    currency: string,
    reference: string,
    notes: string,
  ): Promise<void> {
    const { error } = await this.client.rpc('admin_record_company_revenue', {
      p_company_name: companyName,
      p_amount: amount,
      p_currency: currency,
      p_reference: reference,
      p_notes: notes,
    });
    if (error) fail(error);
  }

  async recordPurchase(
    buyerId: string,
    kind: 'ad' | 'subscription',
    amount: number,
    currency: string,
    reference: string,
    notes: string,
  ): Promise<void> {
    const { error } = await this.client.rpc('admin_record_purchase', {
      p_buyer_id: buyerId,
      p_kind: kind,
      p_amount: amount,
      p_currency: currency,
      p_reference: reference,
      p_notes: notes,
    });
    if (error) fail(error);
  }

  async setCurrencyRate(currency: string, unitsPerUsd: number): Promise<void> {
    const { error } = await this.client.rpc('admin_set_currency_rate', {
      p_currency: currency,
      p_units_per_usd: unitsPerUsd,
    });
    if (error) fail(error);
  }

  async updateFinanceSettings(limitUsd: number, feePct: number, slaHours: number): Promise<void> {
    const { error } = await this.client.rpc('admin_update_finance_settings', {
      p_limit_usd: limitUsd,
      p_fee_pct: feePct,
      p_sla_hours: slaHours,
    });
    if (error) fail(error);
  }

  async myAds(): Promise<Ad[]> {
    const { data, error } = await this.client.rpc('my_ads');
    if (error) fail(error);
    return ((data ?? []) as Row[]).map(mapAd);
  }

  async nextAd(viewerRef: string): Promise<AdSession | null> {
    const { data, error } = await this.client.rpc('next_ad', { p_viewer_ref: viewerRef });
    if (error) fail(error);
    if (!data) return null;
    const payload = data as Row;
    if (!payload.ad) return null;
    return {
      ad: mapAd(payload.ad as Row),
      token: String(payload.distribution_token ?? ''),
      task_type: (payload.task_type as AdTaskType | undefined) ?? 'view',
      reward_usd: payload.reward_usd == null ? undefined : Number(payload.reward_usd),
    };
  }

  async recordAdEvent(
    adId: string,
    event: DistributionEvent,
    watchedSeconds: number,
    viewerRef: string,
    token: string,
  ): Promise<void> {
    const { error } = await this.client.rpc('record_ad_event', {
      p_ad_id: adId,
      p_event: event,
      p_watched_seconds: Math.round(watchedSeconds),
      p_viewer_ref: viewerRef,
      p_session_token: token,
    });
    if (error) fail(error);
  }

  async adMetrics(adId: string): Promise<AdMetrics> {
    const { data, error } = await this.client.from('ad_metrics').select('*').eq('ad_id', adId).maybeSingle();
    if (error) fail(error);
    return mapMetrics(data);
  }

  async myReviews(storeId: string): Promise<AdReview[]> {
    const { data, error } = await this.client.rpc('store_ad_reviews', { p_store_id: storeId });
    if (error) fail(error);
    return (data ?? []) as AdReview[];
  }
}
