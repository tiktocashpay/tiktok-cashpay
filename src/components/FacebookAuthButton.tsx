import { useState } from 'react';
import { Facebook } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { facebookAuthEnabled } from '../lib/config';
import { useI18n } from '../lib/i18n';
import { Button } from './ui';

export function FacebookAuthButton({ onError, disabled = false }: { onError: (message: string) => void; disabled?: boolean }) {
  const { signInWithFacebook } = useAuth();
  const { t } = useI18n();
  const [loading, setLoading] = useState(false);

  if (!facebookAuthEnabled) return null;

  async function onClick() {
    setLoading(true);
    try {
      await signInWithFacebook();
    } catch (error) {
      onError(error instanceof Error ? error.message : t('auth.facebookError'));
      setLoading(false);
    }
  }

  return (
    <div className="space-y-3">
      <Button type="button" variant="secondary" className="w-full" loading={loading} disabled={disabled} onClick={() => void onClick()}>
        <Facebook className="h-4 w-4 text-[#1877f2]" /> {t('auth.facebook')}
      </Button>
      <div className="flex items-center gap-3 text-[11px] uppercase tracking-[0.18em] text-slate-400">
        <span className="h-px flex-1 bg-slate-200" />
        {t('auth.or')}
        <span className="h-px flex-1 bg-slate-200" />
      </div>
    </div>
  );
}
