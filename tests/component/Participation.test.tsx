import { beforeEach, describe, expect, it } from 'vitest';
import { LocalBackend, resetDemoData } from '../../src/lib/localBackend';

const PASSWORD = 'palavra-passe-forte';
const STORAGE_KEY = 'tiktokcashpay.demo.v1';

function promoteToAdmin(userId: string) {
  const db = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '{}');
  db.roles[userId] = ['admin'];
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
}

async function createActiveStore(backend: LocalBackend) {
  await backend.signUp('Lojista Participação', 'loja.participacao@example.com', PASSWORD, 'Reino Unido');
  const store = await backend.requestStore({
    name: 'Loja Participação',
    description: 'Loja usada para validar o bónus de anúncios da declaração.',
    country: 'Reino Unido',
  });
  await backend.submitJoinProof(store.id, {
    reference: 'TRX-PARTICIPACAO',
    paid_on: '2026-12-15',
    proof_name: 'comprovativo.pdf',
    bank_account_id: null,
  });
  await backend.signOut();
  const admin = await backend.signUp('Admin Participação', 'admin.participacao@example.com', PASSWORD, 'Reino Unido');
  promoteToAdmin(admin.id);
  const payment = (await backend.adminJoinPayments()).find((row) => row.store_id === store.id)!;
  await backend.reviewJoinPayment(payment.id, 'confirmed', 'Comprovativo validado.');
  return store;
}

describe('Participação e declaração de rendimentos', () => {
  const backend = new LocalBackend();

  beforeEach(() => {
    resetDemoData();
  });

  it('percorre compra, retorno, declaração, selo e bónus de anúncios', async () => {
    const store = await createActiveStore(backend);
    const beforeStore = (await backend.adminStores()).find((row) => row.id === store.id)!;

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
    const plans = await backend.adminParticipationPlans();
    const plan = plans.find((row) => row.code === 'participacao_inicial')!;
    expect(plan).toBeTruthy();
    await backend.signOut();

    await backend.signIn('loja.participacao@example.com', PASSWORD);
    const purchase = await backend.purchaseParticipationPlan({
      plan_id: plan.id,
      reference: 'PART-REF-001',
      paid_on: '2026-12-15',
      proof_name: 'participation.pdf',
    });
    expect(purchase.status).toBe('pending_payment');
    expect(purchase.threshold_amount).toBeCloseTo(purchase.amount_local * 4.2, 2);
    const threshold = purchase.threshold_amount;
    await backend.signOut();

    await backend.signIn('admin.participacao@example.com', PASSWORD);
    const overview = await backend.adminParticipationOverview();
    const pendingPurchase = overview.find((row) => row.purchase_id === purchase.id)!;
    expect(pendingPurchase.purchase_payment?.status).toBe('submitted');
    expect(pendingPurchase.declaration_status).toBe('not_eligible');
    await backend.reviewParticipationPayment(pendingPurchase.purchase_payment!.id, 'confirmed', 'Pagamento confirmado.');
    await backend.creditParticipationReturn(purchase.id, threshold / 2, 'Retorno um', 'return-1');
    await backend.creditParticipationReturn(purchase.id, threshold / 2, 'Retorno dois', 'return-2');
    await backend.signOut();

    await backend.signIn('loja.participacao@example.com', PASSWORD);
    let summary = await backend.myParticipationSummary();
    expect(summary.purchases[0]?.return_accrued).toBeCloseTo(threshold, 2);
    expect(summary.purchases[0]?.percent_achieved).toBe(420);
    expect(summary.purchases[0]?.declaration_status).toBe('required');
    expect(summary.weekly_total).toBeCloseTo(threshold, 2);
    expect(summary.estimated_fee).toBeCloseTo(threshold * 0.15, 2);

    const declaration = await backend.submitParticipationDeclaration({
      purchase_id: purchase.id,
      period_start: summary.week.start,
      period_end: summary.week.end,
      reference: 'DECL-REF-001',
      paid_on: '2026-12-15',
      proof_name: 'declaration.pdf',
    });
    expect(declaration.fee_amount).toBeCloseTo(threshold * 0.15, 2);
    summary = await backend.myParticipationSummary();
    expect(summary.purchases[0]?.declaration_status).toBe('payment_pending');
    await backend.signOut();

    await backend.signIn('admin.participacao@example.com', PASSWORD);
    await backend.reviewDeclarationPayment(declaration.id, 'confirmed', 'Pagamento da declaração confirmado.');
    await backend.signOut();

    await backend.signIn('loja.participacao@example.com', PASSWORD);
    summary = await backend.myParticipationSummary();
    expect(summary.purchases[0]?.declaration_status).toBe('completed');
    expect(summary.seals).toHaveLength(1);
    expect(summary.seals[0]?.code).toMatch(/^SELO-/);
    expect(summary.benefits).toHaveLength(1);
    expect(summary.benefits[0]?.status).toBe('applied');
    const afterStore = (await backend.myStores()).find((row) => row.id === store.id)!;
    expect(afterStore.ad_limit).toBeGreaterThan(beforeStore.ad_limit);
    expect(afterStore.daily_start_cap).toBeGreaterThan(beforeStore.daily_start_cap ?? 0);
    await backend.signOut();

    await backend.signIn('admin.participacao@example.com', PASSWORD);
    const benefit = summary.benefits[0]!;
    const db = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '{}');
    const storedBenefit = db.declarationBenefits.find((row: { id: string }) => row.id === benefit.id);
    storedBenefit.expires_at = new Date(Date.now() - 1000).toISOString();
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
    expect(await backend.expireDeclarationBenefits()).toBe(1);
    await backend.signOut();

    await backend.signIn('loja.participacao@example.com', PASSWORD);
    const reverted = (await backend.myStores()).find((row) => row.id === store.id)!;
    expect(reverted.ad_limit).toBe(beforeStore.ad_limit);
  });

  it('guarda a configuração de comunidade e bloqueia loja sem comunidade', async () => {
    const admin = await backend.signUp('Admin Comunidade 2', 'admin.comunidade2@example.com', PASSWORD, 'Reino Unido');
    promoteToAdmin(admin.id);
    const saved = await backend.saveCommunitySettings(true, 150);
    expect(saved.community_required).toBe(true);
    expect(saved.community_min_members).toBe(150);
    expect(await backend.adminCommunitySettings()).toEqual(saved);
    await backend.signOut();

    await backend.signUp('Lojista Sem Comunidade', 'loja.sem.comunidade@example.com', PASSWORD, 'Reino Unido');
    await expect(
      backend.requestStore({
        name: 'Loja Sem Comunidade',
        description: 'Loja que deve ser recusada por falta de comunidade.',
        country: 'Reino Unido',
      }),
    ).rejects.toThrow(/comunidade/i);
  });
});
