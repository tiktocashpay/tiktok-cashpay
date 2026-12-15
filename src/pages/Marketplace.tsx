import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, SlidersHorizontal } from 'lucide-react';
import type { Ad, Store } from '../types';
import { api } from '../lib/api';
import { CATEGORIES, COUNTRIES } from '../lib/config';
import { PublicLayout } from '../components/PublicLayout';
import { AdCard } from '../components/AdCard';
import { Button, EmptyState, Select, Spinner, TextInput } from '../components/ui';
import { useI18n } from '../lib/i18n';

export function Marketplace() {
  const { t } = useI18n();
  const [ads, setAds] = useState<Ad[]>([]);
  const [stores, setStores] = useState<Store[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [country, setCountry] = useState('');
  const [storeSlug, setStoreSlug] = useState('');

  useEffect(() => {
    let active = true;
    Promise.all([api.listAds(), api.listStores()])
      .then(([adRows, storeRows]) => {
        if (!active) return;
        setAds(adRows);
        setStores(storeRows);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return ads.filter((ad) => {
      if (category && ad.category !== category) return false;
      if (storeSlug && ad.store_slug !== storeSlug) return false;
      if (country) {
        const store = stores.find((s) => s.id === ad.store_id);
        if (store?.country !== country) return false;
      }
      if (!term) return true;
      return (
        ad.title.toLowerCase().includes(term) ||
        ad.description.toLowerCase().includes(term) ||
        ad.store_name.toLowerCase().includes(term)
      );
    });
  }, [ads, stores, query, category, country, storeSlug]);

  const clear = () => {
    setQuery('');
    setCategory('');
    setCountry('');
    setStoreSlug('');
  };

  const hasFilters = Boolean(query || category || country || storeSlug);

  return (
    <PublicLayout>
      <div className="border-b border-slate-200 bg-white">
        <div className="container-page py-8">
          <h1 className="text-2xl font-bold text-navy-900 sm:text-3xl">{t('market.title')}</h1>
          <p className="mt-1 text-sm text-slate-600">{t('market.subtitle')}</p>
          <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <TextInput
                className="pl-9"
                placeholder={t('market.search')}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                aria-label={t('market.search')}
              />
            </div>
            <Select value={category} onChange={(event) => setCategory(event.target.value)} aria-label={t('market.category')}>
              <option value="">{t('market.allCategories')}</option>
              {CATEGORIES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </Select>
            <Select value={country} onChange={(event) => setCountry(event.target.value)} aria-label={t('market.country')}>
              <option value="">{t('market.allCountries')}</option>
              {COUNTRIES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </Select>
            <Select value={storeSlug} onChange={(event) => setStoreSlug(event.target.value)} aria-label={t('market.store')}>
              <option value="">{t('market.allStores')}</option>
              {stores.map((store) => (
                <option key={store.id} value={store.slug}>
                  {store.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm text-slate-500">
            <span className="flex items-center gap-1">
              <SlidersHorizontal className="h-4 w-4" /> {filtered.length} {t('market.activeAds')}
            </span>
            {(query || category || country || storeSlug) && (
              <button type="button" onClick={clear} className="font-medium text-navy-800 hover:underline">
                {t('market.clear')}
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="container-page py-8">
        {loading ? (
          <Spinner />
        ) : filtered.length === 0 ? (
          <EmptyState
            title={hasFilters ? t('market.emptyFiltered') : t('market.empty')}
            description={
              hasFilters ? t('market.emptyFilteredDesc') : t('market.emptyDesc')
            }
            action={
              hasFilters ? (
                <button type="button" onClick={clear} className="text-sm font-semibold text-navy-800 underline">
                  {t('market.clear')}
                </button>
              ) : (
                <div className="flex flex-wrap justify-center gap-2">
                  <Link to="/registar">
                    <Button>{t('market.emptyCta')}</Button>
                  </Link>
                  <Link to="/como-funciona">
                    <Button variant="secondary">{t('market.emptyCtaSecondary')}</Button>
                  </Link>
                </div>
              )
            }
          />
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((ad) => (
              <AdCard key={ad.id} ad={ad} />
            ))}
          </div>
        )}
      </div>
    </PublicLayout>
  );
}
