import { beforeEach, describe, expect, it } from 'vitest';
import { LocalBackend, resetDemoData } from '../../src/lib/localBackend';
import { createActiveBuyerAd } from './activeBuyerAd';

const PASSWORD = 'palavra-passe-forte';
const STORAGE_KEY = 'tiktokcashpay.demo.v1';

function promoteToAdmin(userId: string) {
  const db = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '{}');
  db.roles[userId] = ['admin'];
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
}

async function createActiveStore(backend: LocalBackend, email = 'loja.modelo@example.com') {
  await backend.signUp('Lojista Modelo', email, PASSWORD, 'Angola');
  const store = await backend.requestStore({
    name: `Loja ${email}`,
    description: 'Loja criada para validar o modelo de assinatura semestral.',
    country: 'Angola',
  });
  await backend.submitJoinProof(store.id, {
    reference: 'TRX-MODELO',
    paid_on: '2026-12-15',
    proof_name: 'comprovativo.pdf',
    bank_account_id: null,
  });
  await backend.signOut();
  const admin = await backend.signUp('Admin Modelo', 'admin.modelo@example.com', PASSWORD, 'Reino Unido');
  promoteToAdmin(admin.id);
  const payment = (await backend.adminJoinPayments()).find((row) => row.store_id === store.id)!;
  await backend.reviewJoinPayment(payment.id, 'confirmed', 'Comprovativo validado.');
  return { store, payment };
}

