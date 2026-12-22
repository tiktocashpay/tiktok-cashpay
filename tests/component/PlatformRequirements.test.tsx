import { beforeEach, describe, expect, it } from 'vitest';
import { LocalBackend, resetDemoData } from '../../src/lib/localBackend';
import { createActiveBuyerAd } from './activeBuyerAd';
import { COUNTRY_OPTIONS, currencyForCountry } from '../../src/lib/countries';
import { LANGUAGES } from '../../src/lib/i18n';

const PASSWORD = 'palavra-passe-forte';
const STORAGE_KEY = 'tiktokcashpay.demo.v1';

function promoteToAdmin(userId: string) {
  const db = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '{}');
  db.roles[userId] = ['admin'];
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
}

async function createActiveStore(backend: LocalBackend, email: string) {
  await backend.signUp('Lojista Requisitos', email, PASSWORD, 'Reino Unido', {
    iban: 'AO06000000000000000000001',
    bank_name: 'BAI',
    iban_holder: 'Lojista Requisitos',
    terms_accepted: true,
    age_confirmed: true,
    terms_version: '2026-12-15',
  });
  const store = await backend.requestStore({
    name: `Loja ${email}`,
    description: 'Loja criada para validar os novos requisitos da plataforma.',
    country: 'Reino Unido',
  });
  await backend.submitJoinProof(store.id, {
    reference: 'TRX-REQ',
    paid_on: '2026-12-15',
    proof_name: 'comprovativo.pdf',
    bank_account_id: null,
  });
  await backend.signOut();
  const admin = await backend.signUp('Admin Requisitos', `admin.${email}`, PASSWORD, 'Reino Unido');
  promoteToAdmin(admin.id);
  const payment = (await backend.adminJoinPayments()).find((row) => row.store_id === store.id)!;
  await backend.reviewJoinPayment(payment.id, 'confirmed', 'Comprovativo validado.');
  return { store, admin };
}

