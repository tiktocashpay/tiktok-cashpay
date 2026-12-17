import { beforeEach, describe, expect, it } from 'vitest';
import { LocalBackend, resetDemoData } from '../../src/lib/localBackend';
import type { Role } from '../../src/types';

const PASSWORD = 'palavra-passe-forte';
const STORAGE_KEY = 'tiktokcashpay.demo.v1';

function assignRoles(userId: string, roles: Role[]) {
  const db = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '{}');
  db.roles[userId] = roles;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
}

async function signInAs(backend: LocalBackend, role: Role, suffix: string) {
  const session = await backend.signUp(`Membro ${suffix}`, `membro.${suffix}@example.com`, PASSWORD, 'Reino Unido');
  assignRoles(session.id, [role]);
  return backend.getSession();
}

describe('separação de papéis', () => {
  const backend = new LocalBackend();

  beforeEach(() => {
    resetDemoData();
  });

  it('distingue equipa de administração no perfil de sessão', async () => {
    const finance = await signInAs(backend, 'finance', 'finance');
    expect(finance?.isStaff).toBe(true);
    expect(finance?.isAdmin).toBe(false);

    await backend.signOut();
    const admin = await signInAs(backend, 'admin', 'admin');
    expect(admin?.isStaff).toBe(true);
    expect(admin?.isAdmin).toBe(true);
  });

  it('suporte consulta a fila de moderação mas não decide', async () => {
    await signInAs(backend, 'support', 'support');
    await expect(backend.adminModerationQueue()).resolves.toEqual([]);
    await expect(backend.reviewAd('ad-inexistente', 'approved', 'Tentativa de suporte.')).rejects.toThrow(
      'Sem permissão de moderação.',
    );
  });

  it('financeiro não consulta a fila de moderação', async () => {
    await signInAs(backend, 'finance', 'finance-mod');
    await expect(backend.adminModerationQueue()).rejects.toThrow('Sem permissão para ver a moderação.');
  });

  it('moderador chega à decisão, mas não recebe permissões financeiras', async () => {
    await signInAs(backend, 'moderator', 'moderator');
    await expect(backend.adminModerationQueue()).resolves.toEqual([]);
    await expect(backend.reviewAd('ad-inexistente', 'approved', 'Anúncio de teste.')).rejects.toThrow(
      'Anúncio não encontrado.',
    );
    await expect(backend.adminJoinPayments()).rejects.toThrow('Sem permissão financeira.');
  });

  it('financeiro entra nas operações financeiras e suporte não', async () => {
    await signInAs(backend, 'finance', 'finance-ops');
    await expect(backend.adminJoinPayments()).resolves.toEqual([]);

    await backend.signOut();
    await signInAs(backend, 'support', 'support-ops');
    await expect(backend.adminJoinPayments()).rejects.toThrow('Sem permissão financeira.');
  });

  it('suporte não altera uma loja que não lhe pertence', async () => {
    await backend.signUp('Lojista Owner', 'loja.owner@example.com', PASSWORD, 'Reino Unido');
    const store = await backend.requestStore({
      name: 'Loja do Owner',
      description: 'Loja usada para validar que o suporte não herda poderes de loja.',
      country: 'Reino Unido',
    });
    await backend.signOut();

    await signInAs(backend, 'support', 'support-store');
    await expect(
      backend.updateStore(store.id, {
        name: 'Loja alterada',
        description: 'Tentativa de alteração feita pelo suporte.',
        country: 'Reino Unido',
      }),
    ).rejects.toThrow('Sem permissão para esta loja.');
  });

  it('só administração consulta o catálogo de vídeos', async () => {
    await signInAs(backend, 'support', 'support-videos');
    await expect(backend.adminVideoCatalog()).rejects.toThrow(
      'Apenas administradores podem executar esta ação.',
    );

    await backend.signOut();
    await signInAs(backend, 'admin', 'admin-videos');
    await backend.saveSiteVideo({
      youtube_url: 'https://youtu.be/dQw4w9WgXcQ',
      title: 'Vídeo institucional',
      subtitle: 'Teste do catálogo.',
      sort_order: 1,
      is_active: true,
      autoplay: true,
    });
    const store = await backend.createHouseStore({
      name: 'Loja Catálogo',
      description: 'Loja interna para validar o catálogo administrativo de vídeos.',
      country: 'Reino Unido',
    });
    await backend.createAd(store.id, {
      title: 'Anúncio do catálogo',
      description: 'Anúncio com link de vídeo para o catálogo administrativo.',
      video_url: 'https://vimeo.com/123456789',
      category: 'Comércio',
      price: 1000,
      currency: 'AOA',
    });

    const catalog = await backend.adminVideoCatalog();
    expect(catalog.platform).toHaveLength(1);
    expect(catalog.store).toHaveLength(1);
    expect(catalog.store[0].store_name).toBe('Loja Catálogo');
    expect(catalog.store[0].video_url).toContain('vimeo.com');
  });

  it('só administração consulta e altera acessos', async () => {
    await signInAs(backend, 'support', 'support-staff');
    await expect(backend.adminStaff()).rejects.toThrow('Apenas administradores podem executar esta ação.');

    await backend.signOut();
    await signInAs(backend, 'admin', 'admin-staff');
    const staff = await backend.adminStaff();
    expect(staff.some((member) => member.roles.includes('admin'))).toBe(true);
  });
});
