import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Clock3, ShieldCheck } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { isDemoMode } from '../lib/config';
import { useI18n } from '../lib/i18n';
import { formatRemaining, verificationState } from '../lib/verification';
import { Button } from './ui';

export function VerificationBanner() {
  const { user, refresh, verifyNow } = useAuth();
  const { t } = useI18n();
  const [now, setNow] = useState(Date.now());
  const [finishing, setFinishing] = useState(false);

  const state = verificationState(user, now);
  const pending = state.accountSeconds > 0 || state.advertiserSeconds > 0;

  useEffect(() => {
    if (!pending) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [pending]);

  useEffect(() => {
    if (!pending || state.accountSeconds > 0 || state.advertiserSeconds > 0) return;
    void refresh();
  }, [pending, refresh, state.accountSeconds, state.advertiserSeconds]);

  if (!user || user.isAdmin || !pending) return null;

  const account = state.accountSeconds > 0;
  const seconds = account ? state.accountSeconds : state.advertiserSeconds;
  const total = account ? 10 * 60 : 5 * 60;
  const progress = Math.max(0, Math.min(100, ((total - seconds) / total) * 100));

  async function finishDemo() {
    setFinishing(true);
    try {
      await verifyNow();
      setNow(Date.now());
    } finally {
      setFinishing(false);
    }
  }

  return (
    <div className="mb-5 overflow-hidden rounded-xl border border-amber-200 bg-amber-50">
      <div className="flex flex-wrap items-start gap-3 p-4 sm:flex-nowrap">
        <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-800">
          {account ? <Clock3 className="h-4 w-4" /> : <ShieldCheck className="h-4 w-4" />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-amber-950">
            {account ? t('verification.account') : t('verification.advertiser')}
          </p>
          <p className="mt-1 text-xs leading-relaxed text-amber-900">
            {account ? t('verification.accountText') : t('verification.advertiserText')}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <span className="font-mono text-sm font-semibold text-amber-950">{formatRemaining(seconds)}</span>
            <span className="text-[11px] uppercase tracking-wide text-amber-800">{t('verification.remaining')}</span>
            <div className="h-1.5 min-w-[120px] flex-1 overflow-hidden rounded-full bg-amber-200">
              <div className="h-full rounded-full bg-amber-600 transition-all" style={{ width: `${progress}%` }} />
            </div>
          </div>
        </div>
        <div className="flex shrink-0 flex-col gap-2 sm:items-end">
          <Link to="/app/perfil" className="inline-flex items-center gap-1 text-xs font-semibold text-amber-950 underline">
            {t('verification.profileTitle')} <ArrowRight className="h-3 w-3" />
          </Link>
          {isDemoMode && (
            <Button size="sm" variant="secondary" loading={finishing} onClick={finishDemo}>
              {t('verification.skipDemo')}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
