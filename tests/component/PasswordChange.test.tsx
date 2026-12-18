import { beforeEach, describe, expect, it } from 'vitest';
import { LocalBackend, resetDemoData } from '../../src/lib/localBackend';

const CURRENT = 'palavra-passe-atual';
const NEW = 'palavra-passe-nova';

describe('alteração de palavra-passe', () => {
  const backend = new LocalBackend();

  beforeEach(() => {
    resetDemoData();
  });

  it('rejeita a alteração quando a palavra-passe atual não confere', async () => {
    await backend.signUp('Utilizador Segurança', 'seguranca@example.com', CURRENT, 'Portugal');

    await expect(backend.changePassword('palavra-passe-errada', NEW)).rejects.toThrow(
      'A palavra-passe atual está incorreta.',
    );
    await expect(backend.signIn('seguranca@example.com', CURRENT)).resolves.toMatchObject({
      email: 'seguranca@example.com',
    });
  });

  it('altera a palavra-passe depois de validar a atual', async () => {
    await backend.signUp('Utilizador Segurança', 'seguranca@example.com', CURRENT, 'Portugal');

    await backend.changePassword(CURRENT, NEW);

    await expect(backend.signIn('seguranca@example.com', CURRENT)).rejects.toThrow(
      'Email ou palavra-passe incorretos.',
    );
    await expect(backend.signIn('seguranca@example.com', NEW)).resolves.toMatchObject({
      email: 'seguranca@example.com',
    });
  });

  it('mantém o mínimo de 10 caracteres na nova palavra-passe', async () => {
    await backend.signUp('Utilizador Segurança', 'seguranca@example.com', CURRENT, 'Portugal');

    await expect(backend.changePassword(CURRENT, 'curta')).rejects.toThrow(
      'A palavra-passe deve ter pelo menos 10 caracteres.',
    );
  });

});
