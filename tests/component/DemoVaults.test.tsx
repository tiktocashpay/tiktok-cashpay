import { beforeEach, describe, expect, it } from 'vitest';
import { LocalBackend } from '../../src/lib/localBackend';

const STORAGE_KEY = 'tiktokcashpay.demo.v1';

describe('cofres da empresa no modo demo', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('distribui a receita pelos cofres de imposto, participantes e lucro', async () => {
    const backend = new LocalBackend();
    const session = await backend.signUp('Admin Demo', 'admin@demo.test', 'password1234', 'Reino Unido');

    const db = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
    db.roles[session.id] = ['admin'];
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));

    await backend.recordCompanyRevenue('Empresa Demo', 100, 'GBP', 'REF-1', 'teste');
    const vaults = await backend.companyVaultSummary();

    expect(vaults).toEqual([
      { kind: 'participants', currency: 'GBP', balance: 60 },
      { kind: 'profit', currency: 'GBP', balance: 20 },
      { kind: 'tax', currency: 'GBP', balance: 20 },
    ]);
  });
});
