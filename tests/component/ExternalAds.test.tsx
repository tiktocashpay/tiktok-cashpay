import { beforeEach, describe, expect, it } from 'vitest';
import { LocalBackend, resetDemoData } from '../../src/lib/localBackend';

const PASSWORD = 'palavra-passe-forte';
const STORAGE_KEY = 'tiktokcashpay.demo.v1';

function promoteToAdmin(userId: string) {
  const db = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '{}');
  db.roles[userId] = ['admin'];
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
}

async function createStore(backend: LocalBackend, email: string, planCode: string) {
  await backend.signUp('Gestor Externo', email, PASSWORD, 'Reino Unido', {
    iban: 'AO06000000000000000000001',
    bank_name: 'BAI',
    iban_holder: 'Gestor Externo',
    terms_accepted: true,
    age_confirmed: true,
    terms_version: '2026-12-15',
  });
  const store = await backend.requestStore({
    name: `Loja ${email}`,
    description: 'Loja criada para validar a gestão de publicidade externa.',
    country: 'Reino Unido',
    plan_code: planCode,
  });
  await backend.submitJoinProof(store.id, {
    reference: 'TRX-EXT',
    paid_on: '2026-12-15',
    proof_name: 'comprovativo.pdf',
    bank_account_id: null,
  });
  await backend.signOut();
  const admin = await backend.signUp('Admin Externo', `admin.${email}`, PASSWORD, 'Reino Unido');
  promoteToAdmin(admin.id);
  const payment = (await backend.adminJoinPayments()).find((row) => row.store_id === store.id)!;
  await backend.reviewJoinPayment(payment.id, 'confirmed', 'Pagamento validado.');
  return { store, admin };
}

const requestPayload = {
  company_name: 'Empresa Externa Lda',
  contact_name: 'Ana Silva',
  contact_email: 'ana@empresa.example',
  contact_phone: '+244 900 000 000',
  video_url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
  company_description: 'Empresa de serviços digitais em Luanda.',
  products_description: 'Gestão de redes sociais e produção de vídeo.',
  benefits: 'Mais visibilidade e contacto direto com novos clientes.',
  location: 'Luanda, Angola',
  extra_info: 'Publicar durante a campanha de dezembro.',
};

