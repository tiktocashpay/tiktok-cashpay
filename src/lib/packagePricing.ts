export interface PackagePricingInput {
  priceAmount: number;
  unitsPerUsd: number | null;
  totalViews: number;
  rewardPerViewUsd: number;
  storeChargePerViewUsd: number;
  clientsVaultPct?: number;
  platformSharePct?: number;
  targetMarginPct?: number;
}

export interface PackagePricingResult {
  priceUsd: number | null;
  platformRevenueUsd: number | null;
  rewardCostUsd: number;
  storeChargeUsd: number;
  netUsd: number | null;
  breakEvenPriceUsd: number;
  breakEvenPriceLocal: number | null;
  recommendedPriceUsd: number;
  recommendedPriceLocal: number | null;
  safe: boolean;
  marginPct: number | null;
}


function finiteNonNegative(value: number): number {
  return Number.isFinite(value) && value > 0 ? value : 0;
}

function ceilMoney(value: number): number {
  if (value <= 0) return 0;
  return Math.ceil((value - Number.EPSILON) * 100) / 100;
}

export function calculatePackagePricing(input: PackagePricingInput): PackagePricingResult {
  const views = Math.floor(finiteNonNegative(input.totalViews));
  const reward = finiteNonNegative(input.rewardPerViewUsd);
  const charge = finiteNonNegative(input.storeChargePerViewUsd);
  const price = finiteNonNegative(input.priceAmount);
  const platformShare = Math.min(100, Math.max(0, input.platformSharePct ?? 100)) / 100;
  const clientsShare = Math.min(100, Math.max(0, input.clientsVaultPct ?? 60)) / 100;
  const targetMargin = finiteNonNegative(input.targetMarginPct ?? 10);

  const rewardCostUsd = Math.round(views * reward * 100) / 100;
  const storeChargeUsd = Math.round(views * charge * 100) / 100;
  const breakEvenRevenueUsd = clientsShare > 0 ? rewardCostUsd / clientsShare : Number.POSITIVE_INFINITY;
  const breakEvenPriceUsd =
    clientsShare > 0 ? ceilMoney(breakEvenRevenueUsd) : Number.POSITIVE_INFINITY;
  const recommendedPriceUsd =
    clientsShare > 0 ? ceilMoney(breakEvenPriceUsd * (1 + targetMargin / 100)) : Number.POSITIVE_INFINITY;

  const rate = input.unitsPerUsd;
  const hasRate = Number.isFinite(rate) && (rate ?? 0) > 0;
  const rawPriceUsd = hasRate ? price / (rate as number) : null;
  const priceUsd = rawPriceUsd === null ? null : Math.round(rawPriceUsd * 100) / 100;
  const platformRevenueUsd = priceUsd === null ? null : Math.round(priceUsd * platformShare * 100) / 100;
  const netUsd =
    platformRevenueUsd === null
      ? null
      : Math.round((platformRevenueUsd + storeChargeUsd - rewardCostUsd) * 100) / 100;
  const marginPct =
    netUsd !== null && platformRevenueUsd !== null && platformRevenueUsd > 0
      ? Math.round((netUsd / platformRevenueUsd) * 10000) / 100
      : null;

  return {
    priceUsd,
    platformRevenueUsd,
    rewardCostUsd,
    storeChargeUsd,
    netUsd,
    breakEvenPriceUsd,
    breakEvenPriceLocal:
      hasRate && Number.isFinite(breakEvenPriceUsd) ? ceilMoney(breakEvenPriceUsd * (rate as number)) : null,
    recommendedPriceUsd,
    recommendedPriceLocal:
      hasRate && Number.isFinite(recommendedPriceUsd) ? ceilMoney(recommendedPriceUsd * (rate as number)) : null,
    safe: rawPriceUsd !== null && rawPriceUsd + 1e-9 >= breakEvenPriceUsd,
    marginPct,
  };
}
