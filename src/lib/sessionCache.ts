import type { SessionUser } from '../types';

const STORAGE_KEY = 'tiktokcashpay.session.v1';
const TTL_MS = 15 * 60_000;

interface CachedSession {
  user: SessionUser;
  at: number;
}

export function cachedSession(): SessionUser | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedSession;
    if (!parsed?.user?.id || Date.now() - parsed.at > TTL_MS) {
      sessionStorage.removeItem(STORAGE_KEY);
      return null;
    }
    return parsed.user;
  } catch {
    return null;
  }
}

export function rememberSession(user: SessionUser | null) {
  try {
    if (!user) {
      sessionStorage.removeItem(STORAGE_KEY);
      return;
    }
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ user, at: Date.now() } satisfies CachedSession));
  } catch {
    // A sessão continua válida em memória mesmo sem sessionStorage.
  }
}

export function clearSessionCache() {
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignorar ambientes onde o storage está bloqueado.
  }
}
