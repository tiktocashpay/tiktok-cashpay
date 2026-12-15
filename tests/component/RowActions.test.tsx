import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { RowAction, RowActions } from '../../src/components/ui';

describe('RowActions', () => {
  it('abre o menu, executa a ação e fecha', () => {
    const onSelect = vi.fn();
    render(
      <RowActions label="Ações da loja">
        <RowAction onSelect={onSelect}>Suspender</RowAction>
      </RowActions>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Ações da loja' }));
    expect(screen.getByRole('menu')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('menuitem', { name: 'Suspender' }));
    expect(onSelect).toHaveBeenCalledOnce();
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('fecha com Escape', () => {
    render(
      <RowActions label="Ações da loja">
        <RowAction onSelect={() => undefined}>Renovar</RowAction>
      </RowActions>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Ações da loja' }));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });
});
