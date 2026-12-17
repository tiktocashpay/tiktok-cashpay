import { Link, Navigate } from 'react-router-dom';
import { CheckCircle2, Download, Smartphone, ShieldCheck, QrCode, MonitorDown, LogIn } from 'lucide-react';
import { PublicLayout } from '../components/PublicLayout';
import { InstallButton } from '../components/InstallButton';
import { Button } from '../components/ui';
import { appDownloadUrl, isDemoMode } from '../lib/config';
import { isAppRuntime } from '../lib/runtime';
import { useI18n } from '../lib/i18n';

const STEPS_ANDROID = ['app.android.1', 'app.android.2', 'app.android.3'] as const;
const STEPS_IOS = ['app.ios.1', 'app.ios.2', 'app.ios.3'] as const;

export function AppPage() {
  const { t } = useI18n();
  if (isAppRuntime) return <Navigate to="/app" replace />;

  return (
    <PublicLayout>
      <div className="site-page-hero">
        <div className="container-page py-12">
          <p className="site-kicker site-kicker-light">{t('app.eyebrow')}</p>
          <h1 className="mt-3 font-display text-3xl font-normal text-white sm:text-4xl">{t('app.title')}</h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-white/60">
            {t('app.subtitle')}
          </p>
          <div className="mt-5 rounded-xl border border-[#25f4ee]/30 bg-[#25f4ee]/10 px-4 py-3 text-sm text-white/80">
            {t('app.banner')}
          </div>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <Link to="/entrar">
              <Button className="site-cta text-white">
                <LogIn className="h-4 w-4" /> {t('app.login')}
              </Button>
            </Link>
            <InstallButton dark />
            {appDownloadUrl ? (
              <a href={appDownloadUrl} download="tiktok-cashpay.apk">
                <Button variant="secondary" className="border-white/20 bg-white/10 text-white hover:bg-white/15">
                  <Download className="h-4 w-4" /> {t('app.downloadApk')}
                </Button>
              </a>
            ) : null}
            <Link to="/mercado">
              <Button variant="ghost" className="text-white hover:bg-white/10">{t('app.explore')}</Button>
            </Link>
          </div>
        </div>
      </div>

      <div className="container-page py-12">
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="card p-5">
            <Smartphone className="h-5 w-5 text-[#fe2c55]" />
            <h2 className="mt-3 font-semibold text-[#08080c]">{t('app.pwa.title')}</h2>
            <p className="mt-1 text-sm text-[#52525b]">
              {t('app.pwa.text')}
            </p>
            <ol className="mt-3 space-y-2 text-sm text-[#52525b]">
              {STEPS_ANDROID.map((step) => (
                <li key={t(step)} className="flex gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#fe2c55]" />
                  <span>{t(step)}</span>
                </li>
              ))}
            </ol>
          </div>

          <div className="card p-5">
            <QrCode className="h-5 w-5 text-[#fe2c55]" />
            <h2 className="mt-3 font-semibold text-[#08080c]">{t('app.ios.title')}</h2>
            <p className="mt-1 text-sm text-[#52525b]">{t('app.ios.text')}</p>
            <ol className="mt-3 space-y-2 text-sm text-[#52525b]">
              {STEPS_IOS.map((step) => (
                <li key={t(step)} className="flex gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#fe2c55]" />
                  <span>{t(step)}</span>
                </li>
              ))}
            </ol>
          </div>

          <div className="card p-5">
            <MonitorDown className="h-5 w-5 text-[#fe2c55]" />
            <h2 className="mt-3 font-semibold text-[#08080c]">{t('app.apk.title')}</h2>
            {appDownloadUrl ? (
              <>
                <p className="mt-1 text-sm text-[#52525b]">{t('app.apk.text')}</p>
                <a
                  className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-[#08080c] underline decoration-[#fe2c55] decoration-2 underline-offset-4"
                  href={appDownloadUrl}
                  download
                >
                  <Download className="h-4 w-4" /> {t('app.apk.link')}
                </a>
              </>
            ) : (
              <p className="mt-1 text-sm text-[#52525b]">
                {t('app.apk.pending')}
              </p>
            )}
            <p className="mt-3 flex items-start gap-2 text-xs text-[#71717a]">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
              {t('app.apk.safety')}
            </p>
          </div>
        </div>

        {isDemoMode && (
          <p className="mt-6 rounded-lg bg-amber-50 p-3 text-xs text-amber-900">
            {t('app.demo')}
          </p>
        )}
      </div>
    </PublicLayout>
  );
}
