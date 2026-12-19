import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { Ad, SiteVideo } from '../../src/types.ts';
import {
  adStatusLabel,
  adStatusTone,
  catalogProvider,
  filterStoreVideos,
  providerLabel,
  videoCatalogStats,
} from '../../src/lib/videoCatalog.ts';

function makeAd(overrides: Partial<Ad> = {}): Ad {
  return {
    id: 'ad-1',
    store_id: 'store-1',
    store_name: 'Loja Um',
    store_slug: 'loja-um',
    title: 'Campanha de teste',
    description: 'Descrição da campanha.',
    video_url: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ',
    category: 'Comércio',
    price: 5000,
    currency: 'AOA',
    status: 'active',
    rejection_reason: null,
    created_at: '2026-12-16T10:00:00.000Z',
    submitted_at: null,
    approved_at: null,
    metrics: {
      impressions: 0,
      starts: 0,
      completions: 0,
      abandonments: 0,
      complaints: 0,
      avg_watched_seconds: 0,
    },
    ...overrides,
  };
}

function makeSiteVideo(overrides: Partial<SiteVideo> = {}): SiteVideo {
  return {
    id: 'video-1',
    youtube_url: 'https://youtu.be/dQw4w9WgXcQ',
    title: 'Vídeo da plataforma',
    subtitle: '',
    sort_order: 1,
    is_active: true,
    autoplay: true,
    created_at: '2026-12-16T10:00:00.000Z',
    updated_at: '2026-12-16T10:00:00.000Z',
    ...overrides,
  };
}

describe('catálogo de vídeos', () => {
  it('classifica YouTube, TikTok, ficheiro direto e links inválidos', () => {
    assert.equal(catalogProvider('https://youtu.be/aqz-KE-bpKQ'), 'youtube');
    assert.equal(catalogProvider('https://www.tiktok.com/@marca/video/7312345678901234567'), 'tiktok');
    assert.equal(catalogProvider('https://vimeo.com/123456789'), 'invalid');
    assert.equal(catalogProvider('https://cdn.exemplo.ao/campanha.mp4'), 'file');
    assert.equal(catalogProvider('https://exemplo.com/pagina'), 'invalid');
    assert.equal(providerLabel('youtube'), 'YouTube');
    assert.equal(providerLabel('invalid'), 'Link inválido');
  });

  it('filtra por pesquisa, estado e formato', () => {
    const ads = [
      makeAd(),
      makeAd({ id: 'ad-2', title: 'Campanha TikTok', store_name: 'Loja Dois', video_url: 'https://www.tiktok.com/@marca/video/7312345678901234567', status: 'submitted' }),
      makeAd({ id: 'ad-3', title: 'Campanha inválida', video_url: 'https://exemplo.com/pagina', status: 'rejected' }),
    ];

    assert.equal(filterStoreVideos(ads, { query: 'loja dois', status: 'all', provider: 'all' }).length, 1);
    assert.equal(filterStoreVideos(ads, { query: '', status: 'submitted', provider: 'all' }).length, 1);
    assert.equal(filterStoreVideos(ads, { query: '', status: 'all', provider: 'invalid' }).length, 1);
    assert.equal(filterStoreVideos(ads, { query: 'campanha', status: 'active', provider: 'youtube' }).length, 1);
    assert.equal(filterStoreVideos(ads, { query: 'inexistente', status: 'all', provider: 'all' }).length, 0);
  });

  it('calcula os indicadores do catálogo', () => {
    const stats = videoCatalogStats(
      [makeSiteVideo(), makeSiteVideo({ id: 'video-2', is_active: false })],
      [
        makeAd(),
        makeAd({ id: 'ad-2', status: 'submitted' }),
        makeAd({ id: 'ad-3', status: 'rejected', video_url: 'https://exemplo.com/pagina' }),
      ],
    );

    assert.deepEqual(stats, {
      platformTotal: 2,
      platformActive: 1,
      storeTotal: 3,
      storeActive: 1,
      storeReview: 1,
      invalid: 1,
    });
  });

  it('traduz estados e respetivos tons', () => {
    assert.equal(adStatusLabel('under_review'), 'Em revisão');
    assert.equal(adStatusTone('active'), 'success');
    assert.equal(adStatusTone('rejected'), 'danger');
    assert.equal(adStatusTone('paused'), 'warning');
    assert.equal(adStatusTone('draft'), 'neutral');
  });
});
