import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '../../src/types';

const auth = vi.hoisted(() => ({
  user: null as SessionUser | null,
}));

vi.mock('../../src/lib/auth', () => ({
  useAuth: () => ({ user: auth.user, loading: false, signIn: vi.fn() }),
}));

vi.mock('../../src/lib/i18n', () => ({
  useI18n: () => ({ t: (key: string) => key, lang: 'pt' }),
}));

vi.mock('../../src/lib/formExamples', () => ({
  useFormExamples: () => ({ email: 'nome@exemplo.com', password: 'palavra-passe' }),
}));

vi.mock('../../src/components/AuthLayout', () => ({
  AuthLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

vi.mock('../../src/components/FacebookAuthButton', () => ({
  FacebookAuthButton: () => null,
}));

import { Login } from '../../src/pages/Login';

function renderLogin(path = '/entrar') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/entrar" element={<Login />} />
        <Route path="/app" element={<div>Feed</div>} />
        <Route path="/app/carteira" element={<div>Carteira</div>} />
        <Route path="/admin" element={<div>Admin</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('entrada na conta', () => {
  beforeEach(() => {
    auth.user = {
      id: 'user-login',
      email: 'membro@example.test',
      full_name: 'Membro Login',
      roles: [],
      isStaff: false,
      isAdmin: false,
    } as unknown as SessionUser;
  });

  it('leva o participante diretamente para o feed', async () => {
    renderLogin();
    expect(await screen.findByText('Feed')).toBeInTheDocument();
  });

  it('mantém o destino pedido em next', async () => {
    renderLogin('/entrar?next=%2Fapp%2Fcarteira');
    expect(await screen.findByText('Carteira')).toBeInTheDocument();
  });

  it('mantém a equipa no painel administrativo', async () => {
    auth.user = { ...auth.user!, isStaff: true } as SessionUser;
    renderLogin();
    expect(await screen.findByText('Admin')).toBeInTheDocument();
  });
});
