import { MemoryRouter } from 'react-router-dom';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { AdPackage, Store, StorePackageOffer } from '../../src/types';
import { AuthProvider } from '../../src/lib/auth';
import { I18nProvider } from '../../src/lib/i18n';
import { PublicPackageTable } from '../../src/components/PublicPackageTable';

const store = {
  id: 'store-1',
  name: 'Loja Um',
  slug: 'loja-um',
  country: 'Angola',
} as Store;

const pack = {
  id: 'pack-1',
  code: 'starter',
  name: 'Starter',
  description: 'Pacote de entrada.',
  price_amount: 500,
  currency: 'AOA',
  total_views: 1000,
  daily_views: 100,
  duration_days: 7,
  reward_per_view_usd: 0.095,
} as AdPackage;

const offer = {
  store_id: 'store-1',
  package_id: 'pack-1',
  resale_amount: 1000,
  currency: 'AOA',
  commission_pct: 40,
  is_active: true,
} as StorePackageOffer;

describe('PublicPackageTable', () => {
  it('mostra preço, valor da loja, recompensa e prazo', () => {
    render(
      <MemoryRouter>
        <I18nProvider>
          <AuthProvider>
            <PublicPackageTable offers={[{ store, pack, offer }]} />
          </AuthProvider>
        </I18nProvider>
      </MemoryRouter>,
    );

    expect(screen.getByText('Starter')).toBeInTheDocument();
    expect(screen.getByText('Loja Um')).toBeInTheDocument();
    expect(screen.getByText('7 dias')).toBeInTheDocument();
    expect(screen.getByText('comissão 40%')).toBeInTheDocument();
    expect(screen.getByText('1000,00 AOA')).toBeInTheDocument();
  });
});
