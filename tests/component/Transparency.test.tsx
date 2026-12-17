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

  it('explica o participante sem loja e o pagamento fora da plataforma', async () => {
    renderPage();
    expect(await screen.findByText('O utilizador sem loja não é um detalhe. É o participante principal.')).toBeInTheDocument();
    expect(screen.getByText('O acordo acontece fora da plataforma. O registo fica dentro.')).toBeInTheDocument();
    expect(screen.getByText('AIRTM: liquidação internacional com carteiras locais.')).toBeInTheDocument();
  });

  it('mostra a divisão da receita e os valores publicados', async () => {
    renderPage();
    expect(await screen.findByText('O câmbio é o resultado do pagamento, não uma taxa escondida.')).toBeInTheDocument();
    expect(screen.getByText('Participante recebe')).toBeInTheDocument();
    expect(screen.getByText('Valores publicados agora')).toBeInTheDocument();
  });
});
