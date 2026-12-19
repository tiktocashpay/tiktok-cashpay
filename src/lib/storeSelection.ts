import type { Store } from '../types';

const STORAGE_KEY = 'tiktokcashpay.activeStore';

function readStoredId(): string | null {
  try {
    return window.sessionStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

export function rememberStore(storeId: string | null): void {
  try {
    if (storeId) window.sessionStorage.setItem(STORAGE_KEY, storeId);
    else window.sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Session storage can be unavailable in private or embedded contexts.
  }
}

export function pickStore(rows: readonly Store[], requestedId?: string | null): Store | null {
  if (requestedId) {
    rememberStore(requestedId);
    if (rows.length === 0) return null;
    const selected = rows.find((row) => row.id === requestedId);
    if (selected) return selected;
    rememberStore(null);
    return rows[0] ?? null;
  }

  const id = readStoredId();
  if (!id) return rows[0] ?? null;
  const selected = rows.find((row) => row.id === id);
  if (selected) return selected;
  if (rows.length > 0) rememberStore(null);
  return rows[0] ?? null;
}
