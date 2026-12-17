import type { Ad, AdStatus, SiteVideo } from '../types';
import { parseVideoUrl, type VideoProvider } from './validation.ts';

export type CatalogProvider = VideoProvider | 'invalid';

export interface StoreVideoFilters {
  query: string;
  status: AdStatus | 'all';
  provider: CatalogProvider | 'all';
}

export interface VideoCatalogStats {
  platformTotal: number;
  platformActive: number;
  storeTotal: number;
  storeActive: number;
  storeReview: number;
  invalid: number;
}

export function catalogProvider(url: string): CatalogProvider {
  return parseVideoUrl(url)?.provider ?? 'invalid';
}

export function providerLabel(provider: CatalogProvider): string {
  if (provider === 'youtube') return 'YouTube';
  if (provider === 'vimeo') return 'Vimeo';
  if (provider === 'tiktok') return 'TikTok';
  if (provider === 'file') return 'Ficheiro direto';
  return 'Link inválido';
}

export function adStatusLabel(status: AdStatus): string {
  const labels: Record<AdStatus, string> = {
    draft: 'Rascunho',
    submitted: 'Submetido',
    under_review: 'Em revisão',
    approved: 'Aprovado',
    active: 'Ativo',
    paused: 'Pausado',
    rejected: 'Rejeitado',
    archived: 'Arquivado',
  };
  return labels[status];
}

export function adStatusTone(status: AdStatus): 'neutral' | 'info' | 'success' | 'warning' | 'danger' {
  if (status === 'active' || status === 'approved') return 'success';
  if (status === 'submitted' || status === 'under_review') return 'info';
  if (status === 'rejected') return 'danger';
  if (status === 'paused') return 'warning';
  return 'neutral';
}

export function filterStoreVideos(ads: readonly Ad[], filters: StoreVideoFilters): Ad[] {
  const query = filters.query.trim().toLowerCase();
  return ads.filter((ad) => {
    if (filters.status !== 'all' && ad.status !== filters.status) return false;
    if (filters.provider !== 'all' && catalogProvider(ad.video_url) !== filters.provider) return false;
    if (!query) return true;
    return (
      ad.title.toLowerCase().includes(query) ||
      ad.store_name.toLowerCase().includes(query) ||
      ad.category.toLowerCase().includes(query)
    );
  });
}

export function videoCatalogStats(platform: readonly SiteVideo[], store: readonly Ad[]): VideoCatalogStats {
  return {
    platformTotal: platform.length,
    platformActive: platform.filter((row) => row.is_active).length,
    storeTotal: store.length,
    storeActive: store.filter((ad) => ad.status === 'active').length,
    storeReview: store.filter((ad) => ad.status === 'submitted' || ad.status === 'under_review').length,
    invalid: store.filter((ad) => catalogProvider(ad.video_url) === 'invalid').length,
  };
}
