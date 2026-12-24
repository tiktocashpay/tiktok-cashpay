import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../../src/lib/auth';
import { I18nProvider } from '../../src/lib/i18n';
import { ToastProvider } from '../../src/lib/toast';
import { AdminPlansPackages } from '../../src/pages/admin/AdminPlansPackages';
import type { AdPackage, SessionUser } from '../../src/types';

const mocks = vi.hoisted(() => ({
  adminPlans: vi.fn(),
  adminPackages: vi.fn(),
  publicCurrencyRates: vi.fn(),
  rewardSettings: vi.fn(),
  packageMarginPolicy: vi.fn(),
  setPackageMarginPolicy: vi.fn(),
  savePackage: vi.fn(),
  setCurrencyRate: vi.fn(),
  myStores: vi.fn(),
  getSession: vi.fn(),
  onAuthStateChange: vi.fn(),
}));

vi.mock('../../src/lib/api', () => ({
  api: {
    adminPlans: mocks.adminPlans,
    adminPackages: mocks.adminPackages,
    publicCurrencyRates: mocks.publicCurrencyRates,
    rewardSettings: mocks.rewardSettings,
    packageMarginPolicy: mocks.packageMarginPolicy,
    setPackageMarginPolicy: mocks.setPackageMarginPolicy,
    savePackage: mocks.savePackage,
    setCurrencyRate: mocks.setCurrencyRate,
    myStores: mocks.myStores,
    getSession: mocks.getSession,
    onAuthStateChange: mocks.onAuthStateChange,
  },
}));

const PACK: AdPackage = {
  id: 'pack-1',
  code: 'starter',
  name: 'Starter',
  description: 'Pacote de entrada.',
  price_amount: 500,
  currency: 'AOA',
  total_views: 100,
  daily_views: 20,
  duration_days: 7,
  reward_per_view_usd: 0.095,
  is_active: true,
  sort_order: 0,
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
};

const ADMIN = {
  id: 'admin-1',
  full_name: 'Admin Teste',
  email: 'admin@example.com',
  country: 'Angola',
  currency: 'AOA',
  roles: ['admin'],
  isStaff: true,
  isAdmin: true,
} as unknown as SessionUser;

function renderPage() {
  return render(
    <MemoryRouter>
      <I18nProvider>
        <AuthProvider>
          <ToastProvider>
          <AdminPlansPackages />
          </ToastProvider>
        </AuthProvider>
      </I18nProvider>
    </MemoryRouter>,
  );
}

describe('assistente de preços do admin', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
    mocks.adminPlans.mockResolvedValue([]);
    mocks.adminPackages.mockResolvedValue([PACK]);
    mocks.publicCurrencyRates.mockResolvedValue([{ currency: 'AOA', units_per_usd: 920 }]);
    mocks.rewardSettings.mockResolvedValue({
      auto_reward_enabled: true,
      reward_per_complete_usd: 0.095,
      store_charge_per_complete_usd: 0.02,
      store_obligation_due_days: 7,
    });
    mocks.packageMarginPolicy.mockResolvedValue(true);
    mocks.setPackageMarginPolicy.mockResolvedValue(undefined);
    mocks.savePackage.mockResolvedValue(PACK);
    mocks.setCurrencyRate.mockResolvedValue(undefined);
    mocks.myStores.mockResolvedValue([]);
    mocks.getSession.mockResolvedValue(ADMIN);
    mocks.onAuthStateChange.mockReturnValue(() => undefined);
  });

  it('bloqueia um preço abaixo do custo e liberta-o quando a política é desativada', async () => {
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Pacotes de anúncios' }));
    expect(await screen.findByRole('switch', { name: 'Assistente de preços' })).toHaveAttribute(
      'aria-checked',
      'true',
    );

    fireEvent.click(screen.getByRole('button', { name: /editar/i }));

    expect(await screen.findByText('Cálculo de segurança')).toBeInTheDocument();
    expect(screen.getByText(/14\s*572/)).toBeInTheDocument();
    expect(screen.getAllByText(/abaixo do custo/i).length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));

    expect(await screen.findByText(/Preço abaixo do mínimo seguro/)).toBeInTheDocument();
    expect(mocks.savePackage).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Ocultar assistente' }));
    expect(screen.queryByText('Cálculo de segurança')).not.toBeInTheDocument();
    expect(screen.getByText(/Assistente oculto/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByText(/Preço abaixo do mínimo seguro/)).toBeInTheDocument();
    expect(mocks.savePackage).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('switch', { name: 'Política de margem dos pacotes' }));
    await waitFor(() => expect(mocks.setPackageMarginPolicy).toHaveBeenCalledWith(false));

    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(mocks.savePackage).toHaveBeenCalledTimes(1));
    expect(mocks.savePackage).toHaveBeenCalledWith(
      expect.objectContaining({ price_amount: 500, price_assistant: false }),
    );
  });

  it('guarda o câmbio manual e mostra o valor atualizado', async () => {
    let rate = 920;
    mocks.publicCurrencyRates.mockImplementation(async () => [{ currency: 'AOA', units_per_usd: rate }]);
    mocks.setCurrencyRate.mockImplementation(async (_currency: string, value: number) => {
      rate = value;
    });

    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Câmbios' }));

    const input = await screen.findByLabelText('Câmbio de AOA');
    fireEvent.change(input, { target: { value: '1000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));

    await waitFor(() => expect(mocks.setCurrencyRate).toHaveBeenCalledWith('AOA', 1000));
    expect(await screen.findByText('1 USD = 1000')).toBeInTheDocument();
  });

  it('envia o assistente ativo e deixa guardar o preço mínimo seguro', async () => {
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Pacotes de anúncios' }));
    fireEvent.click(await screen.findByRole('button', { name: /editar/i }));
    expect(await screen.findByText('Cálculo de segurança')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Preço'), { target: { value: '15000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));

    await waitFor(() => expect(mocks.savePackage).toHaveBeenCalledTimes(1));
    expect(mocks.savePackage).toHaveBeenCalledWith(
      expect.objectContaining({ price_amount: 15000, price_assistant: true }),
    );
  });
});
