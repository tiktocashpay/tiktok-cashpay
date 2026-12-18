import type { MfaStatus } from '../types';
import { api } from './api';

const CACHE_TTL_MS = 5 * 60_000;
const STORAGE_PREFIX = 'tiktokcashpay.mfa.';
const cache = new Map<string, { status: MfaStatus; at: number }>();

function keyFor(userId?: string) {
  return userId ?? 'anonymous';
}

function readStored(userId: string) {
  try {
    const raw = sessionStorage.getItem(`${STORAGE_PREFIX}${userId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { status: MfaStatus; at: number };
    if (!parsed?.status || Date.now() - parsed.at > CACHE_TTL_MS) {
      sessionStorage.removeItem(`${STORAGE_PREFIX}${userId}`);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function cachedMfaStatus(userId?: string): MfaStatus | null {
  const key = keyFor(userId);
  const entry = cache.get(key);
  if (entry && Date.now() - entry.at <= CACHE_TTL_MS) return entry.status;
  const stored = readStored(key);
  if (!stored) return null;
  cache.set(key, stored);
  return stored.status;
}

export function rememberMfaStatus(userId: string | undefined, status: MfaStatus) {
  const key = keyFor(userId);
  const entry = { status, at: Date.now() };
  cache.set(key, entry);
  try {
    sessionStorage.setItem(`${STORAGE_PREFIX}${key}`, JSON.stringify(entry));
  } catch {
    // A cache em memória continua a evitar pedidos repetidos.
  }
}

export async function loadMfaStatus(userId?: string, force = false): Promise<MfaStatus> {
  const cached = force ? null : cachedMfaStatus(userId);
  if (cached) return cached;
  const status = await api.mfaStatus();
  rememberMfaStatus(userId, status);
  return status;
}

export function clearMfaStatus() {
  cache.clear();
  try {
    for (let index = sessionStorage.length - 1; index >= 0; index -= 1) {
      const key = sessionStorage.key(index);
      if (key?.startsWith(STORAGE_PREFIX)) sessionStorage.removeItem(key);
    }
  } catch {
    // Sem storage, a cache em memória já foi limpa.
  }
}
