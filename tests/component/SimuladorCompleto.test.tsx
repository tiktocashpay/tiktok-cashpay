import { beforeEach, describe, expect, it } from 'vitest';
import { LocalBackend, resetDemoData } from '../../src/lib/localBackend';
import { createActiveBuyerAd } from './activeBuyerAd';

const PASSWORD = 'palavra-passe-forte';
const STORAGE_KEY = 'tiktokcashpay.demo.v1';
const ADMIN_EMAIL = 'admin.simulador@example.com';
const STORE_EMAIL = 'loja.simulador@example.com';
const BUYER_EMAIL = 'comprador.simulador@example.com';

function promoteToAdmin(userId: string) {
  const db = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '{}');
  db.roles[userId] = ['admin'];
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
}

describe('Simulador completo da plataforma', () => {
  const backend = new LocalBackend();

  beforeEach(() => {
    resetDemoData();
  });

  it('percorre adesão, anúncio, distribuição, venda, pacote, carteira, participação e declaração', async () => {
    // 1. Administração e configuração do produto de participação.
    const admin = await backend.signUp('Admin Simulador', ADMIN_EMAIL, PASSWORD, 'Reino Unido');
    promoteToAdmin(admin.id);
    await backend.updateDeclarationSettings({
      participation_enabled: true,
      declaration_enabled: true,
      participation_requires_kyc: true,
      declaration_threshold_pct: 420,
      declaration_fee_pct: 15,
      declaration_bonus_pct: 18,
      declaration_near_limit_pct: 80,
      declaration_period_days: 7,
    });

    // 2. Lojista pede adesão com o plano de 10 anúncios.
    await backend.signOut();
    await backend.signUp('Lojista Simulador', STORE_EMAIL, PASSWORD, 'Angola');
    const store = await backend.requestStore({
      name: 'Loja Simulador',
      description: 'Loja criada para a simulação completa da plataforma.',
      country: 'Angola',
      plan_code: 'plano_2',
    });
    expect(store.status).toBe('payment_pending');
    expect(store.ad_limit).toBe(10);

    await backend.submitJoinProof(store.id, {
      reference: 'SIM-ADESAO-001',
      paid_on: '2026-12-15',
      proof_name: 'comprovativo-adesao.pdf',
      bank_account_id: null,
    });
    expect((await backend.myStores())[0]?.status).toBe('under_review');

    // 3. Administração confirma o pagamento e ativa a loja.
    await backend.signOut();
    await backend.signIn(ADMIN_EMAIL, PASSWORD);
    const joinPayment = (await backend.adminJoinPayments()).find((row) => row.store_id === store.id)!;
    await backend.reviewJoinPayment(joinPayment.id, 'confirmed', 'Comprovativo de adesão validado.');
    const activeStore = (await backend.adminStores()).find((row) => row.id === store.id)!;
    expect(activeStore.status).toBe('active');
    expect(activeStore.ad_limit).toBe(10);
    expect(activeStore.daily_start_cap).toBe(100);

    // 4. Lojista cria, submete, administração aprova e loja ativa o anúncio.
    await backend.signOut();
    await backend.signIn(STORE_EMAIL, PASSWORD);
    const ad = await backend.createAd(store.id, {
      title: 'Campanha Simulador',
      description: 'Anúncio da simulação completa, com link reproduzível.',
      video_url: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ',
      category: 'Comércio',
      price: 15000,
      currency: 'AOA',
    });
    expect(ad.status).toBe('draft');
    expect((await backend.submitAd(ad.id)).status).toBe('submitted');

    await backend.signOut();
    await backend.signIn(ADMIN_EMAIL, PASSWORD);
    expect((await backend.adminModerationQueue()).some((row) => row.id === ad.id)).toBe(true);
    await backend.reviewAd(ad.id, 'approved', 'Conteúdo e link conformes.');

    await backend.signOut();
    await backend.signIn(STORE_EMAIL, PASSWORD);
    const activeAd = await backend.setAdStatus(ad.id, 'active');
    expect(activeAd.status).toBe('active');

    // 5. Distribuição serve o anúncio e regista uma conclusão.
    const session = await backend.nextAd('viewer-simulador');
    expect(session?.ad.id).toBe(ad.id);
    await backend.recordAdEvent(ad.id, 'complete', 30, 'viewer-simulador', session!.token);
    const metrics = await backend.adMetrics(ad.id);
    expect(metrics.impressions).toBe(1);
    expect(metrics.starts).toBe(1);
    expect(metrics.completions).toBe(1);

    const demoDb = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '{}');
    if (!demoDb.obligations.some((row: { store_id: string; kind: string }) => row.store_id === store.id && row.kind === 'user_payout')) {
      demoDb.obligations.unshift({
        id: 'sim-payout-001',
        store_id: store.id,
        store_name: store.name,
        kind: 'user_payout',
        amount: 100,
        currency: 'AOA',
        status: 'pending',
        due_date: new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10),
        description: 'Pagamento ao utilizador da simulação.',
        payment_reference: null,
        source_type: null,
        source_id: null,
        created_at: new Date().toISOString(),
        paid_at: null,
      });
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(demoDb));
    }
    const payoutObligation = (await backend.storeFinance(store.id)).obligations.find(
      (row) => row.kind === 'user_payout',
    );
    expect(payoutObligation).toBeTruthy();
    await backend.storeMarkUserPaymentPaid(
      store.id,
      payoutObligation!.id,
      'SIM-MP-001',
      'comprovativo-mobile.pdf',
    );
    const reportEnd = new Date().toISOString().slice(0, 10);
    const reportStart = new Date(Date.now() - 4 * 86_400_000).toISOString().slice(0, 10);
    const reportPreview = await backend.previewStorePaymentReport(store.id, reportStart, reportEnd);
    expect(reportPreview.items_count).toBeGreaterThanOrEqual(1);
    expect(reportPreview.shortfall).toBe(0);
    const paymentReport = await backend.submitStorePaymentReport(
      store.id,
      reportStart,
      reportEnd,
      'Relatório do ciclo de 5 dias.',
    );
    expect(paymentReport.status).toBe('submitted');
    expect(paymentReport.items_count).toBeGreaterThanOrEqual(1);

    // 6. Venda direta da loja percorre todos os estados.
    const sale = await backend.createSale(store.id, {
      ad_id: ad.id,
      buyer_name: 'Cliente Simulador',
      buyer_contact: 'cliente@example.com',
      amount: 15000,
      currency: 'AOA',
      note: 'Venda gerada pela simulação.',
    });
    expect(sale.status).toBe('created');
    await backend.updateSaleStatus(sale.id, 'awaiting_payment');
    await backend.updateSaleStatus(sale.id, 'payment_reported');
    expect((await backend.updateSaleStatus(sale.id, 'confirmed')).status).toBe('confirmed');

    // 7. Administração cria pacote e loja configura revenda e conta de receção.
    await backend.signOut();
    await backend.signIn(ADMIN_EMAIL, PASSWORD);
    await backend.updateRewardSettings({
      auto_reward_enabled: true,
      reward_per_complete_usd: 0.001,
      store_charge_per_complete_usd: 0.02,
      store_obligation_due_days: 7,
    });
    const pack = await backend.savePackage({
      code: 'pacote-simulador',
      name: 'Pacote Simulador',
      description: 'Pacote de 100 visualizações para a simulação completa.',
      price_amount: 1000,
      currency: 'AOA',
      total_views: 100,
      daily_views: 20,
      duration_days: 7,
      reward_per_view_usd: 0.095,
      is_active: true,
      sort_order: 10,
      price_assistant: false,
    });

    await backend.signOut();
    await backend.signIn(STORE_EMAIL, PASSWORD);
    const payout = await backend.submitPayoutAccount(store.id, {
      bank_name: 'Banco Simulador',
      account_holder: 'Loja Simulador',
      country: 'Angola',
      currency: 'AOA',
      account_number: 'AO06000000000000000000099',
    });
    await backend.signOut();
    await backend.signIn(ADMIN_EMAIL, PASSWORD);
    await backend.reviewPayoutAccount(payout.id, 'verified', 'Conta de receção validada.');
    await backend.saveStorePackageOffer({
      store_id: store.id,
      package_id: pack.id,
      resale_amount: 1200,
      currency: 'AOA',
      commission_pct: 10,
      is_active: true,
    });

    // 8. Comprador adquire o pacote; loja confirma e recebe comissão na carteira.
    await backend.signOut();
    await backend.signUp('Comprador Simulador', BUYER_EMAIL, PASSWORD, 'Angola');
    const buyerAd = await createActiveBuyerAd(backend, {
      email: BUYER_EMAIL,
      adminEmail: ADMIN_EMAIL,
      storeName: 'Loja Comprador Simulador',
      adTitle: 'Anúncio do comprador',
    });
    const packagePurchase = await backend.purchasePackage({
      store_id: store.id,
      package_id: pack.id,
      reference: 'SIM-PACOTE-001',
      paid_on: '2026-12-15',
      proof_name: 'comprovativo-pacote.pdf',
      ad_id: buyerAd.ad.id,
    });
    expect(packagePurchase.status).toBe('proof_submitted');

    await backend.signOut();
    await backend.signIn(STORE_EMAIL, PASSWORD);
    const confirmedPackage = await backend.reviewPackagePurchase(
      packagePurchase.id,
      'confirmed',
      'Comprovativo do pacote validado.',
    );
    expect(confirmedPackage.status).toBe('confirmed');
    expect(confirmedPackage.views_remaining).toBe(100);

    let wallet = await backend.myWallet();
    expect(wallet.balance.available).toBe(120);
    await backend.requestWithdrawal(50, 'Transferência bancária', 'AO06000000000000000000099');
    expect((await backend.myWallet()).withdrawals[0]?.status).toBe('requested');

    // 9. Administração aprova e paga o levantamento depois de reconhecer a obrigação.
    await backend.signOut();
    await backend.signIn(ADMIN_EMAIL, PASSWORD);
    const adminWallet = await backend.adminWalletOverview();
    const withdrawal = adminWallet.withdrawals.find((row) => row.user_name === 'Lojista Simulador')!;
    await backend.reviewWithdrawal(withdrawal.id, 'approved', 'Dados de pagamento confirmados.');

    const finance = await backend.adminFinanceSummary();
    const obligation = finance.obligations.find((row) => row.kind === 'platform_fee' && row.amount === 1080);
    expect(obligation).toBeTruthy();
    await backend.setStoreObligationStatus(obligation!.id, 'approved', 'Taxa do pacote validada.');
    await backend.setStoreObligationStatus(obligation!.id, 'paid', 'SIM-TAXA-001');
    await backend.payWithdrawal(withdrawal.id, 'SIM-LEV-001', 'Levantamento pago.');

    const paymentReports = await backend.adminStorePaymentReports();
    expect(paymentReports.some((row) => row.id === paymentReport.id)).toBe(true);
    await backend.reviewStorePaymentReport(paymentReport.id, 'approved', 'Relatório de pagamentos validado.');

    await backend.signOut();
    await backend.signIn(STORE_EMAIL, PASSWORD);
    wallet = await backend.myWallet();
    expect(wallet.withdrawals[0]?.status).toBe('paid');

    // 10. Participação: compra, retorno até 420%, declaração, selo e bónus na loja.
    const plan = (await backend.publicParticipationPlans()).find((row) => row.code === 'participacao_inicial')!;
    const participation = await backend.purchaseParticipationPlan({
      plan_id: plan.id,
      reference: 'SIM-PART-001',
      paid_on: '2026-12-15',
      proof_name: 'comprovativo-participacao.pdf',
    });
    expect(participation.status).toBe('pending_payment');
    expect(participation.threshold_amount).toBeCloseTo(participation.amount_local * 4.2, 2);

    await backend.signOut();
    await backend.signIn(ADMIN_EMAIL, PASSWORD);
    const participationOverview = await backend.adminParticipationOverview();
    const pendingPurchase = participationOverview.find((row) => row.purchase_id === participation.id)!;
    expect(pendingPurchase.purchase_payment?.status).toBe('submitted');
    await backend.reviewParticipationPayment(
      pendingPurchase.purchase_payment!.id,
      'confirmed',
      'Pagamento da participação validado.',
    );
    await backend.creditParticipationReturn(
      participation.id,
      participation.threshold_amount,
      'Retorno acumulado da simulação',
      'sim-return-001',
    );

    await backend.signOut();
    await backend.signIn(STORE_EMAIL, PASSWORD);
    let summary = await backend.myParticipationSummary();
    expect(summary.purchases[0]?.declaration_status).toBe('required');
    expect(summary.purchases[0]?.percent_achieved).toBe(420);

    const declaration = await backend.submitParticipationDeclaration({
      purchase_id: participation.id,
      period_start: summary.week.start,
      period_end: summary.week.end,
      reference: 'SIM-DECL-001',
      paid_on: '2026-12-15',
      proof_name: 'comprovativo-declaracao.pdf',
    });
    expect(declaration.status).toBe('payment_pending');
    expect(declaration.fee_amount).toBeCloseTo(summary.weekly_total * 0.15, 2);

    await backend.signOut();
    await backend.signIn(ADMIN_EMAIL, PASSWORD);
    await backend.reviewDeclarationPayment(declaration.id, 'confirmed', 'Declaração e taxa confirmadas.');

    await backend.signOut();
    await backend.signIn(STORE_EMAIL, PASSWORD);
    summary = await backend.myParticipationSummary();
    expect(summary.purchases[0]?.declaration_status).toBe('completed');
    expect(summary.seals).toHaveLength(1);
    expect(summary.seals[0]?.code).toMatch(/^SELO-/);
    expect(summary.benefits).toHaveLength(1);
    expect(summary.benefits[0]?.status).toBe('applied');

    const boostedStore = (await backend.myStores()).find((row) => row.id === store.id)!;
    expect(boostedStore.ad_limit).toBe(11);
    expect(boostedStore.daily_start_cap).toBe(118);

    // 11. Fecho: relatórios e auditoria refletem a simulação.
    await backend.signOut();
    await backend.signIn(ADMIN_EMAIL, PASSWORD);
    const overview = await backend.adminOverview();
    expect(overview.active_stores).toBeGreaterThanOrEqual(1);
    const reports = await backend.adminReports();
    expect(reports.joins.confirmed_count).toBeGreaterThanOrEqual(1);
    const audit = await backend.adminAudit();
    expect(audit.some((row) => row.entity === 'store_join_payments')).toBe(true);
    expect(audit.some((row) => row.entity === 'declaration_records')).toBe(true);
    expect(audit.some((row) => row.entity === 'user_withdrawals')).toBe(true);
    expect(audit.some((row) => row.entity === 'store_payment_reports')).toBe(true);
  });
});
