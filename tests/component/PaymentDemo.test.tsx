import { MemoryRouter } from 'react-router-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PaymentDemoPage } from '../../src/pages/PaymentDemo';
import { AuthProvider } from '../../src/lib/auth';
import { I18nProvider } from '../../src/lib/i18n';

function renderDemo() {
  return render(
    <MemoryRouter initialEntries={['/demonstracao-pagamentos']}>
      <I18nProvider>
        <AuthProvider>
          <PaymentDemoPage />
        </AuthProvider>
      </I18nProvider>
    </MemoryRouter>,
  );
}

describe('Demonstração do fluxo de pagamento', () => {
  it('percorre as etapas até ao registo do comprovativo', () => {
    renderDemo();
    expect(screen.getByRole('heading', { name: 'Etapas do pagamento ao participante' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Continuar para o valor' }));
    expect(screen.getByText('2. Confirme o valor e o destino')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Ir para o pagamento' }));
    expect(screen.getByText('3. Efetue o pagamento mobile')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Já paguei — registar comprovativo' }));
    expect(screen.getByText('4. Registe o comprovativo')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Usar comprovativo de exemplo/ }));
    expect(screen.getByText(/5\.0 MB →/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Registar comprovativo' }));
    expect(screen.getByText('Pagamento registado')).toBeInTheDocument();
    expect(screen.getByText('Eliminação do ficheiro após 3 dias')).toBeInTheDocument();
  });
});
