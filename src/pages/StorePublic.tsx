import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { BadgeCheck, Clock3, MapPin, ShieldCheck } from 'lucide-react';
import type { Ad, AdPackage, PackageCooldown, Store, StorePackageOffer } from '../types';
import { api } from '../lib/api';
import { STORE_STATUS, formatDate, formatMoney } from '../lib/format';
import { PublicLayout } from '../components/PublicLayout';
import { AdCard } from '../components/AdCard';
import { Badge, EmptyState, Spinner } from '../components/ui';
import { useI18n } from '../lib/i18n';
import { useAuth } from '../lib/auth';

export function StorePublic() {
  const { t } = useI18n();
  const { user } = useAuth();
  const { slug = '' } = useParams();
  const [store, setStore] = useState<Store | null>(null);
  const [ads, setAds] = useState<Ad[]>([]);
  const [packages, setPackages] = useState<AdPackage[]>([]);
  const [offers, setOffers] = useState<StorePackageOffer[]>([]);
  const [cooldowns, setCooldowns] = useState<PackageCooldown[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .getStoreBySlug(slug)
      .then(async (row) => {
        if (!active) return;
        setStore(row);
        if (row) {
          const [adRows, packageRows, offerRows] = await Promise.all([
            api.listAds({ store: row.slug }),
            api.packages(),
            api.storePackageOffers(row.id),
          ]);
          const cooldownRows = user ? await api.myPackageCooldowns().catch(() => []) : [];
          if (active) {
            setAds(adRows);
            setPackages(packageRows);
            setOffers(offerRows);
            setCooldowns(cooldownRows);
          }
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug, user]);

  if (loading) {
    return (
      <PublicLayout>
        <Spinner />
      </PublicLayout>
    );
  }

  if (!store) {
    return (
      <PublicLayout>
        <div className="container-page py-12">
          <EmptyState
            title={t('store.notFound')}
            description={t('store.notFoundDesc')}
            action={
              <Link to="/lojas" className="text-sm font-semibold text-[#fe2c55] underline">
                {t('store.viewAll')}
              </Link>
            }
          />
        </div>
      </PublicLayout>
    );
  }

  const availableOffers = offers
    .filter((offer) => offer.is_active)
    .map((offer) => ({ offer, pack: packages.find((pack) => pack.id === offer.package_id) }))
    .filter((row): row is { offer: StorePackageOffer; pack: AdPackage } => Boolean(row.pack));

  return (
    <PublicLayout>
      <div className="site-page-hero">
        <div className="container-page py-10">
          <div className="flex flex-wrap items-start gap-5">
            <span className="flex h-16 w-16 items-center justify-center rounded-xl bg-white/10 text-2xl font-bold text-[#25f4ee]">
              {store.name.slice(0, 1)}
            </span>
            <div className="min-w-0 flex-1">
              <h1 className="font-display text-3xl font-normal sm:text-4xl">{store.name}</h1>
              <p className="mt-2 flex items-center gap-1 text-sm text-white/60">
                <MapPin className="h-4 w-4" /> {store.country}
                <span className="mx-2 text-white/25">·</span>
                {store.status === 'active' ? (
                  <>
                    <BadgeCheck className="h-4 w-4 text-[#25f4ee]" /> {t('store.verified')}
                  </>
                ) : (
                  <>
                    <Clock3 className="h-4 w-4 text-amber-300" /> {STORE_STATUS[store.status].label}
                  </>
                )}
              </p>
              <p className="mt-4 max-w-3xl text-sm leading-relaxed text-white/60">{store.description}</p>
            </div>
            <div className="rounded-lg border border-white/10 bg-white/5 px-4 py-3 text-sm">
              <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-white/40">{t('store.activeAds')}</p>
              <p className="mt-1 text-2xl font-bold text-[#25f4ee]">{store.active_ads}</p>
            </div>
          </div>
        </div>
      </div>

      <div className="container-page py-8">
        {store.status !== 'active' && (
          <div className="mb-6 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            {t('store.preview')}
          </div>
        )}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-navy-900">{t('store.catalog')}</h2>
          <p className="flex items-center gap-1 text-xs text-slate-500">
            <ShieldCheck className="h-4 w-4" /> {t('store.onlyApproved')}
          </p>
        </div>
        {ads.length === 0 ? (
          <EmptyState
            title={t('store.noAds')}
            description={t('store.noAdsDesc')}
            action={
              <Link to="/mercado" className="text-sm font-semibold text-[#fe2c55] underline">
                {t('store.goMarket')}
              </Link>
            }
          />
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {ads.map((ad) => (
              <AdCard key={ad.id} ad={ad} />
            ))}
          </div>
        )}

        {availableOffers.length > 0 && (
          <div className="mt-10">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-navy-900">Pacotes de anúncios</h2>
              <p className="text-xs text-slate-500">Pagamento direto à loja, com validação manual.</p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {availableOffers.map(({ offer, pack }) => {
                const cooldown = cooldowns.find((row) => row.package_id === pack.id);
                return (
                  <div key={pack.id} className="rounded-xl border border-line bg-white p-5 shadow-sm">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold text-navy-900">{pack.name}</p>
                        <p className="mt-1 text-xs text-slate-500">{pack.description || 'Pacote de anúncios.'}</p>
                      </div>
                      <Badge label={pack.code} tone="info" />
                    </div>
                    <p className="mt-4 text-2xl font-extrabold text-navy-900">{formatMoney(offer.resale_amount, offer.currency)}</p>
                    <p className="mt-1 text-xs text-slate-500">
                      {pack.total_views || '—'} visualizações · {pack.duration_days} dias
                    </p>
                    {cooldown ? (
                      <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                        Já utilizado. Disponível novamente a {formatDate(cooldown.available_at)}.
                      </div>
                    ) : (
                      <Link
                        to={`/pacotes/${store.slug}/${pack.id}`}
                        className="mt-4 inline-flex w-full items-center justify-center rounded-lg bg-navy-900 px-4 py-2 text-sm font-semibold text-white hover:bg-navy-800"
                      >
                        Comprar pacote
                      </Link>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </PublicLayout>
  );
}
