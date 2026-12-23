import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { SessionUser } from '../types';
import { api } from './api';
import type { SignUpProfile } from './backend';
import { clearMfaStatus } from './mfaStatus';
import { cachedSession, clearSessionCache, rememberSession } from './sessionCache';

interface AuthContextValue {
  user: SessionUser | null;
  loading: boolean;
  signIn(email: string, password: string): Promise<SessionUser>;
  signInWithFacebook(): Promise<void>;
  signUp(
    fullName: string,
    email: string,
    password: string,
    country: string,
    profile?: SignUpProfile,
  ): Promise<SessionUser>;
  signOut(): Promise<void>;
  deleteAccount(password: string): Promise<void>;
  refresh(): Promise<void>;
  updateProfile(patch: {
    full_name: string;
    country: string;
    phone: string | null;
    iban?: string | null;
    bank_name?: string | null;
    iban_holder?: string | null;
  }): Promise<SessionUser>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(() => cachedSession());
  const [loading, setLoading] = useState(() => cachedSession() === null);

  const refresh = useCallback(async () => {
    try {
      const session = await api.getSession();
      rememberSession(session);
      setUser(session);
    } catch {
      // Uma falha transitória de rede não deve encerrar a sessão local.
    }
  }, []);

  useEffect(() => {
    let active = true;
    const unsubscribe = api.onAuthStateChange((session) => {
      if (!active) return;
      if (!session) {
        clearMfaStatus();
        clearSessionCache();
      } else {
        rememberSession(session);
      }
      setUser(session);
    });
    api
      .getSession()
      .then((session) => {
        if (!active) return;
        rememberSession(session);
        setUser(session);
      })
      .catch(() => {
        if (active && !cachedSession()) setUser(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [refresh]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      async signIn(email, password) {
        const session = await api.signIn(email, password);
        rememberSession(session);
        setUser(session);
        return session;
      },
      async signInWithFacebook() {
        await api.signInWithFacebook();
      },
      async signUp(fullName, email, password, country, profile) {
        const session = await api.signUp(fullName, email, password, country, profile);
        rememberSession(session);
        setUser(session);
        return session;
      },
      async signOut() {
        await api.signOut();
        clearMfaStatus();
        clearSessionCache();
        setUser(null);
      },
      async deleteAccount(password) {
        if (!user) throw new Error('Sessão necessária.');
        await api.signIn(user.email, password);
        await api.deleteAccount();
        clearMfaStatus();
        clearSessionCache();
        setUser(null);
      },
      refresh,
      async updateProfile(patch) {
        const session = await api.updateProfile(patch);
        rememberSession(session);
        setUser(session);
        return session;
      },
    }),
    [user, loading, refresh],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth deve ser usado dentro de AuthProvider');
  return ctx;
}
