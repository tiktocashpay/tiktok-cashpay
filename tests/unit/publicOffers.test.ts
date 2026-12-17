import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AdPackage, Store, StorePackageOffer } from '../../src/types.ts';
import {
  buildPublicPackageOffers,
  packagePlatformShare,
  packageRewardTotal,
  packageStoreShare,
} from '../../src/lib/publicOffers.ts';

const store = {
  id: 'store-1',
  name: 'Loja Um',
  slug: 'loja-um',
  country: 'Angola',
} as Store;

const pack = {
  id: 'pack-1',
  code: 'starter',
  name: 'Starter',
  description: 'Pacote de entrada.',
  price_amount: 500,
  currency: 'AOA',
  total_views: 1000,
  daily_views: 100,
  duration_days: 7,
  reward_per_view_usd: 0.095,
} as AdPackage;

const offer = {
  store_id: 'store-1',
  package_id: 'pack-1',
  resale_amount: 1000,
  currency: 'AOA',
  commission_pct: 40,
  is_active: true,
} as StorePackageOffer;

test('constrói apenas ofertas ativas com loja e pacote correspondentes', () => {
  const rows = buildPublicPackageOffers(
    [store],
    [pack],
    [offer, { ...offer, package_id: 'missing' }, { ...offer, is_active: false }],
  );
  assert.equal(rows.length, 1);
  assert.equal(rows[0].store.name, 'Loja Um');
  assert.equal(rows[0].pack.name, 'Starter');
});

test('calcula a parte da loja, da plataforma e a recompensa total', () => {
  assert.equal(packageStoreShare(offer), 400);
  assert.equal(packagePlatformShare(offer), 600);
  assert.equal(packageRewardTotal(pack), 95);
});
