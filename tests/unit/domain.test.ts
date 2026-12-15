import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Ad, DistributionRules } from '../../src/types.ts';
import {
  canActivateAd,
  canTransitionAd,
  canTransitionSale,
  canTransitionStore,
  capacityUsage,
  qualityScore,
  selectNextAd,
} from '../../src/lib/domain.ts';

function makeAd(overrides: Partial<Ad> = {}): Ad {
  return {
    id: 'ad-1',
    store_id: 'store-1',
    store_name: 'Loja 1',
    store_slug: 'loja-1',
    title: 'Anúncio',
    description: 'Descrição',
    video_url: 'https://youtu.be/aqz-KE-bpKQ',
    category: 'Comércio',
    price: 1000,
    currency: 'AOA',
    status: 'active',
    rejection_reason: null,
    created_at: new Date().toISOString(),
    submitted_at: null,
    approved_at: null,
    metrics: {
      impressions: 100,
      starts: 100,
      completions: 70,
      abandonments: 20,
      complaints: 0,
      avg_watched_seconds: 12,
    },
    ...overrides,
  };
}

const RULES: DistributionRules = {
  frequency_cap_per_hour: 3,
  min_quality_score: 0.35,
  max_share_per_store_pct: 100,
  house_share_pct: 55,
  updated_at: new Date().toISOString(),
};

const EMPTY_SERVED = new Map<string, number[]>();

test('exclui anúncios que não estão ativos', () => {
  const result = selectNextAd(
    [{ ad: makeAd({ status: 'paused' }), storeImpressions: 0, lastServedAt: null }],
    RULES,
    { viewerRef: 'v1', now: Date.now(), servedInLastHour: EMPTY_SERVED, totalServedLastHour: 0 },
  );
  assert.equal(result.ad, null);
});

test('aplica o limite de frequência por utilizador', () => {
  const now = Date.now();
  const served = new Map([['ad-1', [now - 1000, now - 2000, now - 3000]]]);
  const result = selectNextAd(
    [{ ad: makeAd(), storeImpressions: 0, lastServedAt: now - 1000 }],
    RULES,
    { viewerRef: 'v1', now, servedInLastHour: served, totalServedLastHour: 3 },
  );
  assert.equal(result.ad, null);
  assert.match(result.reason, /frequência/i);
});

test('prefere maior qualidade e nunca repete o último servido', () => {
  const now = Date.now();
  const strong = makeAd({
    id: 'ad-strong',
    metrics: { impressions: 100, starts: 100, completions: 95, abandonments: 2, complaints: 0, avg_watched_seconds: 20 },
  });
  const weak = makeAd({
    id: 'ad-weak',
    metrics: { impressions: 100, starts: 100, completions: 40, abandonments: 30, complaints: 1, avg_watched_seconds: 8 },
  });
  const result = selectNextAd(
    [
      { ad: weak, storeImpressions: 100, lastServedAt: null },
      { ad: strong, storeImpressions: 100, lastServedAt: now },
    ],
    RULES,
    { viewerRef: 'v1', now, servedInLastHour: EMPTY_SERVED, totalServedLastHour: 0 },
  );
  assert.equal(result.ad?.id, 'ad-strong');
});

test('equilibra lojas com qualidade semelhante', () => {
  const now = Date.now();
  const a = makeAd({ id: 'ad-a', store_id: 'store-a', metrics: { ...makeAd().metrics, impressions: 900 } });
  const b = makeAd({ id: 'ad-b', store_id: 'store-b', metrics: { ...makeAd().metrics, impressions: 100 } });
  const result = selectNextAd(
    [
      { ad: a, storeImpressions: 900, lastServedAt: null },
      { ad: b, storeImpressions: 100, lastServedAt: null },
    ],
    RULES,
    { viewerRef: 'v1', now, servedInLastHour: EMPTY_SERVED, totalServedLastHour: 0 },
  );
  assert.equal(result.ad?.id, 'ad-b');
});

test('qualidade combina conclusão e reclamações', () => {
  const good = makeAd();
  const complained = makeAd({
    metrics: { impressions: 100, starts: 100, completions: 70, abandonments: 20, complaints: 10, avg_watched_seconds: 10 },
  });
  assert.ok(qualityScore(good) > qualityScore(complained));
  assert.ok(qualityScore(complained) >= 0);
});

test('respeita as transições de estado', () => {
  assert.equal(canTransitionAd('draft', 'submitted'), true);
  assert.equal(canTransitionAd('draft', 'active'), false);
  assert.equal(canTransitionAd('approved', 'active'), true);
  assert.equal(canTransitionAd('active', 'approved'), false);

  assert.equal(canTransitionSale('created', 'awaiting_payment'), true);
  assert.equal(canTransitionSale('confirmed', 'awaiting_payment'), false);
  assert.equal(canTransitionSale('payment_reported', 'confirmed'), true);

  assert.equal(canTransitionStore('under_review', 'active'), true);
  assert.equal(canTransitionStore('active', 'under_review'), false);
});

test('limite de anúncios e capacidade', () => {
  assert.equal(canActivateAd(2, 3), true);
  assert.equal(canActivateAd(3, 3), false);
  assert.equal(capacityUsage(3, 4), 75);
  assert.equal(capacityUsage(5, 0), 0);
});
