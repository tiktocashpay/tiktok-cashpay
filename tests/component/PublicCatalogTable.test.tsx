import { MemoryRouter } from 'react-router-dom';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { AdPackage } from '../../src/types';
import { AuthProvider } from '../../src/lib/auth';
import { PublicCatalogTable } from '../../src/components/PublicCatalogTable';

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
  is_active: true,
} as AdPackage;

describe('PublicCatalogTable', () => {
  it('mostra preço base, visualizações, recompensa e prazo', () => {
    render(
      <MemoryRouter>
        <AuthProvider>
          <PublicCatalogTable packages={[pack]} />
        </AuthProvider>
      </MemoryRouter>,
    );

    expect(screen.getByText('Starter')).toBeInTheDocument();
    expect(screen.getByText('0,43 £')).toBeInTheDocument();
    expect(screen.getByText('GBP')).toBeInTheDocument();
    expect(screen.getByText('1000')).toBeInTheDocument();
    expect(screen.getByText('7 dias')).toBeInTheDocument();
  });
});
