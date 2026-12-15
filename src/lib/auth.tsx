import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { SessionUser } from '../types';
import { api } from './api';

interface AuthContextValue {
  user: SessionUser | null;
  loading: boolean;
  signIn(email: string, password: string): Promise<SessionUser>;
  signUp(fullName: string, email: string, password: string, country: string): Promise<SessionUser>;
  signOut(): Promise<void>;
  refresh(): Promise<void>;
  updateProfile(patch: { full_name: string; country: string; phone: string | null }): Promise<SessionUser>;
  verifyNow(): Promise<SessionUser>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    const session = await api.getSession();
    setUser(session);
  }, []);

  useEffect(() => {
    let active = true;
    api
      .getSession()
      .then((session) => {
        if (active) setUser(session);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      async signIn(email, password) {
        const session = await api.signIn(email, password);
        setUser(session);
        return session;
      },
      async signUp(fullName, email, password, country) {
        const session = await api.signUp(fullName, email, password, country);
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
