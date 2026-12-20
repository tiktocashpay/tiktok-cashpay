import { MemoryRouter } from 'react-router-dom';
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { AuthProvider } from '../../src/lib/auth';
import { I18nProvider } from '../../src/lib/i18n';
import { Transparency } from '../../src/pages/Transparency';

function renderPage() {
  return render(
    <MemoryRouter>
      <I18nProvider>
        <AuthProvider>
          <Transparency />
        </AuthProvider>
      </I18nProvider>
    </MemoryRouter>,
  );
}

describe('Transparency', () => {
  beforeEach(() => {
    localStorage.setItem('tiktokcashpay.language', 'pt');
  });

  it('explica o participante gratuito e o pagamento a partir do cofre', async () => {
    renderPage();
    expect(await screen.findByText('O participante entra grátis e recebe por tarefas reais.')).toBeInTheDocument();
    expect(screen.getByText('A empresa recebe primeiro. O pagamento ao participante sai do cofre.')).toBeInTheDocument();
    expect(screen.getByText('AIRTM: liquidação internacional com carteiras locais.')).toBeInTheDocument();
  });

  it('mostra a divisão da receita e os valores publicados', async () => {
    renderPage();
    expect(await screen.findByText('O câmbio é o resultado do pagamento, não uma taxa escondida.')).toBeInTheDocument();
    expect(screen.getByText('Participante recebe')).toBeInTheDocument();
    expect(screen.getByText('Valores publicados agora')).toBeInTheDocument();
  });
});