describe('Publicidade externa', () => {
  const backend = new LocalBackend();

  beforeEach(() => {
    resetDemoData();
  });

  it('só ativa o portal em planos elegíveis e bloqueia RedotPay no Plano 2', async () => {
    const { store } = await createStore(backend, 'loja.externa@example.com', 'plano_2');
    await backend.signIn('loja.externa@example.com', PASSWORD);

    await expect(backend.publicExternalManager(store.slug)).resolves.toMatchObject({ available: false });

    await backend.saveExternalManagerSettings({
      store_id: store.id,
      headline: 'Divulgue a sua empresa',
      description: 'Alcance clientes na TikTok CashPay com revisão de conteúdo.',
      benefits: ['Site e aplicação', 'Zonas estratégicas'],
      price_amount: 15000,
      currency: 'AOA',
      payment_instructions: 'Envie o comprovativo após a transferência.',
      is_active: true,
    });

    await expect(
      backend.saveExternalPayoutMethod({
        store_id: store.id,
        method: 'redotpay',
        label: 'RedotPay',
        account_holder: 'Gestor Externo',
        account_number: 'redot-123',
        bank_name: '',
        country: 'Reino Unido',
        currency: 'AOA',
        is_default: false,
      }),
    ).rejects.toThrow(/último plano/);

    await backend.saveExternalPayoutMethod({
      store_id: store.id,
      method: 'bank_transfer',
      label: 'Transferência BAI',
      account_holder: 'Gestor Externo',
      account_number: 'AO06000000000000000000001',
      bank_name: 'BAI',
      country: 'Reino Unido',
      currency: 'AOA',
      is_default: true,
    });

    const portal = await backend.publicExternalManager(store.slug);
    expect(portal.available).toBe(true);
    expect(portal.methods).toHaveLength(1);
    expect(portal.methods?.[0]?.method).toBe('bank_transfer');
  });

  it('não aceita pedidos enquanto o gestor não tiver um método de recebimento', async () => {
    const { store } = await createStore(backend, 'loja.sem-metodo@example.com', 'plano_2');
    await backend.signIn('loja.sem-metodo@example.com', PASSWORD);
    await backend.saveExternalManagerSettings({
      store_id: store.id,
      headline: 'Divulgue a sua empresa',
      description: 'Alcance clientes na TikTok CashPay com revisão de conteúdo.',
      benefits: ['Site e aplicação'],
      price_amount: 15000,
      currency: 'AOA',
      payment_instructions: 'Envie o comprovativo.',
      is_active: true,
    });

    await expect(backend.publicExternalManager(store.slug)).resolves.toMatchObject({
      available: false,
      reason: /método de recebimento/,
    });
    await expect(backend.createExternalAdRequest(store.slug, requestPayload)).rejects.toThrow(/método de recebimento/);
  });

  it('limita rascunhos repetidos do mesmo email no portal público', async () => {
    const { store } = await createStore(backend, 'loja.limite@example.com', 'plano_2');
    await backend.signIn('loja.limite@example.com', PASSWORD);
    await backend.saveExternalManagerSettings({
      store_id: store.id,
      headline: 'Divulgue a sua empresa',
      description: 'Alcance clientes na TikTok CashPay com revisão de conteúdo.',
      benefits: ['Site e aplicação'],
      price_amount: 15000,
      currency: 'AOA',
      payment_instructions: 'Envie o comprovativo.',
      is_active: true,
    });
    await backend.saveExternalPayoutMethod({
      store_id: store.id,
      method: 'bank_transfer',
      label: 'Transferência BAI',
      account_holder: 'Gestor Externo',
      account_number: 'AO06000000000000000000001',
      bank_name: 'BAI',
      country: 'Reino Unido',
      currency: 'AOA',
      is_default: true,
    });
    await backend.signOut();

    for (let i = 0; i < 3; i += 1) {
      await backend.createExternalAdRequest(store.slug, requestPayload);
    }
    await expect(backend.createExternalAdRequest(store.slug, requestPayload)).rejects.toThrow(
      /demasiados pedidos em aberto para este email/,
    );
  });

  it('recebe pedido público, publica para moderação e permite ao gestor confirmar o pagamento', async () => {
    const { store } = await createStore(backend, 'loja.fluxo@example.com', 'plano_2');
    await backend.signIn('loja.fluxo@example.com', PASSWORD);
    await backend.saveExternalManagerSettings({
      store_id: store.id,
      headline: 'Divulgue a sua empresa',
      description: 'Alcance clientes na TikTok CashPay com revisão de conteúdo.',
      benefits: ['Site e aplicação'],
      price_amount: 15000,
      currency: 'AOA',
      payment_instructions: 'Envie o comprovativo.',
      is_active: true,
    });
    const method = await backend.saveExternalPayoutMethod({
      store_id: store.id,
      method: 'paypal',
      label: 'PayPal',
      account_holder: 'Gestor Externo',
      account_number: 'gestor@example.com',
      bank_name: '',
      country: 'Reino Unido',
      currency: 'USD',
      is_default: true,
    });
    await backend.signOut();

    const created = await backend.createExternalAdRequest(store.slug, requestPayload);
    expect(created.amount).toBe(15000);
    await backend.submitExternalAdPayment(created.request_id, created.public_token, {
      method_id: method.id,
      reference: 'TRX-EXT-001',
      paid_on: '2026-12-15',
      proof_name: 'comprovativo.pdf',
      proof_file: { name: 'comprovativo.pdf', size: 100, type: 'application/pdf' } as File,
    });

    await backend.signIn('loja.fluxo@example.com', PASSWORD);
    const manager = await backend.myExternalAds(store.id);
    expect(manager.usage.used).toBe(1);
    expect(manager.requests[0]?.payment_status).toBe('declared');
    expect(manager.requests[0]?.ad_status).toBe('pending');
    expect(manager.requests[0]?.ad_id).toBeTruthy();

    await backend.managerReviewExternalPayment(manager.requests[0]!.id, 'confirmed', 'Recebido na conta PayPal.');
    const after = await backend.myExternalAds(store.id);
    expect(after.requests[0]?.payment_status).toBe('confirmed');
  });

  it('permite ao admin aprovar o anúncio, configurar limites/prazos e suspender o gestor', async () => {
    const { store } = await createStore(backend, 'loja.admin@example.com', 'plano_2');
    await backend.signIn('loja.admin@example.com', PASSWORD);
    await backend.saveExternalManagerSettings({
      store_id: store.id,
      headline: 'Divulgue a sua empresa',
      description: 'Alcance clientes na TikTok CashPay com revisão de conteúdo.',
      benefits: ['Site e aplicação'],
      price_amount: 15000,
      currency: 'AOA',
      payment_instructions: 'Envie o comprovativo.',
      is_active: true,
    });
    const method = await backend.saveExternalPayoutMethod({
      store_id: store.id,
      method: 'bank_transfer',
      label: 'Transferência BAI',
      account_holder: 'Gestor Externo',
      account_number: 'AO06000000000000000000001',
      bank_name: 'BAI',
      country: 'Reino Unido',
      currency: 'AOA',
      is_default: true,
    });
    await backend.signOut();

    const created = await backend.createExternalAdRequest(store.slug, requestPayload);
    await backend.submitExternalAdPayment(created.request_id, created.public_token, {
      method_id: method.id,
      reference: 'TRX-EXT-002',
      paid_on: '2026-12-15',
      proof_name: 'comprovativo.pdf',
      proof_file: { name: 'comprovativo.pdf', size: 100, type: 'application/pdf' } as File,
    });

    await backend.signIn('admin.loja.admin@example.com', PASSWORD);
    const admin = await backend.adminExternalAds();
    expect(admin.requests).toHaveLength(1);
    await backend.adminReviewExternalAd(admin.requests[0]!.id, 'approved', 'Conteúdo validado.');

    const approved = await backend.adminExternalAds();
    expect(approved.requests[0]?.ad_status).toBe('approved');
    const ads = await backend.listAds({ store: store.slug });
    expect(ads.some((ad) => ad.id === approved.requests[0]?.ad_id && ad.is_external)).toBe(true);
    const session = await backend.nextAd('viewer-external-test');
    expect(session?.ad.is_external).toBe(true);

    await backend.adminSaveExternalPlanLimits('plano_2', 7, false);
    const plans = await backend.adminPlans();
    expect(plans.find((plan) => plan.code === 'plano_2')?.external_ad_limit).toBe(7);

    const settings = await backend.adminSaveValidationSettings({
      store_request_hours: 36,
      external_ad_review_hours: 12,
      external_payment_confirm_hours: 24,
      external_payment_suspension_days: 10,
    });
    expect(settings.external_ad_review_hours).toBe(12);

    await backend.adminSuspendUser(store.owner_id, 10, 'Pagamento externo não confirmado.');
    await backend.signOut();
    await expect(backend.publicExternalManager(store.slug)).resolves.toMatchObject({
      available: false,
      reason: 'O gestor está temporariamente suspenso.',
    });
  });
});
