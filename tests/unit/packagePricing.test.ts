import assert from 'node:assert/strict';
import { test } from 'node:test';
import { calculatePackagePricing } from '../../src/lib/packagePricing.ts';

const STARTER = {
  priceAmount: 500,
  currency: 'AOA',
  unitsPerUsd: 920,
  totalViews: 100,
  rewardPerViewUsd: 0.095,
  storeChargePerViewUsd: 0.02,
};

test('calcula o preço mínimo seguro e o preço recomendado', () => {
  const result = calculatePackagePricing(STARTER);

  assert.equal(result.rewardCostUsd, 9.5);
  assert.equal(result.storeChargeUsd, 2);
  assert.equal(result.breakEvenPriceUsd, 15.84);
  assert.equal(result.breakEvenPriceLocal, 14572.8);
  assert.equal(result.recommendedPriceUsd, 17.43);
  assert.equal(result.recommendedPriceLocal, 16035.6);
  assert.equal(result.safe, false);
  assert.equal(result.netUsd, -6.96);
});

test('considera seguro o preço que financia os 60% do cofre de clientes', () => {
  const result = calculatePackagePricing({ ...STARTER, priceAmount: 14572.8 });

  assert.equal(result.safe, true);
  assert.equal(result.netUsd, 8.34);
});

test('a cobrança à loja não substitui a cobertura do cofre de clientes', () => {
  const result = calculatePackagePricing({
    ...STARTER,
    priceAmount: 0,
    storeChargePerViewUsd: 0.1,
  });

  assert.equal(result.breakEvenPriceUsd, 15.84);
  assert.equal(result.breakEvenPriceLocal, 14572.8);
  assert.equal(result.safe, false);
  assert.equal(result.netUsd, 0.5);
});

test('sem câmbio não inventa preço local', () => {
  const result = calculatePackagePricing({ ...STARTER, unitsPerUsd: null });

  assert.equal(result.priceUsd, null);
  assert.equal(result.breakEvenPriceLocal, null);
  assert.equal(result.recommendedPriceLocal, null);
  assert.equal(result.safe, false);
});

test('pacote sem visualizações não tem custo variável', () => {
  const result = calculatePackagePricing({ ...STARTER, totalViews: 0, priceAmount: 0 });

  assert.equal(result.rewardCostUsd, 0);
  assert.equal(result.storeChargeUsd, 0);
  assert.equal(result.breakEvenPriceUsd, 0);
  assert.equal(result.safe, true);
});

test('comissão da loja reduz a receita da plataforma', () => {
  const result = calculatePackagePricing({ ...STARTER, priceAmount: 6900, platformSharePct: 50 });

  assert.equal(result.platformRevenueUsd, 3.75);
  assert.equal(result.netUsd, -3.75);
  assert.equal(result.safe, false);
});
