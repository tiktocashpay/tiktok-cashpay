import { beforeEach, describe, expect, it } from 'vitest';
import { LocalBackend, resetDemoData } from '../../src/lib/localBackend';

const PASSWORD = 'palavra-passe-forte';
const STORAGE_KEY = 'tiktokcashpay.demo.v1';

function promoteToAdmin(userId: string) {
  const db = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '{}');
  db.roles[userId] = ['admin'];
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
}

describe('fluxo do banco de anúncios no backend demo', () => {
  const backend = new LocalBackend();

  beforeEach(() => {
    resetDemoData();
  });

  it('cria a loja da plataforma e publica um anúncio até ficar ativo no catálogo', async () => {
    const admin = await backend.signUp('Admin Banco', 'admin.banco@example.com', PASSWORD, 'Reino Unido');
    promoteToAdmin(admin.id);

    const store = await backend.createHouseStore({
      name: 'Plataforma Banco',
      description: 'Loja interna usada para validar o banco de anúncios.',
      country: 'Angola',
    });
    expect(store.is_house).toBe(true);

    const ad = await backend.createAd(store.id, {
      title: 'Campanha inicial',
      description: 'Conteúdo inicial criado para o banco de anúncios da plataforma.',
      video_url: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ',
      category: 'Comércio',
      price: 0,
      currency: 'AOA',
    });
    expect(ad.status).toBe('draft');

    expect((await backend.submitAd(ad.id)).status).toBe('submitted');
    await backend.reviewAd(ad.id, 'approved', 'Conteúdo inicial aprovado.');
    expect((await backend.setAdStatus(ad.id, 'active')).status).toBe('active');

    const catalog = await backend.adminVideoCatalog();
    const row = catalog.store.find((item) => item.id === ad.id);
    expect(row).toMatchObject({ store_id: store.id, status: 'active' });
    expect(row?.is_external).not.toBe(true);
  });
});
