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

  it('permite criar conta e atualizar o perfil sem dados bancários', async () => {
    const user = await backend.signUp('Utilizador Sem Banco', 'sem-banco@example.com', PASSWORD, 'Angola');
    expect(user.iban).toBeFalsy();
    expect(user.bank_name).toBeFalsy();
    expect(user.iban_holder).toBeFalsy();

    const updated = await backend.updateProfile({
      full_name: 'Utilizador Sem Banco',
      country: 'Angola',
      phone: null,
      iban: null,
      bank_name: null,
      iban_holder: null,
    });
    expect(updated.iban).toBeNull();
    expect(updated.bank_name).toBeNull();
    expect(updated.iban_holder).toBeNull();
  });
});
