import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { formatMoney } from '../lib/format';
import { packageRewardTotal, packageStoreShare, type PublicPackageOffer } from '../lib/publicOffers';
import { usePricing } from '../lib/pricing';
import { useI18n } from '../lib/i18n';
import { Spinner } from './ui';

export function PublicPackageTable({
  offers,
  loading = false,
  limit,
  rewardPerViewUsd,
}: {
  offers: PublicPackageOffer[];
  loading?: boolean;
  limit?: number;
  rewardPerViewUsd?: number;
}) {
  const { formatIn } = usePricing();
  const { t } = useI18n();
  const rows = typeof limit === 'number' ? offers.slice(0, limit) : offers;

  if (loading) {
    return (
      <div className="rounded-2xl border border-black/10 bg-[#fffcf7] py-8">
        <Spinner label={t('packages.loading')} />
      </div>
    );
  }

  if (rows.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-black/15 bg-[#fffcf7] px-5 py-8 text-sm text-[#52525b]">
        {t('packages.empty')}
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-black/10 bg-[#fffcf7]">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[900px] border-collapse text-left">
          <caption className="sr-only">
            {t('packages.caption')}
          </caption>
          <thead className="bg-[#08080c] text-white">
            <tr>
              <th scope="col" className="px-4 py-3 font-mono text-[9px] font-semibold uppercase tracking-[0.16em] text-white/50">{t('packages.package')}</th>
              <th scope="col" className="px-4 py-3 font-mono text-[9px] font-semibold uppercase tracking-[0.16em] text-white/50">{t('packages.store')}</th>
              <th scope="col" className="px-4 py-3 font-mono text-[9px] font-semibold uppercase tracking-[0.16em] text-white/50">{t('packages.salePrice')}</th>
              <th scope="col" className="px-4 py-3 font-mono text-[9px] font-semibold uppercase tracking-[0.16em] text-white/50">{t('packages.storeReceives')}</th>
              <th scope="col" className="px-4 py-3 font-mono text-[9px] font-semibold uppercase tracking-[0.16em] text-white/50">{t('packages.totalReward')}</th>
              <th scope="col" className="px-4 py-3 font-mono text-[9px] font-semibold uppercase tracking-[0.16em] text-white/50">{t('packages.views')}</th>
              <th scope="col" className="px-4 py-3 font-mono text-[9px] font-semibold uppercase tracking-[0.16em] text-white/50">{t('packages.deadline')}</th>
              <th scope="col" className="px-4 py-3"><span className="sr-only">{t('packages.open')}</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-black/10">
            {rows.map(({ offer, pack, store }) => {
              const rewardPerView = rewardPerViewUsd ?? pack.reward_per_view_usd;
              const reward = formatIn(rewardPerView, offer.currency);
              const totalReward = pack.total_views > 0
                ? formatIn(packageRewardTotal(pack, rewardPerView), offer.currency)
                : '—';
              return (
                <tr key={`${offer.store_id}-${offer.package_id}`} className="align-top transition hover:bg-[#f3eee5]/60">
                  <td className="px-4 py-4">
                    <p className="text-[13px] font-semibold text-[#08080c]">{pack.name}</p>
                    <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.12em] text-[#71717a]">{pack.code}</p>
                  </td>
                  <td className="px-4 py-4">
                    <Link to={`/loja/${store.slug}`} className="text-[13px] font-semibold text-[#08080c] underline decoration-black/15 underline-offset-4 transition hover:text-[#fe2c55]">
                      {store.name}
                    </Link>
                    <p className="mt-1 text-[11px] text-[#71717a]">{store.country}</p>
                  </td>
                  <td className="px-4 py-4">
                    <p className="font-display text-lg text-[#08080c]">{formatMoney(offer.resale_amount, offer.currency)}</p>
                    <p className="mt-1 text-[10px] uppercase tracking-[0.1em] text-[#71717a]">{offer.currency}</p>
                  </td>
                  <td className="px-4 py-4">
                    <p className="text-[13px] font-semibold text-[#08080c]">{formatMoney(packageStoreShare(offer), offer.currency)}</p>
                    <p className="mt-1 text-[10px] text-[#71717a]">{t('packages.commission')} {offer.commission_pct}%</p>
                  </td>
                  <td className="px-4 py-4">
                    <p className="text-[13px] font-semibold text-[#08080c]">{totalReward}</p>
                    <p className="mt-1 text-[10px] text-[#71717a]">{reward} {t('packages.perCompletion')}</p>
                  </td>
                  <td className="px-4 py-4">
                    <p className="text-[13px] font-semibold text-[#08080c]">{pack.total_views || '—'}</p>
                    <p className="mt-1 text-[10px] text-[#71717a]">{pack.daily_views ? `${pack.daily_views}${t('packages.perDay')}` : t('packages.noDailyLimit')}</p>
                  </td>
                  <td className="px-4 py-4">
                    <p className="text-[13px] font-semibold text-[#08080c]">{pack.duration_days} {t('packages.days')}</p>
                    <p className="mt-1 text-[10px] text-[#71717a]">{t('packages.afterConfirmation')}</p>
                  </td>
                  <td className="px-4 py-4 text-right">
                    <Link
                      to={`/pacotes/${store.slug}/${pack.id}`}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#fe2c55] px-3.5 py-2 text-[11px] font-semibold text-white transition hover:bg-[#ff3d63]"
                    >
                      {t('packages.buy')} <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="border-t border-black/10 px-4 py-3 text-[11px] leading-5 text-[#71717a] sm:hidden">
        {t('packages.scrollHint')}
      </p>
    </div>
  );
}
