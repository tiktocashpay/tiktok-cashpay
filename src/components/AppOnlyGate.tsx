import { ShieldCheck } from 'lucide-react';
import { useI18n } from '../lib/i18n';
import { Card } from './ui';
import { OfficialAppButton } from './OfficialAppButton';

export function AppOnlyGate({ title, text }: { title?: string; text?: string }) {
  const { t } = useI18n();
  return (
    <Card className="p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-50 text-amber-700">
          <ShieldCheck className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <h2 className="font-semibold text-navy-900">{title ?? t('app.official.onlyTitle')}</h2>
          <p className="mt-1 text-sm leading-6 text-slate-600">{text ?? t('app.official.onlyText')}</p>
          <div className="mt-4">
            <OfficialAppButton />
          </div>
          <p className="mt-3 text-xs leading-5 text-slate-500">{t('app.official.security')}</p>
        </div>
      </div>
    </Card>
  );
}
