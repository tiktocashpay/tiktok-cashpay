import { Download } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useI18n } from '../lib/i18n';
import { useOfficialApp } from '../lib/useOfficialApp';

export function OfficialAppButton({
  dark = false,
  className = '',
  showFallback = true,
}: {
  dark?: boolean;
  className?: string;
  showFallback?: boolean;
}) {
  const app = useOfficialApp();
  const { t } = useI18n();
  const base = dark
    ? 'border-white/20 text-slate-200 hover:border-white/30 hover:bg-white/10 hover:text-white'
    : 'border-slate-300 text-navy-900 hover:bg-slate-50';
  const classes = `inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full border px-3.5 py-2 text-sm font-semibold transition ${base} ${className}`;

  if (app?.enabled && app.url) {
    return (
      <a
        href={app.url}
        download
        target={app.url.startsWith('http') ? '_blank' : undefined}
        rel={app.url.startsWith('http') ? 'noreferrer noopener' : undefined}
        className={classes}
      >
        <Download className="h-4 w-4" />
        {t('app.official.download')}
      </a>
    );
  }

  if (!showFallback) return null;

  return (
    <Link to="/aplicativo" className={classes}>
      <Download className="h-4 w-4" />
      {t('app.download')}
    </Link>
  );
}
