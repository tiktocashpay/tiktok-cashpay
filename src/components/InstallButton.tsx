import { Download } from 'lucide-react';
import { useInstallPrompt } from '../lib/pwa';
import { useI18n } from '../lib/i18n';

export function InstallButton({ className = '', dark = false }: { className?: string; dark?: boolean }) {
  const { available, install } = useInstallPrompt();
  const { t } = useI18n();
  if (!available) return null;

  return (
    <button
      type="button"
      onClick={() => void install()}
      className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-sm font-medium transition ${
        dark
          ? 'border-white/20 text-slate-200 hover:border-white/30 hover:bg-white/10 hover:text-white'
          : 'border-slate-300 text-navy-900 hover:bg-slate-50'
      } ${className}`}
    >
      <Download className="h-4 w-4" />
      {t('nav.installApp')}
    </button>
  );
}
