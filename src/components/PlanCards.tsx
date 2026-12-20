import { Link } from 'react-router-dom';
import { ArrowRight, Check, Sparkles } from 'lucide-react';
import type { SubscriptionPlan } from '../types';
import { usePricing } from '../lib/pricing';
import { useI18n } from '../lib/i18n';
import { Badge, Button, Skeleton } from './ui';

export function PlanCards({
  plans,
  loading = false,
  cta = 'create',
  theme = 'app',
}: {
  plans: SubscriptionPlan[];
  loading?: boolean;
  cta?: 'create' | 'login';
  theme?: 'app' | 'site';
}) {
  const { format, currency } = usePricing();
  const { t } = useI18n();
  const site = theme === 'site';

  if (loading) {
    return (
      <div className="grid gap-4 lg:grid-cols-3" aria-busy="true">
        {[0, 1, 2].map((item) => (
          <Skeleton key={item} className="h-80 rounded-2xl" />
        ))}
      </div>
    );
  }

  if (plans.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-navy-900/15 bg-white/60 p-8 text-center">
        <p className="text-sm font-semibold text-navy-900">{t('plans.preparing')}</p>
        <p className="mt-1 text-sm text-slate-600">{t('plans.preparingDesc')}</p>
      </div>
    );
  }

  return (
    <div className={`grid gap-4 ${plans.length >= 4 ? 'sm:grid-cols-2 xl:grid-cols-4' : 'lg:grid-cols-3'}`}>
      {plans.map((plan) => (
        <article
          key={plan.code}
          className={`relative flex flex-col rounded-2xl border p-5 sm:p-6 ${
            site
              ? plan.is_featured
                ? 'border-transparent bg-[#08080c] text-white shadow-[0_28px_80px_-34px_rgba(5,5,7,0.9)] ring-1 ring-[#25f4ee]/25'
                : 'border-black/10 bg-[#fffcf7] text-[#08080c] shadow-[0_20px_60px_-42px_rgba(5,5,7,0.45)]'
              : plan.is_featured
                ? 'border-navy-900 bg-[#050507] text-white shadow-[0_24px_70px_-30px_rgba(8,17,31,0.75)]'
                : 'border-navy-900/10 bg-white/80 text-navy-950'
          }`}
        >
          {site && (
            <span className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-[#25f4ee] via-white/50 to-[#fe2c55]" />
          )}
          {plan.is_featured && (
            <span
              className={`absolute right-4 top-4 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em] ${
                'bg-[#fe2c55] text-white'
              }`}
            >
              <Sparkles className="h-3 w-3" /> {t('plans.featured')}
            </span>
          )}
          <p className={`text-[10px] font-semibold uppercase tracking-[0.2em] ${
            plan.is_featured || !site ? 'text-[#25f4ee]' : 'text-[#fe2c55]'
          }`}>
            {t('plans.storePlan')}
          </p>
          <h3 className="mt-3 font-display text-2xl font-normal leading-tight">{plan.name}</h3>
          <p className={`mt-2 min-h-[48px] text-[13px] leading-6 ${plan.is_featured ? 'text-white/65' : 'text-slate-600'}`}>
            {plan.description || t('plans.defaultDescription')}
          </p>
          <div className={`mt-5 border-t pt-4 ${plan.is_featured ? 'border-white/15' : 'border-navy-900/10'}`}>
            <p className="font-display text-[2.15rem] leading-none">{format(plan.price_usd)}</p>
            <p className={`mt-1 text-[11px] ${plan.is_featured ? 'text-white/50' : 'text-slate-500'}`}>
              {t('plans.per')} {plan.period_months} {t('plans.months')} · {t('plans.priceIn')} {currency}
            </p>
          </div>
          <dl className={`mt-5 grid grid-cols-2 gap-3 text-[12px] ${plan.is_featured ? 'text-white/70' : 'text-slate-600'}`}>
            <div>
                <dt className={plan.is_featured ? 'text-white/40' : 'text-slate-500'}>{t('plans.activeAds')}</dt>
              <dd className="mt-0.5 font-semibold">{plan.ad_limit}</dd>
            </div>
            <div>
                <dt className={plan.is_featured ? 'text-white/40' : 'text-slate-500'}>{t('plans.startsPerDay')}</dt>
              <dd className="mt-0.5 font-semibold">{plan.daily_start_cap}</dd>
            </div>
          </dl>
          <ul className={`mt-5 flex-1 space-y-2 text-[12px] leading-5 ${plan.is_featured ? 'text-white/70' : 'text-slate-600'}`}>
            {plan.features.length > 0 ? (
              plan.features.map((feature) => (
                <li key={feature} className="flex gap-2">
                  <Check className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                    plan.is_featured || !site ? 'text-[#25f4ee]' : 'text-[#fe2c55]'
                  }`} />
                  <span>{feature}</span>
                </li>
              ))
            ) : (
              <li className="flex gap-2">
                <Check className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                  plan.is_featured || !site ? 'text-[#25f4ee]' : 'text-[#fe2c55]'
                }`} />
                  <span>{t('plans.defaultFeature')}</span>
              </li>
            )}
          </ul>
          <Link to={cta === 'login' ? '/entrar' : '/registar'} className="mt-6 block">
            <Button
              className={`w-full rounded-full ${
                site
                  ? plan.is_featured
                    ? 'site-cta !bg-[#fe2c55] text-white hover:!bg-[#ff3d63]'
                    : 'site-cta-dark !bg-[#08080c] text-white hover:!bg-[#17171f]'
                  : plan.is_featured
                    ? 'bg-[#fe2c55] text-white hover:bg-[#ff3d63]'
                    : ''
              }`}
            >
                {cta === 'login' ? t('plans.loginToChoose') : t('nav.register')} <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
          {plan.is_featured && (
            site ? (
              <p className="mt-3 text-center font-mono text-[9px] uppercase tracking-[0.16em] text-white/35">
                {t('plans.featuredLabel')}
              </p>
            ) : (
              <Badge label={t('plans.featuredLabel')} tone="success" className="mt-3 justify-center" />
            )
          )}
        </article>
      ))}
    </div>
  );
}
