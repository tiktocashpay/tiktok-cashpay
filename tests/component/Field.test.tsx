import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Field } from '../../src/components/ui';

describe('Field', () => {
  it('liga o erro ao controlo e anuncia-o', () => {
    render(
      <Field label="Email" error="Indique um email válido." htmlFor="email">
        <input id="email" />
      </Field>,
    );

    const input = screen.getByLabelText('Email');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAttribute('aria-describedby', 'email-message');
    expect(screen.getByRole('alert')).toHaveTextContent('Indique um email válido.');
  });

  it('liga a ajuda ao controlo quando não há erro', () => {
    render(
      <Field label="Telefone" hint="Opcional." htmlFor="phone">
        <input id="phone" />
      </Field>,
    );

    expect(screen.getByLabelText('Telefone')).toHaveAttribute('aria-describedby', 'phone-message');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
