import { Download } from 'lucide-react';
import { useInstallPrompt } from '../lib/pwa';

export function InstallButton({ className = '' }: { className?: string }) {
  const { available, install } = useInstallPrompt();
  if (!available) return null;

  return (
    <button
      type="button"
      onClick={() => void install()}
      className={`inline-flex items-center gap-1.5 rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-navy-900 transition hover:bg-slate-50 ${className}`}
    >
      <Download className="h-4 w-4" />
      Instalar app
    </button>
  );
}