describe('Modelo de assinatura e distribuição', () => {
  const backend = new LocalBackend();

  beforeEach(() => {
    resetDemoData();
  });

  it('atribui uma conta de destino e um período semestral ao pedido', async () => {
    await backend.signUp('Lojista Conta', 'loja.conta@example.com', PASSWORD, 'Reino Unido');
    const store = await backend.requestStore({
      name: 'Loja Conta',
      description: 'Loja usada para validar a rotação de contas bancárias.',
      country: 'Reino Unido',
    });

    expect(await backend.joinBankAvailability('Reino Unido')).toBe(true);
    const bank = await backend.assignedJoinBankAccount(store.id);
    const payment = (await backend.myJoinPayments())[0];

    expect(bank?.id).toBeTruthy();
    expect(payment.bank_account_id).toBe(bank?.id);
    expect(payment.period_months).toBe(6);
    expect(payment.local_currency).toBe('GBP');
    expect(payment.amount_local).toBeCloseTo(25 * 0.79, 2);
  });

  it('marca o plano 2 como recomendado', async () => {
    expect((await backend.plans()).find((plan) => plan.is_featured)?.code).toBe('plano_2');
  });

  it('ativa a assinatura por seis meses e permite renovar', async () => {
    const { store } = await createActiveStore(backend);
    const active = (await backend.adminStores()).find((row) => row.id === store.id)!;
    expect(active.status).toBe('active');
    expect(active.subscription_expires_at).toBeTruthy();

    const firstExpiry = new Date(active.subscription_expires_at!).getTime();

    await backend.renewSubscription(store.id, 6, 'Renovação de teste.');
    const renewed = (await backend.adminStores()).find((row) => row.id === store.id)!;
    expect(new Date(renewed.subscription_expires_at!).getTime()).toBeGreaterThan(firstExpiry);
  });

  it('pedido guarda o plano escolhido e aplica os limites na confirmação', async () => {
    await backend.signUp('Lojista Pro', 'loja.pro@example.com', PASSWORD, 'Reino Unido');
    const store = await backend.requestStore({
      name: 'Loja Pro',
      description: 'Loja criada para validar a escolha do plano Pro na adesão.',
      country: 'Reino Unido',
      plan_code: 'plano_2',
    });
    expect(store.plan_code).toBe('plano_2');
    expect(store.ad_limit).toBe(10);

    const payment = (await backend.myJoinPayments())[0];
    expect(payment.plan_code).toBe('plano_2');
    expect(payment.amount_usd).toBe(45);
    expect(payment.period_months).toBe(6);

    await backend.submitJoinProof(store.id, {
      reference: 'TRX-PLANO-PRO',
      paid_on: '2026-12-15',
      proof_name: 'comprovativo.pdf',
      bank_account_id: null,
    });
    await backend.signOut();
    const admin = await backend.signUp('Admin Plano Pro', 'admin.plano.pro@example.com', PASSWORD, 'Reino Unido');
    promoteToAdmin(admin.id);
    const pending = (await backend.adminJoinPayments()).find((row) => row.store_id === store.id)!;
    await backend.reviewJoinPayment(pending.id, 'confirmed', 'Pagamento do plano Pro validado.');

    const active = (await backend.adminStores()).find((row) => row.id === store.id)!;
    expect(active.plan_code).toBe('plano_2');
    expect(active.ad_limit).toBe(10);
    expect(active.daily_start_cap).toBe(100);
  });

  it('admin cria planos e só os ativos aparecem às lojas', async () => {
    const admin = await backend.signUp('Admin Planos', 'admin.planos@example.com', PASSWORD, 'Reino Unido');
    promoteToAdmin(admin.id);

    await backend.savePlan({
      code: 'loja_pro',
      name: 'Loja Pro',
      description: 'Plano com mais anúncios.',
      price_usd: 45,
      period_months: 6,
      daily_start_cap: 100,
      ad_limit: 10,
      retention_pct: 40,
      priority: 10,
      max_stores: 2,
      features: ['10 anúncios', 'Prioridade'],
      is_active: true,
      is_featured: true,
    });
    await backend.savePlan({
      code: 'loja_oculta',
      name: 'Loja Oculta',
      description: 'Plano em preparação.',
      price_usd: 60,
      period_months: 6,
      daily_start_cap: 50,
      ad_limit: 5,
      retention_pct: 50,
      priority: 0,
      max_stores: 1,
      features: [],
      is_active: false,
      is_featured: false,
    });

    const adminRows = await backend.adminPlans();
    expect(adminRows.some((row) => row.code === 'loja_oculta')).toBe(true);
    const publicRows = await backend.plans();
    expect(publicRows.some((row) => row.code === 'loja_pro')).toBe(true);
    expect(publicRows.some((row) => row.code === 'loja_oculta')).toBe(false);
  });

  it('respeita o limite de lojas definido no plano', async () => {
    const admin = await backend.signUp('Admin Limite Lojas', 'admin.limite.lojas@example.com', PASSWORD, 'Reino Unido');
    promoteToAdmin(admin.id);
    await backend.savePlan({
      code: 'loja_dupla',
      name: 'Loja Dupla',
      description: 'Plano para validar o limite de duas lojas.',
      price_usd: 60,
      period_months: 6,
      daily_start_cap: 100,
      ad_limit: 10,
      retention_pct: 40,
      priority: 10,
      max_stores: 2,
      features: ['Duas lojas'],
      is_active: true,
      is_featured: false,
    });
    await backend.signOut();

    await backend.signUp('Lojista Duplo', 'loja.dupla@example.com', PASSWORD, 'Angola');
    const first = await backend.requestStore({
      name: 'Loja Dupla Um',
      description: 'Primeira loja do plano com limite de duas lojas.',
      country: 'Angola',
      plan_code: 'loja_dupla',
    });
    const second = await backend.requestStore({
      name: 'Loja Dupla Dois',
      description: 'Segunda loja do plano com limite de duas lojas.',
      country: 'Angola',
      plan_code: 'loja_dupla',
    });

    expect(first.plan_code).toBe('loja_dupla');
    expect(second.plan_code).toBe('loja_dupla');
    await expect(
      backend.requestStore({
        name: 'Loja Dupla Três',
        description: 'Terceira loja que deve exceder o limite do plano.',
        country: 'Angola',
        plan_code: 'loja_dupla',
      }),
    ).rejects.toThrow(/máximo 2 loja/);
  });

  it('admin cria pacote e a loja define a sua revenda', async () => {
    const { store } = await createActiveStore(backend, 'loja.pacotes@example.com');
    await backend.updateRewardSettings({
      auto_reward_enabled: true,
      reward_per_complete_usd: 0.001,
      store_charge_per_complete_usd: 0.02,
      store_obligation_due_days: 7,
    });
    const pack = await backend.savePackage({
      code: 'pacote-teste',
      name: 'Pacote Teste',
      description: 'Pacote usado no teste de revenda.',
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
    await backend.signIn('loja.pacotes@example.com', PASSWORD);
    const offer = await backend.saveStorePackageOffer({
      store_id: store.id,
      package_id: pack.id,
      resale_amount: 1200,
      currency: 'AOA',
      commission_pct: 10,
      is_active: true,
    });

    expect(offer.resale_amount).toBe(1200);
    const offers = await backend.storePackageOffers(store.id);
    expect(offers).toHaveLength(1);
    expect(offers[0]?.package_id).toBe(pack.id);
  });

  it('utilizador compra pacote e a loja confirma as visualizações', async () => {
    const { store } = await createActiveStore(backend, 'loja.venda@example.com');
    await backend.updateRewardSettings({
      auto_reward_enabled: true,
      reward_per_complete_usd: 0.001,
      store_charge_per_complete_usd: 0.02,
      store_obligation_due_days: 7,
    });
    const pack = await backend.savePackage({
      code: 'pacote-compra',
      name: 'Pacote Compra',
      description: 'Pacote para validar a compra e a confirmação.',
      price_amount: 1000,
      currency: 'AOA',
      total_views: 100,
      daily_views: 20,
      duration_days: 7,
      reward_per_view_usd: 0.095,
      is_active: true,
      sort_order: 2,
      price_assistant: false,
    });

    await backend.signOut();
    await backend.signIn('loja.venda@example.com', PASSWORD);
    const payout = await backend.submitPayoutAccount(store.id, {
      bank_name: 'Banco de Teste',
      account_holder: 'Loja Venda',
      country: 'Reino Unido',
      currency: 'AOA',
      account_number: 'AO06000000000000000000001',
    });
    await backend.signOut();
    await backend.signIn('admin.modelo@example.com', PASSWORD);
    await backend.reviewPayoutAccount(payout.id, 'verified', 'Conta validada.');
    await backend.saveStorePackageOffer({
      store_id: store.id,
      package_id: pack.id,
      resale_amount: 1200,
      currency: 'AOA',
      commission_pct: 10,
      is_active: true,
    });

    await backend.signOut();
    const buyer = await backend.signUp('Comprador Pacote', 'comprador.pacote@example.com', PASSWORD, 'Angola');
    const buyerAd = await createActiveBuyerAd(backend, {
      email: 'comprador.pacote@example.com',
      adminEmail: 'admin.modelo@example.com',
      storeName: 'Loja Comprador Pacote',
      adTitle: 'Anúncio do comprador pacote',
    });
    const purchase = await backend.purchasePackage({
      store_id: store.id,
      package_id: pack.id,
      reference: 'TRX-PACOTE-1',
      paid_on: '2026-12-15',
      proof_name: 'comprovativo.pdf',
      ad_id: buyerAd.ad.id,
    });
    expect(purchase.status).toBe('proof_submitted');
    expect(purchase.buyer_id).toBe(buyer.id);
    expect(await backend.myPackagePurchases()).toHaveLength(1);

    await backend.signOut();
    await backend.signIn('loja.venda@example.com', PASSWORD);
    const confirmed = await backend.reviewPackagePurchase(purchase.id, 'confirmed', 'Comprovativo validado.');
    expect(confirmed.status).toBe('confirmed');
    expect(confirmed.views_remaining).toBe(100);
    expect(confirmed.expires_at).toBeTruthy();
    expect(await backend.storePackagePurchases(store.id)).toHaveLength(1);

    const wallet = await backend.myWallet();
    expect(wallet.can_request).toBe(true);
    expect(wallet.earnings[0]?.amount).toBe(120);
    expect(wallet.earnings[0]?.store_name).toBe(store.name);
    expect(wallet.balance.available).toBe(120);
    const finance = await backend.storeFinance(store.id);
    expect(finance.obligations.some((row) => row.kind === 'platform_fee' && row.amount === 1080)).toBe(true);

    await backend.requestWithdrawal(50, 'Transferência bancária', 'AO06000000000000000000001');
    expect((await backend.myWallet()).withdrawals[0]?.amount).toBe(50);

    await backend.signOut();
    await backend.signIn('admin.modelo@example.com', PASSWORD);
    const adminWallet = await backend.adminWalletOverview();
    expect(adminWallet.revenues.some((row) => row.amount === 1080 && row.currency === 'AOA')).toBe(true);
    const financeBefore = await backend.adminFinanceSummary();
    const obligation = financeBefore.obligations.find((row) => row.kind === 'platform_fee' && row.amount === 1080);
    expect(obligation).toBeTruthy();
    const reserveBefore = financeBefore.vaults.find((row) => row.code === 'payment_reserve' && row.currency === 'AOA')?.balance ?? 0;
    await backend.setStoreObligationStatus(obligation!.id, 'approved', 'Taxa validada.');
    await backend.setStoreObligationStatus(obligation!.id, 'paid', 'TRX-PAGAMENTO-1');
    const financeAfter = await backend.adminFinanceSummary();
    const paidObligation = financeAfter.obligations.find((row) => row.id === obligation!.id);
    expect(paidObligation?.status).toBe('paid');
    expect(paidObligation?.payment_reference).toBe('TRX-PAGAMENTO-1');
    const reserveAfter = financeAfter.vaults.find((row) => row.code === 'payment_reserve' && row.currency === 'AOA')?.balance ?? 0;
    expect(Math.round((reserveAfter - reserveBefore) * 100) / 100).toBe(1080);

    const report = await backend.adminPackageFinanceReport();
    expect(report.totals.sales_count).toBe(1);
    expect(report.by_currency[0]?.currency).toBe('AOA');
    expect(report.by_currency[0]?.gross).toBe(1200);
    expect(report.by_currency[0]?.commission).toBe(120);
    expect(report.by_currency[0]?.recognized).toBe(1080);
    expect(report.by_currency[0]?.received).toBe(1080);
    expect(report.by_currency[0]?.pending).toBe(0);
    expect(report.by_store[0]?.store_name).toBe(store.name);
    expect(report.by_package[0]?.package_name).toBe(pack.name);
    expect(report.by_day).toHaveLength(1);
    expect((await backend.adminPackageFinanceReport('2099-01-01')).totals.sales_count).toBe(0);
    const withdrawal = adminWallet.withdrawals[0];
    expect(withdrawal.user_name).toBe('Lojista Modelo');
    await backend.reviewWithdrawal(withdrawal.id, 'approved', 'Dados de pagamento confirmados.');
    expect((await backend.adminWalletOverview()).withdrawals[0]?.status).toBe('approved');
  });

  it('separa permissões administrativas das financeiras', async () => {
    const finance = await backend.signUp('Financeiro Modelo', 'financeiro.modelo@example.com', PASSWORD, 'Reino Unido');
    const db = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '{}');
    db.roles[finance.id] = ['finance'];
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(db));

    await expect(
      backend.createHouseStore({
        name: 'Loja Financeira',
        description: 'Não deve ser criada por um perfil apenas financeiro.',
        country: 'Reino Unido',
      }),
    ).rejects.toThrow(/administradores/i);
    await expect(
      backend.saveDistributionRules({
        frequency_cap_per_hour: 3,
        min_quality_score: 0.35,
        max_share_per_store_pct: 45,
        house_share_pct: 60,
      }),
    ).rejects.toThrow(/administradores/i);
    await expect(backend.adminJoinPayments()).resolves.toEqual([]);
    await expect(backend.adminBankAccounts()).resolves.toHaveLength(20);
    await expect(backend.adminPayouts()).resolves.toEqual([]);

    const moderator = await backend.signUp('Moderador Modelo', 'moderador.modelo@example.com', PASSWORD, 'Reino Unido');
    const modDb = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '{}');
    modDb.roles[moderator.id] = ['moderator'];
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(modDb));
    const overview = await backend.adminOverview();
    expect(overview.pending_payments).toBe(0);
    expect(overview.join_confirmed_usd).toBe(0);
    const reports = await backend.adminReports();
    expect(reports.joins.confirmed_usd).toBe(0);
    expect(reports.joins.confirmed_count).toBe(0);
    expect(reports.payouts.verified).toBe(0);
    const audit = await backend.adminAudit();
    expect(audit.some((row) => row.entity === 'store_join_payments')).toBe(false);
    await expect(backend.adminJoinPayments()).rejects.toThrow(/financeira/i);
    await expect(backend.adminBankAccounts()).rejects.toThrow(/financeira/i);
  });

  it('cria loja da plataforma e aplica limite diário', async () => {
    const admin = await backend.signUp('Admin Loja', 'admin.loja@example.com', PASSWORD, 'Reino Unido');
    promoteToAdmin(admin.id);

    const house = await backend.createHouseStore({
      name: 'TikTok CashPay Seleção',
      description: 'Inventário próprio da plataforma para campanhas internas.',
      country: 'Reino Unido',
    });
    expect(house.is_house).toBe(true);
    expect(house.status).toBe('active');

    await backend.setStoreDistribution(house.id, 1200, true, 'Ajuste de teste.');
    const updated = (await backend.adminStores()).find((row) => row.id === house.id)!;
    expect(updated.daily_start_cap).toBe(1200);
    expect(updated.is_house).toBe(true);

    await expect(backend.renewSubscription(house.id, 6, 'Não aplicável.')).rejects.toThrow(/plataforma/i);
    await expect(backend.setStoreDistribution(house.id, 1200, false, 'Não aplicável.')).rejects.toThrow(/marcador/i);
  });
});

