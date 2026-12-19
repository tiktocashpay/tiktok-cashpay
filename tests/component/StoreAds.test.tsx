import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Ad, Store } from '../../src/types';

vi.mock('../../src/components/Shell', () => ({
  Shell: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

vi.mock('../../src/lib/useMyStore', () => ({
  useMyStore: vi.fn(),
}));

vi.mock('../../src/lib/toast', () => ({
  useToast: () => ({ push: vi.fn() }),
}));

vi.mock('../../src/lib/api', () => ({
  api: {
    listStoreAds: vi.fn(),
    setAdStatus: vi.fn(),
  },
}));

import { api } from '../../src/lib/api';
import { useMyStore } from '../../src/lib/useMyStore';
import { StoreAds } from '../../src/pages/store/StoreAds';

const store: Store = {
  id: 'store-1',
  owner_id: 'owner-1',
  owner_name: 'Owner',
  name: 'Loja Teste',
  slug: 'loja-teste',
  description: 'Loja de teste.',
  country: 'Angola',
  status: 'active',
  ad_limit: 5,
  active_ads: 1,
  created_at: '2026-12-16T10:00:00.000Z',
  plan_code: 'loja_semestral',
  subscription_expires_at: '2027-06-16T10:00:00.000Z',
};

function makeAd(overrides: Partial<Ad> = {}): Ad {
  return {
    id: 'ad-external',
    store_id: store.id,
    store_name: store.name,
    store_slug: store.slug,
    title: 'Campanha Externa',
    description: 'Anúncio de uma empresa.',
    video_url: 'https://www.tiktok.com/@empresa/video/1234567890123456789',
    category: 'Publicidade externa',
    price: 0,
    currency: 'AOA',
    status: 'active',
    rejection_reason: null,
    created_at: '2026-12-16T10:00:00.000Z',
    submitted_at: null,
    approved_at: null,
    is_external: true,
    external_company_name: 'Empresa Exemplo',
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

function renderPage() {
  return render(
    <MemoryRouter>
      <StoreAds />
    </MemoryRouter>,
  );
}

describe('StoreAds', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useMyStore).mockReturnValue({ store, loading: false, reload: vi.fn() });
    vi.mocked(api.listStoreAds).mockResolvedValue([]);
    vi.mocked(api.setAdStatus).mockResolvedValue(makeAd());
  });

  it('deixa a loja pausar anúncios externos, mas apenas arquivar anúncios legados', async () => {
    const external = makeAd();
    const legacy = makeAd({
      id: 'ad-legacy',
      title: 'Anúncio antigo',
      is_external: false,
      external_company_name: null,
      category: 'Comércio',
    });
    vi.mocked(api.listStoreAds).mockResolvedValue([external, legacy]);

    renderPage();

    expect(await screen.findByText('Campanha Externa')).toBeInTheDocument();
    expect(screen.getByText('Anúncio antigo')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pausar' })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Arquivar' })).toHaveLength(1);

    fireEvent.click(screen.getByRole('button', { name: 'Arquivar' }));
    await waitFor(() => expect(api.setAdStatus).toHaveBeenCalledWith('ad-legacy', 'archived'));

    fireEvent.click(screen.getByRole('button', { name: 'Pausar' }));
    await waitFor(() => expect(api.setAdStatus).toHaveBeenCalledWith('ad-external', 'paused'));
  });

  it('não envia rascunhos legados para o portal externo', async () => {
    vi.mocked(api.listStoreAds).mockResolvedValue([
      makeAd({ id: 'ad-legacy-draft', title: 'Rascunho antigo', status: 'draft', is_external: false }),
    ]);

    renderPage();

    expect(await screen.findByText('Rascunho antigo')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Ver pedido' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Arquivar' })).toBeInTheDocument();
  });

  it('encaminha a loja da plataforma para o banco de anúncios', async () => {
    vi.mocked(useMyStore).mockReturnValue({
      store: { ...store, is_house: true, subscription_expires_at: null },
      loading: false,
      reload: vi.fn(),
    });

    renderPage();

    expect(await screen.findByText('Anúncios da plataforma')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Novo anúncio da plataforma/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Gerir banco de anúncios' })).toBeInTheDocument();
    expect(screen.queryByText(/Abrir portal de publicidade externa/)).not.toBeInTheDocument();
  });

  it('bloqueia novos anúncios quando a assinatura expirou', async () => {
    vi.mocked(useMyStore).mockReturnValue({
      store: { ...store, subscription_expires_at: '2020-01-01T00:00:00.000Z' },
      loading: false,
      reload: vi.fn(),
    });

    renderPage();

    expect(await screen.findByText(/A assinatura expirou/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Adicionar anúncio de empresa/ })).toBeDisabled();
  });
});
