import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useI18n } from '../lib/i18n';
import { isAppRuntime } from '../lib/runtime';
import { useSafeBack } from '../lib/useSafeBack';
import { Brand } from './Brand';
import { LanguageSwitcher } from './LanguageSwitcher';

export function AuthLayout({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const goBack = useSafeBack(isAppRuntime ? '/app' : '/');

  return (
    <div className="relative flex min-h-[100dvh] flex-col overflow-hidden bg-[#050507] text-white">
      <div className="pointer-events-none absolute -left-32 -top-40 h-96 w-96 rounded-full bg-[#25f4ee]/15 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-40 -right-24 h-[28rem] w-[28rem] rounded-full bg-[#fe2c55]/20 blur-3xl" />
      <header
        className="relative z-10 border-b border-white/10 bg-black/20 backdrop-blur-xl"
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
      >
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-3 px-4 sm:h-20 sm:px-6">
          <Brand light accent="tiktok" />
          <div className="flex items-center gap-2">
            <LanguageSwitcher dark />
            <button
              type="button"
              onClick={goBack}
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-xs font-medium text-white/60 transition hover:bg-white/10 hover:text-white"
            >
              <ArrowLeft className="h-4 w-4" /> {t('nav.back')}
            </button>
          </div>
        </div>
      </header>
      <main
        className="relative z-10 flex flex-1 items-center justify-center px-4 py-8 sm:py-12"
        style={{ paddingBottom: 'max(2rem, env(safe-area-inset-bottom))' }}
      >
        {children}
      </main>
      <footer className="relative z-10 border-t border-white/10 px-4 py-4 text-center text-[11px] text-white/40">
        <span>© {new Date().getFullYear()} TikTok CashPay · {t('auth.footer.session')}</span>
        <span className="mx-2 text-white/20">·</span>
        <Link to="/termos" className="transition hover:text-white">{t('footer.terms')}</Link>
        <span className="mx-2 text-white/20">·</span>
        <Link to="/privacidade" className="transition hover:text-white">{t('footer.privacy')}</Link>
      </footer>
    </div>
  );
}
