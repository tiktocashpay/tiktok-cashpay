import { MemoryRouter } from 'react-router-dom';
import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AccountFooter } from '../../src/components/AccountFooter';

function renderFooter() {
  return render(
    <MemoryRouter>
      <AccountFooter />
    </MemoryRouter>,
  );
}

describe('AccountFooter', () => {
  it('mantém a navegação pública e da conta visível na área autenticada', () => {
    renderFooter();
    const footer = screen.getByRole('contentinfo', { name: 'Rodapé da área autenticada' });

    expect(within(footer).getByRole('link', { name: 'Marketplace' })).toHaveAttribute('href', '/mercado');
    expect(within(footer).getByRole('link', { name: 'Visão geral' })).toHaveAttribute('href', '/app/visao-geral');
    expect(within(footer).getByRole('link', { name: 'Segurança e privacidade' })).toHaveAttribute('href', '/app/seguranca');
    expect(within(footer).getByText('Sessão protegida')).toBeInTheDocument();
  });

  it('não expõe atalhos administrativos no rodapé', () => {
    renderFooter();
    const footer = screen.getByRole('contentinfo', { name: 'Rodapé da área autenticada' });

    expect(within(footer).queryByRole('link', { name: /admin/i })).not.toBeInTheDocument();
  });
});
