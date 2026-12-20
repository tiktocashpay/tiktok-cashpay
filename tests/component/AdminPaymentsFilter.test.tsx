import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { AuthProvider } from '../../src/lib/auth';
import { I18nProvider } from '../../src/lib/i18n';
import { LocalBackend, resetDemoData } from '../../src/lib/localBackend';
import { ToastProvider } from '../../src/lib/toast';
import { AdminPayments } from '../../src/pages/admin/AdminPayments';

const PASSWORD = 'palavra-passe-forte';
const STORAGE_KEY = 'tiktokcashpay.demo.v1';

function promoteToAdmin(userId: string) {
  const db = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '{}');
  db.roles[userId] = ['admin'];
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
}

async function createPendingStore(backend: LocalBackend, name: string, email: string) {
  await backend.signUp(name, email, PASSWORD, 'Reino Unido');
  const store = await backend.requestStore({
    name,
    description: `Loja ${name} para validar o filtro de pagamentos.`,
    country: 'Reino Unido',
  });
  await backend.submitJoinProof(store.id, {
    reference: `TRX-${name}`,
    paid_on: '2026-12-15',
    proof_name: 'comprovativo.pdf',
    bank_account_id: null,
  });
  await backend.signOut();
  return store;
}

describe('filtro de pagamentos por loja', () => {
  const backend = new LocalBackend();

  beforeEach(() => {
    resetDemoData();
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: (query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: () => undefined,
        removeListener: () => undefined,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
        dispatchEvent: () => false,
      }),
    });
  });

  it('respeita o parâmetro loja da rota e permite voltar a todos', async () => {
    const first = await createPendingStore(backend, 'Loja Filtro A', 'loja.filtro.a@example.com');
    const second = await createPendingStore(backend, 'Loja Filtro B', 'loja.filtro.b@example.com');

    const admin = await backend.signUp('Admin Filtro', 'admin.filtro@example.com', PASSWORD, 'Reino Unido');
    promoteToAdmin(admin.id);
    await backend.signIn(admin.email, PASSWORD);

    render(
      <MemoryRouter initialEntries={[`/admin/pagamentos?loja=${first.id}`]}>
        <I18nProvider>
          <AuthProvider>
            <ToastProvider>
            <AdminPayments />
            </ToastProvider>
          </AuthProvider>
        </I18nProvider>
      </MemoryRouter>,
    );

    expect((await screen.findAllByText(first.name)).length).toBeGreaterThan(0);
    expect(screen.queryAllByText(second.name)).toHaveLength(0);
    expect(screen.getByRole('link', { name: 'Ver todos' })).toHaveAttribute('href', '/admin/pagamentos');
  });
});
