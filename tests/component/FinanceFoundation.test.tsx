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
  await backend.signUp('Lojista Finanças', 'loja.financas@example.com', PASSWORD, 'Reino Unido');
  const store = await backend.requestStore({
    name: 'Loja Finanças',
    description: 'Loja criada para validar a fundação financeira e os cofres.',
    country: 'Reino Unido',
  });
  await backend.submitJoinProof(store.id, {
    reference: 'TRX-FIN-1',
    paid_on: '2026-12-15',
    proof_name: 'comprovativo.pdf',
    bank_account_id: null,
  });
  await backend.signOut();

  const admin = await backend.signUp('Admin Finanças', 'admin.financas@example.com', PASSWORD, 'Reino Unido');
  promoteToAdmin(admin.id);
  const payment = (await backend.adminJoinPayments()).find((row) => row.store_id === store.id)!;
  await backend.reviewJoinPayment(payment.id, 'confirmed', 'Comprovativo validado no extrato.');
  return { store, admin };
}

describe('Fundação financeira', () => {
  const backend = new LocalBackend();

  beforeEach(() => {
    resetDemoData();
  });

  it('regista a receita da assinatura e separa os dois cofres', async () => {
    const { store } = await createActiveStore(backend);

    let summary = await backend.adminFinanceSummary();
    const profit = summary.vaults.find((row) => row.code === 'platform_profit')!;
    const reserve = summary.vaults.find((row) => row.code === 'payment_reserve')!;
    expect(profit.balance).toBe(25);
    expect(reserve.balance).toBe(0);
    expect(summary.subscriptions.confirmed_usd).toBe(25);

    await backend.transferToReserve(10, 'Reserva operacional para pagamentos.');
    summary = await backend.adminFinanceSummary();
    expect(summary.vaults.find((row) => row.code === 'platform_profit')?.balance).toBe(15);
    expect(summary.vaults.find((row) => row.code === 'payment_reserve')?.balance).toBe(10);
    expect(summary.movements.some((row) => row.kind === 'reserve_transfer')).toBe(true);

    await backend.createStoreObligation({
      store_id: store.id,
      kind: 'user_payout',
      amount: 5000,
      currency: 'AOA',
      due_date: '2026-12-31',
      description: 'Valor a regularizar com utilizadores da campanha.',
    });

    summary = await backend.adminFinanceSummary();
    expect(summary.obligations).toHaveLength(1);
    expect(summary.stores[0]?.obligations[0]?.pending_total).toBe(5000);

    const obligation = summary.obligations[0];
    await expect(
      backend.setStoreObligationStatus(obligation.id, 'paid', 'Tentativa sem aprovação.'),
    ).rejects.toThrow('aprovada');
    await backend.setStoreObligationStatus(obligation.id, 'approved', 'Obrigação validada pelo financeiro.');
    await backend.setStoreObligationStatus(obligation.id, 'paid', 'Pagamento confirmado por transferência.');
    summary = await backend.adminFinanceSummary();
    expect(summary.obligations[0]?.status).toBe('paid');
    expect(summary.stores[0]?.obligations[0]?.paid_total).toBe(5000);
  });

  it('mostra as finanças à loja e bloqueia operações sem permissão financeira', async () => {
    const { store } = await createActiveStore(backend);
    await backend.createStoreObligation({
      store_id: store.id,
      kind: 'platform_fee',
      amount: 2500,
      currency: 'AOA',
      due_date: '',
      description: 'Taxa registada para validação da loja.',
    });

    await backend.signOut();
    await backend.signIn('loja.financas@example.com', PASSWORD);
    const storeFinance = await backend.storeFinance(store.id);
    expect(storeFinance.obligations).toHaveLength(1);
    expect(storeFinance.subscriptions.confirmed_usd).toBe(25);
    await expect(backend.transferToReserve(1, 'Sem permissão.')).rejects.toThrow('Acesso restrito');
  });
});
