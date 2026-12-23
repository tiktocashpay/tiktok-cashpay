import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdFeed } from '../../src/components/AdFeed';
import { ToastProvider } from '../../src/lib/toast';
import type { Ad, AdSession } from '../../src/types';

vi.mock('../../src/lib/api', () => ({
  api: {
    linkViewerRef: vi.fn().mockResolvedValue(undefined),
    myViewerPackage: vi.fn(),
    nextAd: vi.fn(),
    nextPaidAd: vi.fn(),
    recordAdEvent: vi.fn().mockResolvedValue(undefined),
  },
}));

const { api } = await import('../../src/lib/api');

const ad: Ad = {
  id: 'ad-feed-1',
  store_id: 'store-1',
  store_name: 'Ndala Media',
  store_slug: 'ndala-media',
  title: 'Campanha vertical',
  description: 'Uma campanha elegível para o feed.',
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
    impressions: 0,
    starts: 0,
    completions: 0,
    abandonments: 0,
    complaints: 0,
    avg_watched_seconds: 0,
  },
};

const session: AdSession = { ad, token: 'distribution-token' };

function renderFeed() {
  return render(
    <MemoryRouter>
      <ToastProvider>
        <AdFeed />
      </ToastProvider>
    </MemoryRouter>,
  );
}

describe('AdFeed', () => {
  beforeEach(() => {
    vi.mocked(api.nextAd).mockReset();
    vi.mocked(api.nextPaidAd).mockReset();
    vi.mocked(api.myViewerPackage).mockReset();
    vi.mocked(api.myViewerPackage).mockResolvedValue({ active: false, purchase: null, package: null } as never);
    vi.mocked(api.recordAdEvent).mockClear();
  });

  it('sem anúncios pagos elegíveis encaminha para o Marketplace', async () => {
    vi.mocked(api.nextAd).mockResolvedValue(null);
    renderFeed();
    expect(await screen.findByText('Ainda não há anúncios pagos elegíveis')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Explorar Marketplace' })).toHaveAttribute('href', '/mercado');
  });

  it('usa o feed pago quando existe pacote de espectador ativo', async () => {
    vi.mocked(api.myViewerPackage).mockResolvedValue({
      active: true,
      purchase: { currency: 'AOA' },
      package: { name: 'Pacote semanal' },
      feed_enabled: true,
    } as never);
    vi.mocked(api.nextPaidAd)
      .mockResolvedValueOnce({
        ...session,
        feed_type: 'paid',
        paid_reward_amount: 4,
        paid_reward_currency: 'AOA',
        remaining_today: 9,
      })
      .mockResolvedValue(null);
    vi.mocked(api.nextAd).mockResolvedValue(null);

    renderFeed();
    expect(await screen.findByText('Campanha vertical')).toBeInTheDocument();
    expect(screen.getByText(/Feed pago/)).toBeInTheDocument();
    expect(screen.getByText(/\+\s*4/)).toBeInTheDocument();
    await waitFor(() => expect(api.nextPaidAd).toHaveBeenCalled());
  });

  it('apresenta o anúncio devolvido pela distribuição existente', async () => {
    vi.mocked(api.nextAd).mockResolvedValueOnce(session).mockResolvedValue(null);
    renderFeed();
    expect(await screen.findByText('Campanha vertical')).toBeInTheDocument();
    expect(screen.getByText('Ndala Media')).toBeInTheDocument();
    expect(screen.getAllByText(/TikTok CashPay/).length).toBeGreaterThan(0);
    expect(screen.getByText('Loja TikTok CashPay')).toBeInTheDocument();
    expect(screen.getAllByText(/Publicidade/).length).toBeGreaterThan(0);
    await waitFor(() => expect(api.nextAd).toHaveBeenCalledTimes(2));
  });

  it('permite ligar e desligar o som do vídeo', async () => {
    vi.mocked(api.nextAd).mockResolvedValueOnce(session).mockResolvedValue(null);
    renderFeed();
    await screen.findByText('Campanha vertical');

    const enableSound = screen.getByRole('button', { name: 'Ativar som do vídeo' });
    expect(enableSound).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(enableSound);

    const disableSound = screen.getByRole('button', { name: 'Desativar som do vídeo' });
    expect(disableSound).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('Mudo')).toBeInTheDocument();
  });

  it('regista abandono ao avançar sem concluir o vídeo', async () => {
    vi.mocked(api.nextAd).mockResolvedValueOnce(session).mockResolvedValue(null);
    renderFeed();
    await screen.findByText('Campanha vertical');
    fireEvent.click(screen.getByRole('button', { name: 'Próximo' }));
    await waitFor(() =>
      expect(api.recordAdEvent).toHaveBeenCalledWith(
        'ad-feed-1',
        'abandon',
        expect.any(Number),
        expect.any(String),
        'distribution-token',
      ),
    );
  });

  it('pré-carrega o próximo anúncio antes de o utilizador chegar lá', async () => {
    const nextSession: AdSession = {
      ...session,
      ad: {
        ...ad,
        id: 'ad-feed-2',
        title: 'Campanha seguinte',
        video_url: 'https://www.tiktok.com/@marca/video/7312345678901234567',
      },
    };
    vi.mocked(api.nextAd)
      .mockResolvedValueOnce(session)
      .mockResolvedValueOnce(nextSession)
      .mockResolvedValue(null);
    renderFeed();
    await screen.findByText('Campanha vertical');
    await screen.findByText('Campanha seguinte');

    const frame = screen.getByTitle('Campanha seguinte');
    expect(frame.tagName).toBe('IFRAME');
    expect(frame).toHaveAttribute('src', expect.stringContaining('player/v1'));
    const slide = screen.getByText('Campanha seguinte').closest('article');
    expect(slide).not.toBeNull();
    expect(within(slide as HTMLElement).queryByText('A carregar do banco de anúncios…')).toBeNull();
  });

  it('reproduz TikTok automaticamente sem botão de play', async () => {
    const tiktokSession: AdSession = {
      ...session,
      ad: {
        ...ad,
        id: 'ad-feed-tiktok',
        video_url: 'https://www.tiktok.com/@marca/video/7312345678901234567',
      },
    };
    vi.mocked(api.nextAd).mockResolvedValueOnce(tiktokSession).mockResolvedValue(null);
    renderFeed();
    await screen.findByText('Campanha vertical');

    const frame = screen.getByTitle('Campanha vertical');
    const src = frame.getAttribute('src') ?? '';
    expect(frame.tagName).toBe('IFRAME');
    expect(src).toContain('autoplay=1');
    expect(src).toContain('controls=0');
    expect(src).toContain('play_button=0');
    expect(screen.queryByRole('button', { name: 'Reproduzir Campanha vertical' })).toBeNull();
  });
});
