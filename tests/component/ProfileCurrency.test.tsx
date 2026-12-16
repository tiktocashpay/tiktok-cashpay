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
});
