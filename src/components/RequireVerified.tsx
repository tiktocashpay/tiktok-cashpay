import { useEffect, useState, type ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { verificationState } from '../lib/verification';
import { Spinner } from './ui';

export function RequireVerified({ children, advertiser = false }: { children: ReactNode; advertiser?: boolean }) {
  const { user, loading } = useAuth();
  const [now, setNow] = useState(Date.now());
  const state = verificationState(user, now);
  const pending = state.accountSeconds > 0 || state.advertiserSeconds > 0;

  useEffect(() => {
    if (!pending || !user || user.isStaff) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [pending, user]);

  if (loading) return <Spinner label="A validar verificação…" />;
  if (!user) return <Navigate to="/entrar" replace />;
  if (user.isStaff) return <>{children}</>;
  if (state.accountSeconds > 0) return <Navigate to="/app?verification=account" replace />;
  if (advertiser && state.advertiserSeconds > 0) return <Navigate to="/app?verification=advertiser" replace />;
  return <>{children}</>;
}
