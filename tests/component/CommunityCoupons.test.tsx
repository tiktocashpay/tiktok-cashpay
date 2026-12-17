import { beforeEach, describe, expect, it } from 'vitest';
import { LocalBackend, resetDemoData } from '../../src/lib/localBackend';

const PASSWORD = 'palavra-passe-forte';
const STORAGE_KEY = 'tiktokcashpay.demo.v1';
const COMMUNITY_URL = 'https://chat.whatsapp.com/ABCDEFGHIJKLMNOP';

function promoteToAdmin(userId: string) {
  const db = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '{}');
  db.roles[userId] = ['admin'];
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
}

function requireCommunity(minMembers = 100) {
  const db = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '{}');
  db.communityRequired = true;
  db.communityMinMembers = minMembers;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
}

const COUPON = {
  code: 'ISENCAO2026',
  description: 'Isenção de lançamento.',
  max_uses: 1,
  starts_at: null,
  ends_at: null,
  is_active: true,
};

describe('Comunidade e cupões de assinatura', () => {
  const backend = new LocalBackend();

  beforeEach(() => {
    resetDemoData();
  });

  it('aplica um cupão de uso único e ativa a loja sem pagamento', async () => {
    const admin = await backend.signUp('Admin Cupões', 'admin.cupoes@example.com', PASSWORD, 'Reino Unido');
    promoteToAdmin(admin.id);
    const coupon = await backend.saveStoreCoupon(COUPON);
    expect(coupon.used_count).toBe(0);

    await backend.signOut();
    await backend.signUp('Lojista Cupão', 'loja.cupao@example.com', PASSWORD, 'Reino Unido');
    const validation = await backend.validateStoreCoupon(' isencao2026 ');
    expect(validation.valid).toBe(true);
    expect(validation.remaining).toBe(1);

    const store = await backend.requestStore({
      name: 'Loja com cupão',
      description: 'Loja criada para validar a isenção da assinatura por cupão.',
      country: 'Reino Unido',
      coupon_code: 'ISENCAO2026',
    });
    expect(store.status).toBe('active');

    const payment = (await backend.myJoinPayments())[0];
    expect(payment.status).toBe('confirmed');
    expect(payment.payment_method).toBe('coupon');
    expect(payment.waived_amount_usd).toBe(25);
    expect(payment.amount_usd).toBe(0);

    await backend.signOut();
    await backend.signIn('admin.cupoes@example.com', PASSWORD);
    const rows = await backend.adminStoreCoupons();
    expect(rows[0]?.used_count).toBe(1);
    expect(rows[0]?.remaining).toBe(0);
    const redemptions = await backend.adminStoreCouponRedemptions(coupon.id);
    expect(redemptions).toHaveLength(1);
    expect(redemptions[0]?.store_name).toBe('Loja com cupão');
  });

  it('exige comunidade e só ativa a loja depois da aprovação', async () => {
    const admin = await backend.signUp('Admin Comunidade', 'admin.comunidade@example.com', PASSWORD, 'Reino Unido');
    promoteToAdmin(admin.id);
    await backend.saveStoreCoupon({ ...COUPON, code: 'COMUNIDADE2026' });
    await backend.signOut();

    await backend.signUp('Lojista Comunidade', 'loja.comunidade@example.com', PASSWORD, 'Reino Unido');
    requireCommunity();

    await expect(
      backend.requestStore({
        name: 'Loja sem comunidade',
        description: 'Loja que deve ser recusada por falta de comunidade obrigatória.',
        country: 'Reino Unido',
        coupon_code: 'COMUNIDADE2026',
      }),
    ).rejects.toThrow(/comunidade/i);

    const store = await backend.requestStore({
      name: 'Loja com comunidade',
      description: 'Loja que declara uma comunidade para validar a ativação condicionada.',
      country: 'Reino Unido',
      coupon_code: 'COMUNIDADE2026',
      community_type: 'whatsapp',
      community_url: COMMUNITY_URL,
      community_name: 'Compradores QA',
      community_members: 150,
      community_authorized: true,
    });
    expect(store.status).toBe('under_review');

    await backend.signOut();
    await backend.signIn('admin.comunidade@example.com', PASSWORD);
    const pending = await backend.adminStoreCommunities();
    expect(pending[0]?.status).toBe('pending');
    expect(pending[0]?.members_declared).toBe(150);

    await backend.reviewStoreCommunity(store.id, 'approved', 140, 'Link e membros verificados.');
    await backend.signOut();
    await backend.signIn('loja.comunidade@example.com', PASSWORD);
    const active = (await backend.myStores())[0];
    expect(active?.status).toBe('active');
    expect(active?.community_status).toBe('approved');
    expect(active?.members_confirmed).toBe(140);
  });

  it('verifica a comunidade mesmo quando é opcional', async () => {
    const admin = await backend.signUp('Admin Opcional', 'admin.opcional@example.com', PASSWORD, 'Reino Unido');
    promoteToAdmin(admin.id);
    await backend.saveStoreCoupon({ ...COUPON, code: 'OPCIONAL2026', max_uses: 2 });
    await backend.signOut();

    await backend.signUp('Lojista Opcional', 'loja.opcional@example.com', PASSWORD, 'Reino Unido');
    const base = {
      name: 'Loja opcional',
      description: 'Loja que indica uma comunidade embora a verificação não seja obrigatória.',
      country: 'Reino Unido',
      coupon_code: 'OPCIONAL2026',
      community_type: 'telegram' as const,
      community_url: 'https://t.me/comunidade_opcional',
      community_name: 'Comunidade Opcional',
      community_authorized: true,
    };
    await expect(backend.requestStore({ ...base, community_members: 40 })).rejects.toThrow(/pelo menos/i);

    const store = await backend.requestStore({ ...base, community_members: 120 });
    expect(store.status).toBe('under_review');

    await backend.signOut();
    await backend.signIn('admin.opcional@example.com', PASSWORD);
    await backend.reviewStoreCommunity(store.id, 'approved', 120, 'Comunidade confirmada.');
    await backend.signOut();
    await backend.signIn('loja.opcional@example.com', PASSWORD);
    expect((await backend.myStores())[0]?.status).toBe('active');
  });

  it('impede códigos duplicados e alterações depois de utilizado', async () => {
    const admin = await backend.signUp('Admin Regras', 'admin.regras@example.com', PASSWORD, 'Reino Unido');
    promoteToAdmin(admin.id);
    const coupon = await backend.saveStoreCoupon({ ...COUPON, code: 'REGRA2026', max_uses: 2 });

    await expect(backend.saveStoreCoupon({ ...COUPON, code: 'REGRA2026' })).rejects.toThrow(/já existe/i);

    await backend.signOut();
    await backend.signUp('Lojista Regras', 'loja.regras@example.com', PASSWORD, 'Reino Unido');
    await backend.requestStore({
      name: 'Loja regras',
      description: 'Loja usada para confirmar que cupões usados não podem ser alterados.',
      country: 'Reino Unido',
      coupon_code: 'REGRA2026',
    });

    await backend.signOut();
    await backend.signIn('admin.regras@example.com', PASSWORD);
    await expect(
      backend.saveStoreCoupon({
        ...COUPON,
        id: coupon.id,
        code: 'REGRA2027',
        max_uses: 5,
      }),
    ).rejects.toThrow(/já foi utilizado/i);
  });
});