describe('Consumo de visualizações de pacotes', () => {
  const backend = new LocalBackend();

  beforeEach(() => {
    resetDemoData();
  });

  it('desconta uma visualização quando o anúncio associado é servido', async () => {
    const { store: sellerStore } = await createActiveStore(backend, 'loja.vendedora@example.com');
    await backend.updateRewardSettings({
      auto_reward_enabled: true,
      reward_per_complete_usd: 0.001,
      store_charge_per_complete_usd: 0.02,
      store_obligation_due_days: 7,
    });
    const pack = await backend.savePackage({
      code: 'pacote-consumo',
      name: 'Pacote Consumo',
      description: 'Pacote para validar o consumo de visualizações.',
      price_amount: 1000,
      currency: 'AOA',
      total_views: 100,
      daily_views: 20,
      duration_days: 7,
      reward_per_view_usd: 0.095,
      is_active: true,
      sort_order: 3,
      price_assistant: false,
    });

    await backend.signOut();
    await backend.signIn('loja.vendedora@example.com', PASSWORD);
    const payout = await backend.submitPayoutAccount(sellerStore.id, {
      bank_name: 'Banco de Teste',
      account_holder: 'Loja Vendedora',
      country: 'Reino Unido',
      currency: 'AOA',
      account_number: 'AO06000000000000000000002',
    });
    await backend.signOut();
    await backend.signIn('admin.modelo@example.com', PASSWORD);
    await backend.reviewPayoutAccount(payout.id, 'verified', 'Conta validada.');
    await backend.saveStorePackageOffer({
      store_id: sellerStore.id,
      package_id: pack.id,
      resale_amount: 1200,
      currency: 'AOA',
      commission_pct: 10,
      is_active: true,
    });

    await backend.signOut();
    await backend.signUp('Comprador Loja', 'loja.compradora@example.com', PASSWORD, 'Reino Unido');
    const buyerStore = await backend.requestStore({
      name: 'Loja Compradora',
      description: 'Loja usada para validar o consumo de visualizações de pacotes.',
      country: 'Reino Unido',
    });
    await backend.submitJoinProof(buyerStore.id, {
      reference: 'TRX-COMPRADOR',
      paid_on: '2026-12-15',
      proof_name: 'comprovativo.pdf',
      bank_account_id: null,
    });
    await backend.signOut();
    await backend.signIn('admin.modelo@example.com', PASSWORD);
    const buyerPayment = (await backend.adminJoinPayments()).find((row) => row.store_id === buyerStore.id)!;
    await backend.reviewJoinPayment(buyerPayment.id, 'confirmed', 'Comprovativo validado.');

    await backend.signOut();
    await backend.signIn('loja.compradora@example.com', PASSWORD);
    const ad = await backend.createAd(buyerStore.id, {
      title: 'Anúncio do comprador',
      description: 'Anúncio para consumir as visualizações do pacote.',
      video_url: 'https://example.com/video.mp4',
      category: 'Tecnologia',
      price: 100,
      currency: 'AOA',
    });
    await backend.submitAd(ad.id);
    await backend.signOut();
    await backend.signIn('admin.modelo@example.com', PASSWORD);
    await backend.reviewAd(ad.id, 'approved', 'Anúncio validado.');
    await backend.signOut();
    await backend.signIn('loja.compradora@example.com', PASSWORD);
    await backend.setAdStatus(ad.id, 'active');

    const purchase = await backend.purchasePackage({
      store_id: sellerStore.id,
      package_id: pack.id,
      reference: 'TRX-CONSUMO-1',
      paid_on: '2026-12-15',
      proof_name: 'comprovativo.pdf',
      ad_id: ad.id,
    });
    expect(purchase.ad_id).toBe(ad.id);

    await backend.signOut();
    await backend.signIn('loja.vendedora@example.com', PASSWORD);
    await backend.reviewPackagePurchase(purchase.id, 'confirmed', 'Comprovativo validado.');
    await backend.signOut();
    await backend.signIn('loja.compradora@example.com', PASSWORD);
    expect((await backend.myPackagePurchases())[0]?.views_remaining).toBe(100);

    const session = await backend.nextAd('viewer-package-1');
    expect(session?.ad.id).toBe(ad.id);
    expect((await backend.myPackagePurchases())[0]?.views_remaining).toBe(99);
  });
});
