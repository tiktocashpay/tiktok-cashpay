import { Link } from 'react-router-dom';
import { CheckCircle2, CircleDollarSign, Eye, ShieldCheck } from 'lucide-react';
import { PublicLayout } from '../components/PublicLayout';
import { useI18n } from '../lib/i18n';
import { isAppRuntime } from '../lib/runtime';
import { Button } from '../components/ui';

const STEPS = ['1', '2', '3', '4'] as const;
const RULES = ['1', '2', '3', '4', '5', '6'] as const;

export function HowItWorks() {
  const { t } = useI18n();

  return (
    <PublicLayout>
      <section className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-[1440px] px-5 py-14 sm:px-8 sm:py-20">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-500">{t('how.eyebrow')}</p>
          <h1 className="mt-4 max-w-4xl text-3xl font-semibold tracking-[-0.03em] text-navy-900 sm:text-5xl">
            {t('how.title')}
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-slate-600">{t('how.subtitle')}</p>
        </div>
      </section>

      <section className="bg-[#f5f3ee] py-14 sm:py-20">
        <div className="mx-auto grid max-w-[1440px] gap-10 px-5 sm:px-8 lg:grid-cols-[0.32fr_0.68fr]">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-500">PUBLYX / 01–04</p>
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-slate-600">
              {t('how.intro')}
            </p>
          </div>
          <ol className="border-t border-slate-300">
            {STEPS.map((step) => (
              <li key={step} className="grid gap-4 border-b border-slate-300 py-6 sm:grid-cols-[64px_1fr]">
                <span className="font-mono text-sm text-slate-400">0{step}</span>
                <div>
                  <h2 className="text-lg font-semibold text-navy-900">{t(`how.step.${step}.title`)}</h2>
                  <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600">{t(`how.step.${step}.text`)}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="bg-white py-14 sm:py-16">
        <div className="mx-auto grid max-w-[1440px] gap-8 px-5 sm:grid-cols-3 sm:px-8">
          {[
            { icon: <CircleDollarSign className="h-5 w-5" />, title: t('how.fee.title'), text: t('how.fee.text') },
            { icon: <Eye className="h-5 w-5" />, title: t('how.metrics.title'), text: t('how.metrics.text') },
            { icon: <ShieldCheck className="h-5 w-5" />, title: t('how.rules.title'), text: t('how.rules.text') },
          ].map((item) => (
            <div key={item.title} className="border-t border-navy-900/20 pt-5">
              <span className="text-navy-800">{item.icon}</span>
              <h2 className="mt-4 font-semibold text-navy-900">{item.title}</h2>
              <p className="mt-1 text-sm leading-relaxed text-slate-600">{item.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="bg-[#08111f] py-14 text-white sm:py-16">
        <div className="mx-auto grid max-w-[1440px] gap-8 px-5 sm:px-8 lg:grid-cols-[0.3fr_0.7fr]">
          <h2 className="text-2xl font-semibold tracking-[-0.02em] sm:text-3xl">{t('how.principles.title')}</h2>
          <ul className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
            {RULES.map((rule) => (
              <li key={rule} className="flex items-start gap-2 border-t border-white/15 pt-4 text-sm leading-relaxed text-slate-300">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-lime-300" />
                {t(`how.rule.${rule}`)}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="bg-white py-14 sm:py-16">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-6 px-5 sm:px-8">
          <div>
            <h2 className="text-2xl font-semibold text-navy-900">{t('how.cta.title')}</h2>
            <p className="mt-1 text-sm text-slate-600">{t('how.intro')}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link to="/registar">
              <Button>{t('how.cta.create')}</Button>
            </Link>
            {!isAppRuntime && (
              <Link to="/aplicativo">
                <Button variant="secondary">{t('how.cta.install')}</Button>
              </Link>
            )}
            <Link to="/mercado">
              <Button variant="secondary">{t('how.cta.market')}</Button>
            </Link>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
