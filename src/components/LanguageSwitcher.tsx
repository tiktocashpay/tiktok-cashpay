import { Globe2 } from 'lucide-react';
import { LANGUAGES, useI18n } from '../lib/i18n';

export function LanguageSwitcher({ dark = false }: { dark?: boolean }) {
  const { lang, setLang, t } = useI18n();
  return (
    <label
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs font-semibold ${
        dark ? 'border-white/20 text-white' : 'border-slate-200 text-slate-600'
      }`}
    >
      <Globe2 className="h-3.5 w-3.5" />
      <span className="sr-only">{t('nav.language')}</span>
      <select
        value={lang}
        onChange={(event) => setLang(event.target.value as typeof lang)}
        className={`cursor-pointer bg-transparent pr-1 text-xs font-semibold outline-none ${
          dark ? 'text-white [&>option]:text-slate-900' : 'text-slate-700'
        }`}
        aria-label={t('nav.language')}
      >
        {LANGUAGES.map((item) => (
          <option key={item.code} value={item.code}>
            {item.short}
          </option>
        ))}
      </select>
    </label>
  );
}
