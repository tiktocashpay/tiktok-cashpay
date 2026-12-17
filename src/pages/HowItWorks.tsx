import { Link } from 'react-router-dom';
import { CheckCircle2, CircleDollarSign, Eye, Landmark, ShieldCheck, Wallet } from 'lucide-react';
import { PublicLayout } from '../components/PublicLayout';
import { useI18n } from '../lib/i18n';
import { isAppRuntime } from '../lib/runtime';
import { Button } from '../components/ui';

const STEPS = ['1', '2', '3', '4'] as const;
const RULES = ['1', '2', '3', '4', '5', '6'] as const;

export function HowItWorks() {
  const { t } = useI18n();

  return (
    <PublicLayout wide>
      <section className="site-page-hero">
        <div className="container-wide py-14 sm:py-20">
          <p className="site-kicker site-kicker-light">{t('how.eyebrow')}</p>
          <h1 className="mt-4 max-w-4xl font-display text-3xl font-normal tracking-[-0.03em] text-white sm:text-5xl">
            {t('how.title')}
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-white/60">{t('how.subtitle')}</p>
        </div>
      </section>

      <section className="bg-[#f3eee5] py-14 sm:py-20">
        <div className="container-wide grid gap-10 lg:grid-cols-[0.32fr_0.68fr]">
          <div>
            <p className="site-kicker">TikTok CashPay / 01–04</p>
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-[#52525b]">
              {t('how.intro')}
            </p>
          </div>
          <ol className="border-t border-black/15">
            {STEPS.map((step) => (
              <li key={step} className="grid gap-4 border-b border-black/10 py-6 sm:grid-cols-[64px_1fr]">
                <span className="font-mono text-sm text-[#71717a]">0{step}</span>
                <div>
                  <h2 className="text-lg font-semibold text-[#08080c]">{t(`how.step.${step}.title`)}</h2>
                  <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#52525b]">{t(`how.step.${step}.text`)}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="bg-[#fffcf7] py-14 sm:py-16">
        <div className="container-wide">
          <div className="max-w-3xl">
            <p className="site-kicker">{t('how.user.kicker')}</p>
            <h2 className="mt-3 font-display text-[2rem] font-normal leading-tight tracking-[-0.02em] text-[#08080c] sm:text-[2.5rem]">
              {t('how.user.title')}
            </h2>
            <p className="mt-3 text-[13px] leading-6 text-[#52525b]">{t('how.user.lead')}</p>
          </div>
          <div className="mt-7 grid gap-3 md:grid-cols-3">
            {[
              { icon: <Eye className="h-5 w-5" />, title: t('how.user.card1.title'), text: t('how.user.card1.text') },
              { icon: <Wallet className="h-5 w-5" />, title: t('how.user.card2.title'), text: t('how.user.card2.text') },
              { icon: <Landmark className="h-5 w-5" />, title: t('how.user.card3.title'), text: t('how.user.card3.text') },
            ].map((item) => (
              <div key={item.title} className="rounded-2xl border border-black/10 bg-[#f3eee5] p-5">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#08080c] text-[#25f4ee]">{item.icon}</span>
                <h3 className="mt-4 text-[14px] font-semibold text-[#08080c]">{item.title}</h3>
                <p className="mt-2 text-[12px] leading-6 text-[#52525b]">{item.text}</p>
              </div>
            ))}
          </div>
          <Link to="/transparencia" className="mt-5 inline-flex items-center gap-2 border-b border-black/15 pb-1 text-[12px] font-semibold uppercase tracking-[0.12em] text-[#08080c] transition hover:border-[#fe2c55]">
            {t('how.user.cta')}
          </Link>
        </div>
      </section>

      <section className="bg-[#fffcf7] py-14 sm:py-16">
        <div className="container-wide grid gap-8 sm:grid-cols-3">
          {[
            { icon: <CircleDollarSign className="h-5 w-5" />, title: t('how.fee.title'), text: t('how.fee.text') },
            { icon: <Eye className="h-5 w-5" />, title: t('how.metrics.title'), text: t('how.metrics.text') },
            { icon: <ShieldCheck className="h-5 w-5" />, title: t('how.rules.title'), text: t('how.rules.text') },
          ].map((item) => (
            <div key={item.title} className="border-t border-black/10 pt-5">
              <span className="text-[#fe2c55]">{item.icon}</span>
              <h2 className="mt-4 font-semibold text-[#08080c]">{item.title}</h2>
              <p className="mt-1 text-sm leading-relaxed text-[#52525b]">{item.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="site-page-hero py-14 sm:py-16">
        <div className="container-wide grid gap-8 lg:grid-cols-[0.3fr_0.7fr]">
          <h2 className="text-2xl font-semibold tracking-[-0.02em] sm:text-3xl">{t('how.principles.title')}</h2>
          <ul className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
            {RULES.map((rule) => (
              <li key={rule} className="flex items-start gap-2 border-t border-white/15 pt-4 text-sm leading-relaxed text-white/60">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#25f4ee]" />
                {t(`how.rule.${rule}`)}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="bg-[#fffcf7] py-14 sm:py-16">
        <div className="container-wide flex flex-wrap items-center justify-between gap-6">
          <div>
            <h2 className="text-2xl font-semibold text-[#08080c]">{t('how.cta.title')}</h2>
            <p className="mt-1 text-sm text-[#52525b]">{t('how.intro')}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link to="/registar">
              <Button className="site-cta text-white">{t('how.cta.create')}</Button>
            </Link>
            {!isAppRuntime && (
              <Link to="/aplicativo">
                <Button variant="secondary" className="border-black/15 bg-[#fffcf7] text-[#08080c] hover:bg-white">{t('how.cta.install')}</Button>
              </Link>
            )}
            <Link to="/mercado">
              <Button variant="secondary" className="border-black/15 bg-[#fffcf7] text-[#08080c] hover:bg-white">{t('how.cta.market')}</Button>
            </Link>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
