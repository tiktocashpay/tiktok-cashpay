import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, BadgeCheck, Building2, Info, ShieldCheck } from 'lucide-react';
import type { Ad } from '../types';
import { api } from '../lib/api';
import { formatDate, formatMoney } from '../lib/format';
import { PublicLayout } from '../components/PublicLayout';
import { VideoEmbed } from '../components/VideoEmbed';
import { Badge, Button, EmptyState, Spinner } from '../components/ui';
import { useI18n } from '../lib/i18n';

export function AdDetail() {
  const { t } = useI18n();
  const { id = '' } = useParams();
  const [ad, setAd] = useState<Ad | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .getAd(id)
      .then((row) => {
        if (active) setAd(row);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id]);

  if (loading) {
    return (
      <PublicLayout>
        <Spinner />
      </PublicLayout>
    );
  }

  if (!ad) {
    return (
      <PublicLayout>
        <div className="container-page py-12">
          <EmptyState
            title={t('ad.unavailable')}
            description={t('ad.unavailableDesc')}
            action={
              <Link to="/mercado">
                <Button variant="secondary">{t('ad.backMarket')}</Button>
              </Link>
            }
          />
        </div>
      </PublicLayout>
    );
  }

  return (
    <PublicLayout>
      <div className="container-page py-6">
        <Link to="/mercado" className="inline-flex items-center gap-1 text-sm font-medium text-[#71717a] hover:text-[#fe2c55]">
          <ArrowLeft className="h-4 w-4" /> Marketplace
        </Link>
        <div className="mt-4 grid gap-6 lg:grid-cols-[1.6fr_1fr]">
          <div>
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-black">
              <VideoEmbed url={ad.video_url} title={ad.title} />
            </div>
            <div className="mt-5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge label={ad.category} tone="info" />
                <Badge label={t('ad.approved')} tone="success" />
                <span className="text-xs text-slate-500">{t('ad.published')} {formatDate(ad.approved_at ?? ad.created_at)}</span>
              </div>
              <h1 className="mt-3 font-display text-3xl font-normal text-[#08080c]">{ad.title}</h1>
              <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-slate-700">{ad.description}</p>
            </div>
          </div>

          <aside className="space-y-4">
            <div className="card p-5">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                {ad.is_external ? 'Publicidade externa' : t('ad.price')}
              </p>
              <p className="mt-2 font-display text-3xl font-normal text-[#08080c]">
                {ad.is_external ? 'TikTok CashPay' : formatMoney(ad.price, ad.currency)}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {ad.is_external ? 'Conteúdo de uma empresa externa, gerido por uma loja TikTok CashPay.' : t('ad.terms')}
              </p>
              <div className="mt-4 space-y-2 border-t border-slate-100 pt-4 text-sm text-slate-600">
                <p className="flex items-start gap-2">
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#fe2c55]" />
                  {t('ad.direct')}
                </p>
                <p className="flex items-start gap-2">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#25f4ee]" />
                  {t('ad.audit')}
                </p>
              </div>
            </div>

            <div className="card p-5">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                {ad.is_external ? 'Loja gestora' : t('ad.store')}
              </p>
              <Link to={`/loja/${ad.store_slug}`} className="mt-3 flex items-center gap-3 hover:opacity-80">
                <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#050507] font-bold text-[#25f4ee]">
                  {ad.store_name.slice(0, 1)}
                </span>
                <div>
                  <p className="font-semibold text-navy-900">{ad.store_name}</p>
                  <p className="flex items-center gap-1 text-xs text-emerald-700">
                    <BadgeCheck className="h-3.5 w-3.5" /> {t('ad.verified')}
                  </p>
                </div>
              </Link>
              <Link to={`/loja/${ad.store_slug}`} className="mt-4 block">
                <Button variant="secondary" className="w-full">
                  <Building2 className="h-4 w-4" /> {t('ad.viewStore')}
                </Button>
              </Link>
            </div>
          </aside>
        </div>
      </div>
    </PublicLayout>
  );
}
