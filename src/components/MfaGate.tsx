import { useEffect, useState, type ReactNode } from 'react';
import { ShieldAlert } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { cachedMfaStatus, loadMfaStatus } from '../lib/mfaStatus';
import { MfaSettings } from './MfaSettings';
import { Alert, Spinner } from './ui';

export function MfaGate({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [level, setLevel] = useState<string | null>(() => cachedMfaStatus(user?.id)?.currentLevel ?? null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(() => !cachedMfaStatus(user?.id));

  useEffect(() => {
    if (!user?.isStaff) {
      setLoading(false);
      return;
    }
    const cached = cachedMfaStatus(user.id);
    if (cached) {
      setLevel(cached.currentLevel);
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    loadMfaStatus(user.id)
      .then((status) => {
        if (active) setLevel(status.currentLevel);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Não foi possível validar o MFA.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user?.id, user?.isStaff]);

  if (!user?.isStaff) return <>{children}</>;
  if (loading) return <Spinner label="A validar autenticação administrativa…" />;

  if (level === 'aal2') return <>{children}</>;

  return (
    <div className="mx-auto flex min-h-[70vh] max-w-lg items-center px-4 py-10">
      <div className="card w-full p-6">
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
            <ShieldAlert className="h-5 w-5" />
          </span>
          <div>
            <h1 className="font-display text-xl font-normal text-[#08080c]">Acesso administrativo protegido</h1>
            <p className="mt-1 text-sm text-[#52525b]">
              Confirme a sessão com um código TOTP. Sem MFA, as áreas de administração, finanças e moderação não abrem.
            </p>
          </div>
        </div>
        {error && <div className="mt-4"><Alert tone="danger">{error}</Alert></div>}
        <div className="mt-5">
          <MfaSettings compact onStatusChange={(status) => setLevel(status.currentLevel)} />
        </div>
      </div>
    </div>
  );
}
