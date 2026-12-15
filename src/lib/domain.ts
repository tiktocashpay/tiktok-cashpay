import type { Ad, AdStatus, DistributionRules, SaleStatus, Store, StoreStatus } from '../types';

export const AD_TRANSITIONS: Record<AdStatus, AdStatus[]> = {
  draft: ['submitted', 'archived'],
  submitted: ['under_review', 'draft', 'rejected'],
  under_review: ['approved', 'rejected', 'submitted'],
  approved: ['active', 'paused', 'rejected', 'archived'],
  active: ['paused', 'archived'],
  paused: ['active', 'archived'],
  rejected: ['draft', 'archived'],
  archived: ['draft'],
};

export function canTransitionAd(from: AdStatus, to: AdStatus) {
  return AD_TRANSITIONS[from]?.includes(to) ?? false;
}

export const SALE_TRANSITIONS: Record<SaleStatus, SaleStatus[]> = {
  created: ['awaiting_payment', 'cancelled', 'disputed'],
  awaiting_payment: ['payment_reported', 'cancelled', 'disputed'],
  payment_reported: ['confirmed', 'disputed', 'cancelled'],
  confirmed: ['disputed'],
  cancelled: [],
  disputed: ['confirmed', 'cancelled'],
};

export function canTransitionSale(from: SaleStatus, to: SaleStatus) {
  return SALE_TRANSITIONS[from]?.includes(to) ?? false;
}

export const STORE_TRANSITIONS: Record<StoreStatus, StoreStatus[]> = {
  draft: ['payment_pending', 'rejected', 'closed'],
  payment_pending: ['under_review', 'rejected', 'closed'],
  under_review: ['active', 'rejected', 'payment_pending'],
  active: ['suspended', 'closed'],
  suspended: ['active', 'closed'],
  rejected: ['payment_pending', 'closed'],
  closed: [],
};

export function canTransitionStore(from: StoreStatus, to: StoreStatus) {
  return STORE_TRANSITIONS[from]?.includes(to) ?? false;
}

export function isEligibleForDistribution(ad: Ad) {
  return ad.status === 'active';
}

export function qualityFromCounts(starts: number, completions: number, complaints: number) {
  if (starts <= 0) return 0.5;
  const completionRate = completions / starts;
  const complaintRate = complaints / starts;
  return Math.max(0, Math.min(1, completionRate - complaintRate * 2));
}

export function qualityScore(ad: Ad) {
  const { impressions, completions, complaints } = ad.metrics;
  return qualityFromCounts(impressions, completions, complaints);
}

export interface SelectionCandidate {
  ad: Ad;
  storeImpressions: number;
  lastServedAt: number | null;
}

export interface SelectionResult {
  ad: Ad | null;
  reason: string;
}

/**
 * Seleciona o próximo anúncio elegível: qualidade, frequência por utilizador,
 * quota por loja e rotação (evita repetir o último servido).
 */
export function selectNextAd(
  candidates: SelectionCandidate[],
  rules: DistributionRules,
  options: { viewerRef: string; now: number; servedInLastHour: Map<string, number[]>; totalServedLastHour: number },
): SelectionResult {
  const eligible = candidates.filter((c) => isEligibleForDistribution(c.ad));
  if (eligible.length === 0) return { ad: null, reason: 'Sem anúncios ativos elegíveis.' };

  const withinCap = eligible.filter((c) => {
    const served = options.servedInLastHour.get(c.ad.id) ?? [];
    const recent = served.filter((t) => options.now - t < 3_600_000);
    return recent.length < rules.frequency_cap_per_hour;
  });
  if (withinCap.length === 0) return { ad: null, reason: 'Limite de frequência atingido. Volte mais tarde.' };

  const byQuality = withinCap.filter((c) => qualityScore(c.ad) >= rules.min_quality_score);
  const pool = byQuality.length > 0 ? byQuality : withinCap;

  const totalImpressions = pool.reduce((sum, c) => sum + c.ad.metrics.impressions, 0);
  const fairShare = pool.filter((c) => {
    if (totalImpressions === 0) return true;
    const share = (c.ad.metrics.impressions / totalImpressions) * 100;
    return share <= rules.max_share_per_store_pct || pool.length === 1;
  });
  const balanced = fairShare.length > 0 ? fairShare : pool;

  const ordered = [...balanced].sort((a, b) => {
    const scoreDiff = qualityScore(b.ad) - qualityScore(a.ad);
    if (Math.abs(scoreDiff) > 0.001) return scoreDiff;
    if (a.lastServedAt === null && b.lastServedAt !== null) return -1;
    if (b.lastServedAt === null && a.lastServedAt !== null) return 1;
    if (a.lastServedAt !== b.lastServedAt) return (a.lastServedAt ?? 0) - (b.lastServedAt ?? 0);
    return a.storeImpressions - b.storeImpressions;
  });

  return { ad: ordered[0].ad, reason: 'Selecionado por qualidade, frequência e equilíbrio entre lojas.' };
}

export function isSubscriptionActive(store: Pick<Store, 'is_house' | 'subscription_expires_at'>) {
  if (store.is_house) return true;
  if (!store.subscription_expires_at) return true;
  return new Date(store.subscription_expires_at).getTime() > Date.now();
}

export function capacityUsage(active: number, limit: number) {
  if (limit <= 0) return 0;
  return Math.min(100, Math.round((active / limit) * 100));
}

export function canActivateAd(activeAds: number, adLimit: number) {
  return activeAds < adLimit;
}
