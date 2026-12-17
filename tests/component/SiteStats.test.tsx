import { beforeEach, describe, expect, it } from 'vitest';
import { LocalBackend, resetDemoData } from '../../src/lib/localBackend';

const PASSWORD = 'palavra-passe-forte';
const STORAGE_KEY = 'tiktokcashpay.demo.v1';

function promoteToAdmin(userId: string) {
  const db = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '{}');
  db.roles[userId] = ['admin'];
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
}

describe('Números do site', () => {
  const backend = new LocalBackend();

  beforeEach(() => {
    resetDemoData();
  });

  it('permite ao administrador criar, editar, ocultar e eliminar números', async () => {
    const admin = await backend.signUp('Admin Números', 'admin.numeros@example.com', PASSWORD, 'Reino Unido');
    promoteToAdmin(admin.id);
    await backend.signOut();
    await backend.signIn('admin.numeros@example.com', PASSWORD);

    const initial = await backend.adminSiteStats();
    expect(initial.length).toBeGreaterThan(0);

    const created = await backend.saveSiteStat({
      label_pt: 'Cidades',
      label_en: 'Cities',
      label_fr: 'Villes',
      value: '18',
      suffix: '',
      sort_order: 99,
      is_active: true,
    });
    expect((await backend.listSiteStats()).some((row) => row.id === created.id)).toBe(true);

    await backend.saveSiteStat({ ...created, value: '21', is_active: false });
    const publicRows = await backend.listSiteStats();
    expect(publicRows.some((row) => row.id === created.id)).toBe(false);

    await backend.deleteSiteStat(created.id);
    expect((await backend.adminSiteStats()).some((row) => row.id === created.id)).toBe(false);
  });
});
