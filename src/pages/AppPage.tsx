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
      <div className="border-b border-slate-200 bg-white">
        <div className="container-page py-10">
          <p className="text-xs font-semibold uppercase tracking-widest text-slate-500">{t('app.eyebrow')}</p>
          <h1 className="mt-2 text-2xl font-bold text-navy-900 sm:text-3xl">{t('app.title')}</h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600">
            {t('app.subtitle')}
          </p>
          <div className="mt-4 rounded-lg border border-lime-300 bg-lime-50 px-4 py-3 text-sm text-navy-900">
            {t('app.banner')}
          </div>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <Link to="/entrar">
              <Button>
                <LogIn className="h-4 w-4" /> {t('app.login')}
              </Button>
            </Link>
            <InstallButton />
            {appDownloadUrl ? (
              <a href={appDownloadUrl} download="tiktok-cashpay.apk">
                <Button variant="secondary">
                  <Download className="h-4 w-4" /> {t('app.downloadApk')}
                </Button>
              </a>
            ) : null}
            <Link to="/mercado">
              <Button variant="ghost">{t('app.explore')}</Button>
            </Link>
          </div>
        </div>
      </div>

      <div className="container-page py-10">
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="card p-5">
            <Smartphone className="h-5 w-5 text-navy-800" />
            <h2 className="mt-3 font-semibold text-navy-900">{t('app.pwa.title')}</h2>
            <p className="mt-1 text-sm text-slate-600">
              {t('app.pwa.text')}
            </p>
            <ol className="mt-3 space-y-2 text-sm text-slate-600">
              {STEPS_ANDROID.map((step) => (
                <li key={t(step)} className="flex gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-lime-600" />
                  <span>{t(step)}</span>
                </li>
              ))}
            </ol>
          </div>

          <div className="card p-5">
            <QrCode className="h-5 w-5 text-navy-800" />
            <h2 className="mt-3 font-semibold text-navy-900">{t('app.ios.title')}</h2>
            <p className="mt-1 text-sm text-slate-600">{t('app.ios.text')}</p>
            <ol className="mt-3 space-y-2 text-sm text-slate-600">
              {STEPS_IOS.map((step) => (
                <li key={t(step)} className="flex gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-lime-600" />
                  <span>{t(step)}</span>
                </li>
              ))}
            </ol>
          </div>

          <div className="card p-5">
            <MonitorDown className="h-5 w-5 text-navy-800" />
            <h2 className="mt-3 font-semibold text-navy-900">{t('app.apk.title')}</h2>
            {appDownloadUrl ? (
              <>
                <p className="mt-1 text-sm text-slate-600">{t('app.apk.text')}</p>
                <a
                  className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-navy-900 underline decoration-lime-500 decoration-2 underline-offset-4"
                  href={appDownloadUrl}
                  download
                >
                  <Download className="h-4 w-4" /> {t('app.apk.link')}
                </a>
              </>
            ) : (
              <p className="mt-1 text-sm text-slate-600">
                {t('app.apk.pending')}
              </p>
            )}
            <p className="mt-3 flex items-start gap-2 text-xs text-slate-500">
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
