import { beforeEach, describe, expect, it } from 'vitest';
import { LocalBackend, resetDemoData } from '../../src/lib/localBackend';

const PASSWORD = 'palavra-passe-forte';
const STORAGE_KEY = 'publyx.demo.v1';

function promoteToAdmin(userId: string) {
  const db = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '{}');
  db.roles[userId] = ['admin'];
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
}

describe('Carteira e levantamentos', () => {
  const backend = new LocalBackend();

  beforeEach(() => {
    resetDemoData();
  });

  it('define a moeda pelo país no registo', async () => {
    const angola = await backend.signUp('Utilizador Angola', 'ao@example.com', PASSWORD, 'Angola');
    expect(angola.currency).toBe('AOA');
    await backend.signOut();
    const portugal = await backend.signUp('Utilizador Portugal', 'pt@example.com', PASSWORD, 'Portugal');
    expect(portugal.currency).toBe('EUR');
    await backend.signOut();
    const brasil = await backend.signUp('Utilizador Brasil', 'br@example.com', PASSWORD, 'Brasil');
    expect(brasil.currency).toBe('BRL');
  });

  it('declara valores, limita a 100 USD, paga sem taxa e separa a reserva', async () => {
    const user = await backend.signUp('Utilizador Carteira', 'carteira@example.com', PASSWORD, 'Portugal');
    await backend.signOut();

    const admin = await backend.signUp('Admin Carteira', 'admin.carteira@example.com', PASSWORD, 'Angola');
    promoteToAdmin(admin.id);

    await backend.declareUserEarning(user.id, 50, 'EUR', 'Visualizações validadas e revenda de anúncios.');
    await backend.recordCompanyRevenue('Empresa Demo', 200, 'EUR', 'TRX-EMPRESA-1', 'Orçamento de campanha.');
    await backend.transferToReserve(50, 'Reserva para pagar utilizadores.', 'EUR');

    const overview = await backend.adminWalletOverview();
    const walletUser = overview.users.find((row) => row.user_id === user.id)!;
    expect(walletUser.balance.available).toBe(50);
    expect(walletUser.currency).toBe('EUR');
    expect(overview.totals.company_revenue_usd).toBeCloseTo(217.39, 2);

    await backend.signOut();
    await backend.signIn('carteira@example.com', PASSWORD);
    const wallet = await backend.myWallet();
    expect(wallet.can_request).toBe(true);
    expect(wallet.limit_usd).toBe(100);
    expect(wallet.fee_pct).toBe(0);
    expect(wallet.sla_hours).toBe(48);
    expect(wallet.balance.available).toBe(50);

    await backend.requestWithdrawal(50, 'Transferência bancária', 'PT50 0000 0000 0000 0000 0000 0');
    let mine = await backend.myWallet();
    expect(mine.withdrawals[0]?.status).toBe('requested');
    expect(mine.withdrawals[0]?.fee_amount).toBe(0);
    expect(mine.withdrawals[0]?.amount_usd).toBeCloseTo(54.35, 2);
    expect(new Date(mine.withdrawals[0]!.due_at).getTime() - Date.now()).toBeGreaterThan(47 * 3600_000);
    expect(mine.balance.available).toBe(0);

    await backend.signOut();
    await backend.signIn('admin.carteira@example.com', PASSWORD);
    const pending = (await backend.adminWalletOverview()).withdrawals[0]!;
    await backend.reviewWithdrawal(pending.id, 'approved', 'Atividade e saldo coerentes.');
    await backend.payWithdrawal(pending.id, 'REF-PAGAMENTO-1', 'Pagamento confirmado.');
    const paidOverview = await backend.adminWalletOverview();
    expect(paidOverview.withdrawals[0]?.status).toBe('paid');
    expect(paidOverview.totals.paid_withdrawals_usd).toBeCloseTo(54.35, 2);
    expect(paidOverview.totals.liability_usd).toBe(0);

    await backend.signOut();
    await backend.signIn('carteira@example.com', PASSWORD);
    mine = await backend.myWallet();
    expect(mine.balance.paid).toBe(50);
    expect(mine.balance.available).toBe(0);

    await backend.signOut();
    await backend.signIn('admin.carteira@example.com', PASSWORD);
    await backend.declareUserEarning(user.id, 200, 'EUR', 'Novo valor declarado.');
    await backend.signOut();
    await backend.signIn('carteira@example.com', PASSWORD);
    await expect(
      backend.requestWithdrawal(200, 'Transferência bancária', 'PT50 0000 0000 0000 0000 0000 0'),
    ).rejects.toThrow('limite');
  });

  it('bloqueia levantamentos de proprietários de loja', async () => {
    await backend.signUp('Lojista Carteira', 'loja.carteira@example.com', PASSWORD, 'Angola');
    await backend.requestStore({
      name: 'Loja Carteira',
      description: 'Loja usada para validar o bloqueio de levantamentos de lojistas.',
      country: 'Angola',
    });

    const wallet = await backend.myWallet();
    expect(wallet.can_request).toBe(false);
    await expect(
      backend.requestWithdrawal(10, 'Transferência bancária', 'AO00 0000 0000 0000 0000 0'),
    ).rejects.toThrow('utilizadores normais');
  });

  it('registra compras de anúncios e assinaturas no painel', async () => {
    const buyer = await backend.signUp('Comprador Painel', 'comprador@example.com', PASSWORD, 'Brasil');
    await backend.signOut();
    const admin = await backend.signUp('Admin Compras', 'admin.compras@example.com', PASSWORD, 'Angola');
    promoteToAdmin(admin.id);

    await backend.recordPurchase(buyer.id, 'ad', 30, 'BRL', 'COMPRA-1', 'Pacote de anúncio.');
    await backend.recordPurchase(buyer.id, 'subscription', 25, 'USD', 'COMPRA-2', 'Assinatura.');

    const overview = await backend.adminWalletOverview();
    expect(overview.purchases).toHaveLength(2);
    expect(overview.purchases[0]?.kind).toBe('subscription');
    expect(overview.totals.purchases_usd).toBeCloseTo(30.5, 2);
  });
});
