import { MemoryRouter } from 'react-router-dom';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PublicLayout } from '../../src/components/PublicLayout';
import { AuthProvider } from '../../src/lib/auth';
import { I18nProvider } from '../../src/lib/i18n';

function renderLayout() {
  return render(
    <MemoryRouter>
      <I18nProvider>
        <AuthProvider>
          <PublicLayout>
            <p>Conteúdo público</p>
          </PublicLayout>
        </AuthProvider>
      </I18nProvider>
    </MemoryRouter>,
  );
}

describe('PublicLayout', () => {
  it('mostra o logotipo na barra de navegação', () => {
    renderLayout();
    expect(within(screen.getByRole('banner')).getByRole('link', { name: 'TikTok CashPay — início' })).toBeInTheDocument();
  });

  it('abre e fecha o menu móvel com Escape', () => {
    renderLayout();
    fireEvent.click(screen.getByRole('button', { name: 'Abrir menu' }));
    expect(screen.getByRole('navigation', { name: 'Navegação móvel' })).toBeInTheDocument();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('navigation', { name: 'Navegação móvel' })).not.toBeInTheDocument();
  });

  it('fecha o menu móvel ao clicar fora', () => {
    renderLayout();
    fireEvent.click(screen.getByRole('button', { name: 'Abrir menu' }));
    expect(screen.getByRole('navigation', { name: 'Navegação móvel' })).toBeInTheDocument();
    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole('navigation', { name: 'Navegação móvel' })).not.toBeInTheDocument();
  });
});
