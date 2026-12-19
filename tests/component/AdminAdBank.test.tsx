import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Ad, SessionUser, Store } from '../../src/types';

vi.mock('../../src/components/Shell', () => ({
  Shell: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

vi.mock('../../src/components/VideoEmbed', () => ({
  VideoEmbed: () => <div>Pré-visualização</div>,
}));

vi.mock('../../src/lib/auth', () => ({
  useAuth: () => ({
    user: {
      id: 'admin-1',
      full_name: 'Admin Teste',
      email: 'admin@example.com',
      country: 'Angola',
      currency: 'AOA',
      roles: ['admin'],
      isStaff: true,
      isAdmin: true,
    } as SessionUser,
  }),
}));

vi.mock('../../src/lib/toast', () => ({
  useToast: () => ({ push: vi.fn() }),
}));

vi.mock('../../src/lib/api', () => ({
  api: {
    adminVideoCatalog: vi.fn(),
    adminStores: vi.fn(),
    createAd: vi.fn(),
    submitAd: vi.fn(),
    reviewAd: vi.fn(),
    setAdStatus: vi.fn(),
  },
}));

import { api } from '../../src/lib/api';
import { AdminAdBank } from '../../src/pages/admin/AdminAdBank';

const houseStore: Store = {
  id: 'store-house',
  owner_id: 'admin-1',
  owner_name: 'Admin Teste',
  name: 'TikTok CashPay',
  slug: 'tiktok-cashpay',
  description: 'Loja da plataforma.',
  country: 'Angola',
  status: 'active',
  ad_limit: 100,
  active_ads: 1,
  created_at: '2026-12-16T10:00:00.000Z',
  is_house: true,
};

const externalStore: Store = {
  ...houseStore,
  id: 'store-company',
  owner_id: 'owner-1',
  name: 'Loja Parceira',
  slug: 'loja-parceira',
  is_house: false,
};

function makeAd(overrides: Partial<Ad> = {}): Ad {
  return {
    id: 'ad-1',
    store_id: 'store-house',
    store_name: 'TikTok CashPay',
    store_slug: 'tiktok-cashpay',
    title: 'Campanha da plataforma',
    description: 'Conteúdo inicial da plataforma.',
    video_url: 'https://www.tiktok.com/@tiktokcashpay/video/1234567890123456789',
    category: 'Comércio',
    price: 0,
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

describe('AdminAdBank', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(api.adminVideoCatalog).mockResolvedValue({
      platform: [],
      store: [
        makeAd(),
        makeAd({
          id: 'ad-2',
          store_id: 'store-company',
          store_name: 'Loja Parceira',
          title: 'Campanha da empresa',
          is_external: true,
          external_company_name: 'Empresa Exemplo',
        }),
      ],
    });
    vi.mocked(api.adminStores).mockResolvedValue([houseStore, externalStore]);
  });

  function renderPage() {
    return render(
      <MemoryRouter>
        <AdminAdBank />
      </MemoryRouter>,
    );
  }

  it('separa anúncios da plataforma e de empresas no banco', async () => {
    renderPage();

    expect(await screen.findByText('Banco de anúncios')).toBeInTheDocument();
    expect(screen.getByText('Campanha da plataforma')).toBeInTheDocument();
    expect(screen.getByText('Campanha da empresa')).toBeInTheDocument();
    expect(screen.getByText('Empresa Exemplo')).toBeInTheDocument();
    expect(screen.getAllByText('Plataforma').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Empresa').length).toBeGreaterThan(0);
  });

  it('filtra o inventário por origem', async () => {
    renderPage();

    fireEvent.change(await screen.findByLabelText('Origem'), { target: { value: 'external' } });

    expect(screen.queryByText('Campanha da plataforma')).not.toBeInTheDocument();
    expect(screen.getByText('Campanha da empresa')).toBeInTheDocument();
  });

  it('cria, submete, aprova e ativa um anúncio da plataforma', async () => {
    const created = makeAd({ id: 'ad-new', title: 'Novo anúncio', status: 'draft' });
    vi.mocked(api.createAd).mockResolvedValue(created);
    vi.mocked(api.submitAd).mockResolvedValue({ ...created, status: 'submitted' });
    vi.mocked(api.reviewAd).mockResolvedValue(undefined);
    vi.mocked(api.setAdStatus).mockResolvedValue({ ...created, status: 'active' });

    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: /Novo anúncio da plataforma/ }));
    fireEvent.change(screen.getByLabelText('Título'), { target: { value: 'Novo anúncio' } });
    fireEvent.change(screen.getByLabelText('Descrição'), {
      target: { value: 'Conteúdo inicial criado pelo banco de anúncios.' },
    });
    fireEvent.change(screen.getByLabelText('Link do vídeo'), {
      target: { value: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Criar e publicar' }));

    await waitFor(() => expect(api.setAdStatus).toHaveBeenCalledWith('ad-new', 'active'));
    expect(api.createAd).toHaveBeenCalledWith(
      'store-house',
      expect.objectContaining({
        title: 'Novo anúncio',
        description: 'Conteúdo inicial criado pelo banco de anúncios.',
        currency: 'AOA',
      }),
    );
    expect(api.submitAd).toHaveBeenCalledWith('ad-new');
    expect(api.reviewAd).toHaveBeenCalledWith('ad-new', 'approved', expect.any(String));
  });

  it('publica um rascunho existente com o ciclo completo', async () => {
    vi.mocked(api.adminVideoCatalog).mockResolvedValue({
      platform: [],
      store: [makeAd({ id: 'ad-draft', title: 'Rascunho da plataforma', status: 'draft' })],
    });
    vi.mocked(api.submitAd).mockResolvedValue(makeAd({ id: 'ad-draft', status: 'submitted' }));
    vi.mocked(api.reviewAd).mockResolvedValue(undefined);
    vi.mocked(api.setAdStatus).mockResolvedValue(makeAd({ id: 'ad-draft', status: 'active' }));

    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Publicar' }));

    await waitFor(() => expect(api.setAdStatus).toHaveBeenCalledWith('ad-draft', 'active'));
    expect(api.submitAd).toHaveBeenCalledWith('ad-draft');
    expect(api.reviewAd).toHaveBeenCalledWith('ad-draft', 'approved', expect.any(String));
  });

  it('explica como criar a loja da plataforma quando ainda não existe', async () => {
    vi.mocked(api.adminStores).mockResolvedValue([externalStore]);

    renderPage();

    expect(await screen.findByText(/Ainda não existe uma loja da plataforma/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Novo anúncio da plataforma/ })).toBeDisabled();
  });
});
