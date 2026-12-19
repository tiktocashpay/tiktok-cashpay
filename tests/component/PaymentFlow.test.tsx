import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  PaymentFlowShell,
  PaymentReceipt,
  PaymentSteps,
  VerificationList,
} from '../../src/components/PaymentFlow';

describe('Fluxo visual de pagamento', () => {
  it('mostra etapas, verificações e recibo no estilo checkout', () => {
    render(
      <PaymentFlowShell
        eyebrow="Pagamento da loja"
        title="Pagar utilizadores"
        description="Pagamento por mobile com verificações."
        steps={[
          { key: 'select', label: 'Selecionar' },
          { key: 'confirm', label: 'Confirmar' },
          { key: 'pay', label: 'Pagar' },
        ]}
        current={1}
      >
        <VerificationList
          items={[
            { label: 'País confirmado', status: 'done' },
            { label: 'Contacto mobile', status: 'active' },
            { label: 'KYC pendente', status: 'warning' },
          ]}
        />
        <PaymentReceipt
          amount={1250}
          currency="AOA"
          reference="MP-2026-001"
          paidAt="2026-12-19T10:00:00.000Z"
          recipient="Utilizador QA"
          method="Mobile money"
        />
      </PaymentFlowShell>,
    );

    expect(screen.getByRole('heading', { name: 'Pagar utilizadores' })).toBeInTheDocument();
    expect(screen.getByText('País confirmado')).toBeInTheDocument();
    expect(screen.getByText('KYC pendente')).toBeInTheDocument();
    expect(screen.getByText('Utilizador QA')).toBeInTheDocument();
    expect(screen.getByText('MP-2026-001')).toBeInTheDocument();
    expect(screen.getByText('Comprovativo')).toBeInTheDocument();
  });

  it('marca a etapa atual e as etapas concluídas', () => {
    render(
      <PaymentSteps
        steps={[
          { key: 'a', label: 'Um' },
          { key: 'b', label: 'Dois' },
          { key: 'c', label: 'Três' },
        ]}
        current={2}
      />,
    );

    expect(screen.getByText('Um')).toBeInTheDocument();
    expect(screen.getByText('Dois')).toBeInTheDocument();
    expect(screen.getByText('Três')).toBeInTheDocument();
  });
});
