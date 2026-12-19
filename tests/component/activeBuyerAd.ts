import type { LocalBackend } from '../../src/lib/localBackend';

const PASSWORD = 'palavra-passe-forte';

export async function createActiveBuyerAd(
  backend: LocalBackend,
  options: {
    email: string;
    adminEmail: string;
    country?: string;
    storeName: string;
    adTitle: string;
  },
) {
  await backend.signOut();
  await backend.signIn(options.email, PASSWORD);
  const store = await backend.requestStore({
    name: options.storeName,
    description: 'Loja do comprador usada para validar a compra de pacotes.',
    country: options.country ?? 'Angola',
  });
  await backend.submitJoinProof(store.id, {
    reference: `TRX-${store.id.slice(0, 8)}`,
    paid_on: '2026-12-15',
    proof_name: 'comprovativo.pdf',
    bank_account_id: null,
  });

  await backend.signOut();
  await backend.signIn(options.adminEmail, PASSWORD);
  const payment = (await backend.adminJoinPayments()).find((row) => row.store_id === store.id);
  if (!payment) throw new Error('Pagamento de adesão do comprador não encontrado.');
  await backend.reviewJoinPayment(payment.id, 'confirmed', 'Comprovativo validado.');

  await backend.signOut();
  await backend.signIn(options.email, PASSWORD);
  const ad = await backend.createAd(store.id, {
    title: options.adTitle,
    description: 'Anúncio do comprador para receber as visualizações do pacote.',
    video_url: 'https://example.com/video.mp4',
    category: 'Tecnologia',
    price: 100,
    currency: 'AOA',
  });
  await backend.submitAd(ad.id);

  await backend.signOut();
  await backend.signIn(options.adminEmail, PASSWORD);
  await backend.reviewAd(ad.id, 'approved', 'Anúncio validado.');

  await backend.signOut();
  await backend.signIn(options.email, PASSWORD);
  await backend.setAdStatus(ad.id, 'active');
  return { store, ad };
}
