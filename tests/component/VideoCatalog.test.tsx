import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import type { Ad, SiteVideo } from '../../src/types';

vi.mock('../../src/components/Shell', () => ({
  Shell: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

vi.mock('../../src/components/AdminSiteVideo', () => ({
  AdminSiteVideo: () => <div>Gestão de vídeos da plataforma</div>,
}));

vi.mock('../../src/lib/api', () => ({
  api: { adminVideoCatalog: vi.fn() },
}));

import { api } from '../../src/lib/api';
import { AdminVideos } from '../../src/pages/admin/AdminVideos';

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

const siteVideo: SiteVideo = {
  id: 'video-1',
  youtube_url: 'https://youtu.be/dQw4w9WgXcQ',
  title: 'Vídeo da plataforma',
  subtitle: '',
  sort_order: 1,
  is_active: true,
  autoplay: true,
  created_at: '2026-12-16T10:00:00.000Z',
  updated_at: '2026-12-16T10:00:00.000Z',
};

describe('AdminVideos', () => {
  beforeEach(() => {
    vi.mocked(api.adminVideoCatalog).mockResolvedValue({
      platform: [siteVideo],
      store: [
        makeAd(),
        makeAd({
          id: 'ad-2',
          title: 'Campanha inválida',
          video_url: 'https://exemplo.com/pagina',
          status: 'submitted',
        }),
      ],
    });
  });

  it('mostra os indicadores e separa plataforma de lojas', async () => {
    render(<AdminVideos />);

    expect(await screen.findByText('Catálogo de vídeos')).toBeInTheDocument();
    expect(screen.getByText('Gestão de vídeos da plataforma')).toBeInTheDocument();
    expect(screen.getByText('Vídeos das lojas')).toBeInTheDocument();
    expect(screen.getByText('Links inválidos')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /Lojas/ }));

    expect(await screen.findByText('Campanha de teste')).toBeInTheDocument();
    expect(screen.getByText('Campanha inválida')).toBeInTheDocument();
    expect(screen.getAllByText('Link inválido').length).toBeGreaterThan(0);
    expect(screen.getByText('2 de 2 vídeos de lojas')).toBeInTheDocument();
  });

  it('filtra a lista de lojas e mostra o estado vazio', async () => {
    render(<AdminVideos />);

    fireEvent.click(await screen.findByRole('tab', { name: /Lojas/ }));
    fireEvent.change(screen.getByLabelText('Pesquisar'), { target: { value: 'sem correspondência' } });

    expect(await screen.findByText('Nenhum vídeo encontrado')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Limpar filtros' }).length).toBeGreaterThan(0);
  });
});
