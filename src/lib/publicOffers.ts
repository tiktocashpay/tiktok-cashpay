import type { AdPackage, Store, StorePackageOffer } from '../types';

export interface PublicPackageOffer {
  offer: StorePackageOffer;
  pack: AdPackage;
  store: Store;
}

export function buildPublicPackageOffers(
  stores: Store[],
  packages: AdPackage[],
  offers: StorePackageOffer[],
): PublicPackageOffer[] {
  const storesById = new Map(stores.map((store) => [store.id, store]));
  const packagesById = new Map(packages.map((pack) => [pack.id, pack]));

  return offers
    .filter((offer) => offer.is_active)
    .map((offer) => {
      const store = storesById.get(offer.store_id);
      const pack = packagesById.get(offer.package_id);
      return store && pack ? { offer, pack, store } : null;
    })
    .filter((row): row is PublicPackageOffer => Boolean(row))
    .sort((a, b) => a.offer.resale_amount - b.offer.resale_amount);
}

export function packageStoreShare(offer: StorePackageOffer): number {
  return Math.round((offer.resale_amount * offer.commission_pct) / 100 * 100) / 100;
}

export function packagePlatformShare(offer: StorePackageOffer): number {
  return Math.round((offer.resale_amount - packageStoreShare(offer)) * 100) / 100;
}

export function packageRewardTotal(pack: AdPackage, rewardPerViewUsd = pack.reward_per_view_usd): number {
  return Math.round(rewardPerViewUsd * pack.total_views * 100) / 100;
}