describe('Requisitos da plataforma', () => {
  const backend = new LocalBackend();

  beforeEach(() => {
    resetDemoData();
  });

  it('apresenta sete idiomas com inglês como predefinição', () => {
    expect(LANGUAGES.map((row) => row.code)).toEqual(['en', 'pt', 'fr', 'es', 'zh', 'de', 'ja']);
  });

  it('tem todos os países e mapeia a moeda pelo país', () => {
    expect(COUNTRY_OPTIONS.length).toBeGreaterThan(200);
    expect(currencyForCountry('Alemanha')).toBe('EUR');
    expect(currencyForCountry('Japão')).toBe('JPY');
    expect(currencyForCountry('Reino Unido')).toBe('GBP');
    expect(currencyForCountry('País inexistente')).toBe('GBP');
    expect(COUNTRY_OPTIONS.some((row) => row.code === 'AO')).toBe(true);
  });

  it('aceita a moeda escolhida no registo', async () => {
    const user = await backend.signUp('Moeda Escolhida', 'moeda@example.com', PASSWORD, 'Reino Unido', {
      currency: 'USD',
      iban: 'AO06000000000000000000001',
      bank_name: 'BAI',
      iban_holder: 'Moeda Escolhida',
      terms_accepted: true,
      age_confirmed: true,
      terms_version: '2026-12-15',
    });
    expect(user.currency).toBe('USD');
  });

  it('publica quatro planos de loja, do mínimo ao máximo', async () => {
    const plans = await backend.plans();
    expect(plans.map((row) => row.code)).toEqual([
      'loja_semestral',
      'plano_2',
      'plano_3',
      'plano_4',
    ]);
    expect(plans[0]?.price_usd).toBe(25);
    expect(plans[3]?.price_usd).toBe(100);
  });

  it('limita a 20 dados ativos por país e método', async () => {
    const admin = await backend.signUp('Admin Bancos', 'bancos@example.com', PASSWORD, 'Reino Unido');
    promoteToAdmin(admin.id);
    const payload = (index: number) => ({
      country: 'Portugal',
      bank_name: `Banco Limite ${index}`,
      account_holder: 'TikTok CashPay',
      currency: 'EUR',
      account_number: `PT50 0000 0000 0000 ${String(index).padStart(4, '0')}`,
      instructions: '',
      is_preferred: false,
      method: 'iban' as const,
      label: `IBAN ${index}`,
    });
    for (let index = 1; index <= 20; index += 1) {
      await backend.saveBankAccount(payload(index));
    }
    await expect(backend.saveBankAccount(payload(21))).rejects.toThrow(/20/);
  });

  it('guarda a empresa e as empresas parceiras no site público', async () => {
    const admin = await backend.signUp('Admin Empresa', 'empresa@example.com', PASSWORD, 'Reino Unido');
    promoteToAdmin(admin.id);
    const profile = await backend.adminSaveCompanyProfile({
      display_name: 'TikTok CashPay Angola',
      legal_name: 'TikTok CashPay Angola, Lda.',
      tax_id: '5000000000',
      email: 'geral@tiktokcashpay.example',
      phone: '+244 900 000 000',
      address: 'Luanda',
      company_type: 'Private company limited by shares',
      registered_office: 'Luanda',
      sic_code: '73110',
      director_name: 'Admin Empresa',
      website: 'https://tiktokcashpay.vercel.app',
      description: 'Marketplace de publicidade em Angola.',
      logo_url: '',
    });
    expect(profile.display_name).toBe('TikTok CashPay Angola');
    expect((await backend.companyProfile()).legal_name).toBe('TikTok CashPay Angola, Lda.');

    const partner = await backend.adminSaveCompanyPartner({
      name: 'Parceiro Teste',
      partnership_type: 'Pagamentos',
      description: 'Parceiro de pagamentos.',
      website: 'https://parceiro.example',
      logo_url: '',
      sort_order: 1,
      is_active: true,
    });
    expect((await backend.companyPartners()).map((row) => row.name)).toEqual(['Parceiro Teste']);
    await backend.adminSaveCompanyPartner({ ...partner, is_active: false });
    expect(await backend.companyPartners()).toHaveLength(0);
    await backend.adminDeleteCompanyPartner(partner.id);
    expect(await backend.adminCompanyPartners()).toHaveLength(0);
  });

  it('guarda e atualiza o IBAN de qualquer utilizador', async () => {
    const user = await backend.signUp('Utilizador IBAN', 'iban@example.com', PASSWORD, 'Portugal', {
      iban: 'PT50000201231234567890154',
      bank_name: 'Banco Teste',
      iban_holder: 'Utilizador IBAN',
      terms_accepted: true,
      age_confirmed: true,
      terms_version: '2026-12-15',
    });
    expect(user.iban).toBe('PT50000201231234567890154');
    const updated = await backend.updateProfile({
      full_name: user.full_name,
      country: user.country,
      phone: null,
      iban: 'PT50000201231234567890155',
    });
    expect(updated.iban).toBe('PT50000201231234567890155');
  });

  it('reserva uma conta IBAN por quatro minutos e não expõe a origem', async () => {
    await backend.signUp('Lojista Banco', 'banco@example.com', PASSWORD, 'Reino Unido', {
      iban: 'GB00 0000 0000 0000 0000 00',
      bank_name: 'Barclays',
      iban_holder: 'Lojista Banco',
      terms_accepted: true,
      age_confirmed: true,
      terms_version: '2026-12-15',
    });
    const store = await backend.requestStore({
      name: 'Loja Banco',
      description: 'Loja para validar a reserva de uma conta IBAN.',
      country: 'Reino Unido',
    });
    const bank = await backend.reserveJoinBankAccount(store.id, 'iban');
    expect(bank?.method).toBe('iban');
    expect(bank?.reserved_until).toBeTruthy();
    expect(new Date(bank!.reserved_until!).getTime()).toBeGreaterThan(Date.now() + 3 * 60 * 1000);
    expect(bank).not.toHaveProperty('created_by');
  });

  it('bloqueia a reutilização do mesmo pacote nos 30 dias seguintes', async () => {
    const { store } = await createActiveStore(backend, 'loja.cooldown@example.com');
    const admin = await backend.signIn('admin.loja.cooldown@example.com', PASSWORD);
    await backend.updateRewardSettings({
      auto_reward_enabled: true,
      reward_per_complete_usd: 0.001,
      store_charge_per_complete_usd: 0.02,
      store_obligation_due_days: 7,
    });
    const pack = await backend.savePackage({
      code: 'pacote-cooldown',
      name: 'Pacote Cooldown',
      description: 'Pacote usado para validar a regra dos 30 dias.',
      price_amount: 1000,
      currency: 'AOA',
      total_views: 100,
      daily_views: 20,
      duration_days: 7,
      reward_per_view_usd: 0.095,
      is_active: true,
      sort_order: 1,
      price_assistant: false,
    });
    await backend.signOut();
    await backend.signIn('loja.cooldown@example.com', PASSWORD);
    const payout = await backend.submitPayoutAccount(store.id, {
      bank_name: 'Banco de Teste',
      account_holder: 'Loja Cooldown',
      country: 'Reino Unido',
      currency: 'AOA',
      account_number: 'AO06000000000000000000001',
    });
    await backend.signOut();
    await backend.signIn('admin.loja.cooldown@example.com', PASSWORD);
    await backend.reviewPayoutAccount(payout.id, 'verified', 'Conta validada.');
    await backend.saveStorePackageOffer({
      store_id: store.id,
      package_id: pack.id,
      resale_amount: 1200,
      currency: 'AOA',
      commission_pct: 10,
      is_active: true,
    });
    expect(admin.id).toBeTruthy();

    await backend.signOut();
    await backend.signUp('Comprador Cooldown', 'comprador.cooldown@example.com', PASSWORD, 'Reino Unido');
    const buyerAd = await createActiveBuyerAd(backend, {
      email: 'comprador.cooldown@example.com',
      adminEmail: 'admin.loja.cooldown@example.com',
      country: 'Reino Unido',
      storeName: 'Loja Comprador Cooldown',
      adTitle: 'Anúncio do comprador cooldown',
    });
    const purchase = await backend.purchasePackage({
      store_id: store.id,
      package_id: pack.id,
      reference: 'TRX-COOLDOWN-1',
      paid_on: '2026-12-15',
      proof_name: 'comprovativo.pdf',
      ad_id: buyerAd.ad.id,
    });
    expect(purchase.status).toBe('proof_submitted');
    const cooldowns = await backend.myPackageCooldowns();
    expect(cooldowns[0]?.package_id).toBe(pack.id);
    await expect(
      backend.purchasePackage({
        store_id: store.id,
        package_id: pack.id,
        reference: 'TRX-COOLDOWN-2',
        paid_on: '2026-12-15',
        proof_name: 'comprovativo.pdf',
        ad_id: buyerAd.ad.id,
      }),
    ).rejects.toThrow(/30 dias/);
  });

  it('permite à loja marcar um pagamento a utilizador como pago', async () => {
    const { store } = await createActiveStore(backend, 'loja.pagamento@example.com');
    await backend.signIn('loja.pagamento@example.com', PASSWORD);

    const db = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '{}');
    db.obligations.unshift({
      id: 'qa-user-payout',
      store_id: store.id,
      store_name: store.name,
      kind: 'user_payout',
      amount: 1500,
      currency: 'AOA',
      status: 'pending',
      due_date: '2026-12-20',
      description: 'Visualização remunerada de teste',
      payment_reference: null,
      source_type: null,
      source_id: null,
      created_at: new Date().toISOString(),
      paid_at: null,
    });
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(db));

    const rows = await backend.storePayoutBeneficiaries(store.id);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.obligation_id).toBe('qa-user-payout');

    await expect(
      backend.storeMarkUserPaymentPaid(store.id, 'qa-user-payout', 'TRX-PAGO-1', ''),
    ).rejects.toThrow(/comprovativo/i);
    await backend.storeMarkUserPaymentPaid(store.id, 'qa-user-payout', 'TRX-PAGO-1', 'comprovativo.pdf');
    const updated = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '{}').obligations.find(
      (row: { id: string }) => row.id === 'qa-user-payout',
    );
    expect(updated.status).toBe('paid');
    expect(updated.payment_reference).toBe('TRX-PAGO-1');
    await expect(backend.storePayoutBeneficiaries(store.id)).resolves.toHaveLength(0);
  });
});
