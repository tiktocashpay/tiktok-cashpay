import { beforeEach, describe, expect, it } from 'vitest';
import type { Store } from '../../src/types';
import { pickStore, rememberStore } from '../../src/lib/storeSelection';

function makeStore(id: string): Store {
  return {
    id,
    owner_id: 'owner-1',
    owner_name: 'Owner',
    name: `Loja ${id}`,
    slug: `loja-${id}`,
    description: 'Loja de teste.',
    country: 'Angola',
    status: 'active',
    ad_limit: 5,
    active_ads: 0,
    created_at: '2026-12-16T10:00:00.000Z',
  };
}

describe('seleção da loja ativa', () => {
  beforeEach(() => {
    window.sessionStorage.clear();
  });

  it('prioriza a loja pedida no URL e guarda-a para as páginas seguintes', () => {
    const first = makeStore('first');
    const second = makeStore('second');

    expect(pickStore([first, second], second.id)).toBe(second);
    expect(window.sessionStorage.getItem('tiktokcashpay.activeStore')).toBe(second.id);
    expect(pickStore([first, second])).toBe(second);
  });

  it('descarta uma loja pedida que não pertence ao utilizador', () => {
    const first = makeStore('first');
    rememberStore('old-store');

    expect(pickStore([first], 'other-user-store')).toBe(first);
    expect(window.sessionStorage.getItem('tiktokcashpay.activeStore')).toBeNull();
  });

  it('remove uma seleção antiga quando a loja já não existe', () => {
    const first = makeStore('first');
    rememberStore('deleted-store');

    expect(pickStore([first])).toBe(first);
    expect(window.sessionStorage.getItem('tiktokcashpay.activeStore')).toBeNull();
  });
});
