import { beforeEach, describe, expect, it } from 'vitest';
import { LocalBackend, resetDemoData } from '../../src/lib/localBackend';
import type { PackagePayload } from '../../src/lib/backend';
import type { Role } from '../../src/types';

const PASSWORD = 'palavra-passe-forte';
const STORAGE_KEY = 'tiktokcashpay.demo.v1';

function assignRoles(userId: string, roles: Role[]) {
  const db = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '{}');
  db.roles[userId] = roles;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
}

async function signInAsFinance(backend: LocalBackend) {
  const session = await backend.signUp('Financeiro Preço', 'financeiro.preco@example.com', PASSWORD, 'Angola');
  assignRoles(session.id, ['finance']);
  return backend.getSession();
}

function packagePayload(overrides: Partial<PackagePayload> = {}): PackagePayload {
  return {
    code: 'starter-teste',
    name: 'Starter Teste',
    description: 'Pacote para testar o preço assistido.',
    price_amount: 500,
    currency: 'AOA',
    total_views: 100,
    daily_views: 20,
    duration_days: 7,
    reward_per_view_usd: 0.095,
    is_active: true,
    sort_order: 1,
    ...overrides,
  };
}

describe('preço assistido e câmbio manual no backend local', () => {
  const backend = new LocalBackend();

  beforeEach(() => {
    resetDemoData();
  });

  it('bloqueia abaixo do custo mesmo com o assistente desligado e aceita o mínimo', async () => {
    await signInAsFinance(backend);

    await expect(backend.savePackage(packagePayload())).rejects.toThrow(/Preço abaixo do mínimo seguro/);
    await expect(
      backend.savePackage(packagePayload({ code: 'starter-livre', price_assistant: false })),
    ).rejects.toThrow(/Preço abaixo do mínimo seguro/);

    const inactive = await backend.savePackage(
      packagePayload({ code: 'starter-inativo', price_assistant: false, is_active: false }),
    );
    expect(inactive.price_amount).toBe(500);

    const safe = await backend.savePackage(packagePayload({ code: 'starter-seguro', price_amount: 15000 }));
    expect(safe.price_amount).toBe(15000);
  });

  it('sincroniza a recompensa do pacote com a configuração global', async () => {
    await signInAsFinance(backend);
    const pack = await backend.savePackage(
      packagePayload({ code: 'starter-sync', price_amount: 16000, reward_per_view_usd: 0.5 }),
    );
    expect(pack.reward_per_view_usd).toBe(0.095);
  });

  it('a alteração manual do câmbio muda o mínimo seguro imediatamente', async () => {
    await signInAsFinance(backend);

    await backend.setCurrencyRate('AOA', 1000);
    const rates = await backend.publicCurrencyRates();
    expect(rates.find((row) => row.currency === 'AOA')?.units_per_usd).toBe(1000);

    await expect(
      backend.savePackage(packagePayload({ code: 'starter-cambio-baixo', price_amount: 7000 })),
    ).rejects.toThrow(/Preço abaixo do mínimo seguro/);

    const safe = await backend.savePackage(packagePayload({ code: 'starter-cambio-seguro', price_amount: 17000 }));
    expect(safe.price_amount).toBe(17000);
  });

  it('não deixa alterar o câmbio sem permissão financeira', async () => {
    const session = await backend.signUp('Membro Comum', 'membro.comum@example.com', PASSWORD, 'Angola');
    assignRoles(session.id, []);
    await backend.getSession();

    await expect(backend.setCurrencyRate('AOA', 1000)).rejects.toThrow(/Acesso restrito à administração/);
  });
});
