import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { SessionUser } from '../types';
import { api } from './api';
import type { SignUpProfile } from './backend';

interface AuthContextValue {
  user: SessionUser | null;
  loading: boolean;
  signIn(email: string, password: string): Promise<SessionUser>;
  signUp(
    fullName: string,
    email: string,
    password: string,
    country: string,
    profile?: SignUpProfile,
  ): Promise<SessionUser>;
  signOut(): Promise<void>;
  refresh(): Promise<void>;
  updateProfile(patch: {
    full_name: string;
    country: string;
    phone: string | null;
    iban?: string;
    bank_name?: string;
    iban_holder?: string;
  }): Promise<SessionUser>;
  verifyNow(): Promise<SessionUser>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      setUser(await api.getSession());
    } catch {
      // Uma falha transitória de rede não deve encerrar a sessão local.
    }
  }, []);

  useEffect(() => {
    let active = true;
    const unsubscribe = api.onAuthStateChange((session) => {
      if (active) setUser(session);
    });
    api
      .getSession()
      .then((session) => {
        if (active) setUser(session);
      })
      .catch(() => {
        if (active) setUser(null);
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
        setUser(session);
        return session;
      },
      async signUp(fullName, email, password, country, profile) {
        const session = await api.signUp(fullName, email, password, country, profile);
        setUser(session);
        return session;
      },
      async signOut() {
        await api.signOut();
        setUser(null);
      },
      refresh,
      async updateProfile(patch) {
        const session = await api.updateProfile(patch);
        setUser(session);
        return session;
      },
      async verifyNow() {
        const session = await api.verifyNow();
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
