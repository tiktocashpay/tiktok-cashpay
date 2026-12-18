import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { canFinance, canViewModeration, isAdmin, isStaff } from '../lib/permissions';
import { MfaGate } from './MfaGate';
import { Spinner } from './ui';

function useGuard() {
  const { user, loading } = useAuth();
  const location = useLocation();
  return { user, loading, location };
}

export function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading, location } = useGuard();
  if (loading) return <Spinner label="A validar sessão…" />;
  if (!user) return <Navigate to={`/entrar?next=${encodeURIComponent(`${location.pathname}${location.search}${location.hash}`)}`} replace />;
  return <>{children}</>;
}

export function RequireStaff({ children }: { children: ReactNode }) {
  const { user, loading, location } = useGuard();
  if (loading) return <Spinner label="A validar sessão…" />;
  if (!user) return <Navigate to={`/entrar?next=${encodeURIComponent(`${location.pathname}${location.search}${location.hash}`)}`} replace />;
  if (!isStaff(user.roles)) return <Navigate to="/app" replace />;
  return <MfaGate>{children}</MfaGate>;
}

export function RequireFinance({ children }: { children: ReactNode }) {
  const { user, loading, location } = useGuard();
  if (loading) return <Spinner label="A validar sessão…" />;
  if (!user) return <Navigate to={`/entrar?next=${encodeURIComponent(`${location.pathname}${location.search}${location.hash}`)}`} replace />;
  if (!canFinance(user.roles)) return <Navigate to="/admin" replace />;
  return <MfaGate>{children}</MfaGate>;
}

export function RequireModeration({ children }: { children: ReactNode }) {
  const { user, loading, location } = useGuard();
  if (loading) return <Spinner label="A validar sessão…" />;
  if (!user) return <Navigate to={`/entrar?next=${encodeURIComponent(`${location.pathname}${location.search}${location.hash}`)}`} replace />;
  if (!canViewModeration(user.roles)) return <Navigate to="/admin" replace />;
  return <MfaGate>{children}</MfaGate>;
}

export function RequireAdminRole({ children }: { children: ReactNode }) {
  const { user, loading, location } = useGuard();
  if (loading) return <Spinner label="A validar sessão…" />;
  if (!user) return <Navigate to={`/entrar?next=${encodeURIComponent(`${location.pathname}${location.search}${location.hash}`)}`} replace />;
  if (!isAdmin(user.roles)) return <Navigate to="/admin" replace />;
  return <MfaGate>{children}</MfaGate>;
}
