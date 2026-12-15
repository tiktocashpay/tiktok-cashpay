import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { AdCard } from '../../src/components/AdCard';
import type { Ad } from '../../src/types';

const ad: Ad = {
  id: 'ad-1',
  store_id: 'store-1',
  store_name: 'Ndala Media',
  store_slug: 'ndala-media',
  title: 'Campanha de lançamento',
  description: 'Oferta de abertura com descontos.',
  video_url: 'https://youtu.be/aqz-KE-bpKQ',
  category: 'Comércio',
  price: 45000,
  currency: 'AOA',
  status: 'active',
  rejection_reason: null,
  created_at: '2026-12-01T10:00:00.000Z',
  submitted_at: null,
  approved_at: null,
  metrics: {
    impressions: 10,
    starts: 10,
    completions: 6,
    abandonments: 2,
    complaints: 0,
    avg_watched_seconds: 12,
  },
};

describe('AdCard', () => {
  it('mostra título, loja, categoria e preço', () => {
    render(
      <MemoryRouter>
        <AdCard ad={ad} />
      </MemoryRouter>,
    );
    expect(screen.getByText('Campanha de lançamento')).toBeInTheDocument();
    expect(screen.getByText('Ndala Media')).toBeInTheDocument();
    expect(screen.getByText('Comércio')).toBeInTheDocument();
    expect(screen.getByText(/45/)).toBeInTheDocument();
  });

  it('liga ao detalhe do anúncio', () => {
    render(
      <MemoryRouter>
        <AdCard ad={ad} />
      </MemoryRouter>,
    );
    expect(screen.getByRole('link')).toHaveAttribute('href', '/anuncio/ad-1');
  });
});
