import { beforeEach, describe, expect, it } from 'vitest';
import { LocalBackend, resetDemoData } from '../../src/lib/localBackend';

const NEW_STORE = {
  name: 'Loja Fluxo QA',
  description: 'Loja usada no teste do fluxo de assinatura e ativação.',
  country: 'Reino Unido',
};

const PASSWORD = 'palavra-passe-forte';
const STORAGE_KEY = 'tiktokcashpay.demo.v1';

function promoteToAdmin(userId: string) {
  const db = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '{}');
  db.roles[userId] = ['admin'];
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
}

describe('Fluxo de assinatura de loja', () => {
  const backend = new LocalBackend();

  beforeEach(() => {
    resetDemoData();
  });

  it('ativa a loja só depois da confirmação do pagamento pelo admin', async () => {
    await backend.signUp('Lojista QA', 'lojista.qa@example.com', PASSWORD, 'Reino Unido');
    const store = await backend.requestStore(NEW_STORE);
    expect(store.status).toBe('payment_pending');

    await backend.submitJoinProof(store.id, {
      reference: 'TRX-99213',
      paid_on: '2026-12-15',
      proof_name: 'comprovativo.pdf',
      bank_account_id: null,
    });
    const pending = await backend.myStores();
    expect(pending[0]?.status).toBe('under_review');

    await expect(
      backend.createAd(store.id, {
        title: 'Anúncio bloqueado',
        description: 'Não deve ser criado antes da ativação da loja.',
        video_url: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ',
        category: 'Comércio',
        price: 1000,
        currency: 'AOA',
      }),
    ).rejects.toThrow('A loja precisa de estar ativa para criar anúncios.');

    await backend.signOut();
    const admin = await backend.signUp('Admin QA', 'admin.qa@example.com', PASSWORD, 'Reino Unido');
    promoteToAdmin(admin.id);
    const payments = await backend.adminJoinPayments();
    const target = payments.find((p) => p.store_id === store.id);
    expect(target?.status).toBe('proof_submitted');

    await backend.reviewJoinPayment(target!.id, 'confirmed', 'Comprovativo conferido no extrato.');

    await backend.signOut();
    await backend.signIn('lojista.qa@example.com', PASSWORD);
    const active = await backend.myStores();
    expect(active[0]?.status).toBe('active');

    const ad = await backend.createAd(store.id, {
      title: 'Anúncio após ativação',
      description: 'Criado para confirmar que a loja ativa já pode publicar.',
      video_url: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ',
      category: 'Comércio',
      price: 1000,
      currency: 'AOA',
    });
    expect(ad.status).toBe('draft');
    await expect(
      backend.updateAd(ad.id, {
        title: 'Anúncio legado alterado',
        description: 'A loja não deve alterar o conteúdo legado.',
        video_url: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ',
        category: 'Comércio',
        price: 1000,
        currency: 'AOA',
      }),
    ).rejects.toThrow(/legado/);
    const submitted = await backend.submitAd(ad.id);
    expect(submitted.status).toBe('submitted');
  });

  it('rejeita o pedido de assinatura com motivo obrigatório', async () => {
    await backend.signUp('Lojista QA', 'lojista.qa@example.com', PASSWORD, 'Reino Unido');
    const store = await backend.requestStore(NEW_STORE);
    await backend.submitJoinProof(store.id, {
      reference: 'TRX-00001',
      paid_on: '2026-12-15',
      proof_name: 'comprovativo.pdf',
      bank_account_id: null,
    });

    await backend.signOut();
    const admin = await backend.signUp('Admin QA', 'admin.qa@example.com', PASSWORD, 'Reino Unido');
    promoteToAdmin(admin.id);
    const payment = (await backend.adminJoinPayments()).find((p) => p.store_id === store.id)!;

    await expect(backend.reviewJoinPayment(payment.id, 'rejected', '   ')).rejects.toThrow('Indique o motivo da decisão.');
    await backend.reviewJoinPayment(payment.id, 'rejected', 'Comprovativo ilegível.');

    await backend.signOut();
    await backend.signIn('lojista.qa@example.com', PASSWORD);
    const stores = await backend.myStores();
    expect(stores[0]?.status).toBe('rejected');
  });
});
