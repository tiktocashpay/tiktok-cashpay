import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BadgeCheck, MapPin } from 'lucide-react';
import type { Store } from '../types';
import { api } from '../lib/api';
import { PublicLayout } from '../components/PublicLayout';
import { EmptyState, Spinner } from '../components/ui';
import { useI18n } from '../lib/i18n';

export function StoresPage() {
  const { t } = useI18n();
  const [stores, setStores] = useState<Store[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    api
      .listStores()
      .then((rows) => {
        if (active) setStores(rows);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <PublicLayout>
      <div className="site-page-hero">
        <div className="container-page py-10">
          <h1 className="font-display text-3xl font-normal text-white sm:text-4xl">{t('stores.title')}</h1>
          <p className="mt-2 max-w-2xl text-sm text-white/60">{t('stores.subtitle')}</p>
        </div>
      </div>
      <div className="container-page py-8">
        {loading ? (
          <Spinner />
        ) : stores.length === 0 ? (
          <EmptyState
            title={t('stores.empty')}
            description={t('stores.emptyDesc')}
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {stores.map((store) => (
              <Link key={store.id} to={`/loja/${store.slug}`} className="card p-5 transition duration-200 hover:-translate-y-0.5 hover:border-[#fe2c55]/30 hover:shadow-card">
                <div className="flex items-center gap-3">
                  <span className="flex h-12 w-12 items-center justify-center rounded-lg bg-[#08080c] text-lg font-bold text-[#25f4ee]">
                    {store.name.slice(0, 1)}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-[#08080c]">{store.name}</p>
                    <p className="flex items-center gap-1 text-xs text-[#71717a]">
                      <MapPin className="h-3 w-3" /> {store.country}
                    </p>
                  </div>
                </div>
                <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-[#52525b]">{store.description}</p>
                <p className="mt-4 flex items-center gap-2 text-xs font-medium text-[#fe2c55]">
                  <BadgeCheck className="h-4 w-4" /> {store.active_ads} {t('stores.activeAds')}
                </p>
              </Link>
            ))}
          </div>
        )}
      </div>
    </PublicLayout>
  );
}
