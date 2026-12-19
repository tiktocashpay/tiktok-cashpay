import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { BrowserRouter, Link, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { BackButton } from '../../src/components/BackButton';

describe('BackButton', () => {
  beforeEach(() => {
    window.history.replaceState({ idx: 0 }, '', '/');
  });

  it('usa a rota anterior do histórico quando existe', async () => {
    render(
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Link to="/detalhe">Abrir detalhe</Link>} />
          <Route
            path="/detalhe"
            element={
              <>
                <BackButton fallback="/app" />
                <p>Detalhe</p>
              </>
            }
          />
          <Route path="/app" element={<p>Área do utilizador</p>} />
        </Routes>
      </BrowserRouter>,
    );

    fireEvent.click(screen.getByText('Abrir detalhe'));
    expect(await screen.findByText('Detalhe')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Voltar' }));

    await waitFor(() => expect(screen.getByText('Abrir detalhe')).toBeInTheDocument());
  });

  it('usa o fallback quando a entrada foi aberta diretamente', async () => {
    window.history.replaceState({ idx: 0 }, '', '/detalhe');

    render(
      <BrowserRouter>
        <Routes>
          <Route path="/detalhe" element={<BackButton fallback="/app" />} />
          <Route path="/app" element={<p>Área do utilizador</p>} />
        </Routes>
      </BrowserRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Voltar' }));

    expect(await screen.findByText('Área do utilizador')).toBeInTheDocument();
  });
});
