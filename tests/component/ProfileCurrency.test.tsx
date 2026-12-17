import { beforeEach, describe, expect, it } from 'vitest';
import { LocalBackend, resetDemoData } from '../../src/lib/localBackend';

const PASSWORD = 'palavra-passe-forte';

describe('Moeda do perfil', () => {
  const backend = new LocalBackend();

  beforeEach(() => {
    resetDemoData();
  });

  it('define a moeda pelo país no registo', async () => {
    const uk = await backend.signUp('Utilizador Reino Unido', 'uk@example.com', PASSWORD, 'Reino Unido');
    expect(uk.currency).toBe('GBP');
    await backend.signOut();
    const portugal = await backend.signUp('Utilizador Portugal', 'pt@example.com', PASSWORD, 'Portugal');
    expect(portugal.currency).toBe('EUR');
    await backend.signOut();
    const brasil = await backend.signUp('Utilizador Brasil', 'br@example.com', PASSWORD, 'Brasil');
    expect(brasil.currency).toBe('BRL');
  });

  it('aceita a moeda escolhida no registo', async () => {
    const user = await backend.signUp('Utilizador Escolha', 'escolha@example.com', PASSWORD, 'Reino Unido', {
      currency: 'USD',
      iban: 'GB00 0000 0000 0000 0000 00',
      bank_name: 'Barclays',
      iban_holder: 'Utilizador Escolha',
      terms_accepted: true,
      age_confirmed: true,
      terms_version: '2026-12-15',
    });
    expect(user.currency).toBe('USD');
  });
});
