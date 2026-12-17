import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import type { Ad, Store } from '../types';
import { api } from '../lib/api';
import { CATEGORIES, COUNTRIES } from '../lib/config';
import { PublicLayout } from '../components/PublicLayout';
import { AdCard } from '../components/AdCard';
import { AdGridSkeleton, Button, EmptyState, Field, Modal, Select, TextInput } from '../components/ui';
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
  const [filtersOpen, setFiltersOpen] = useState(false);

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
        ad.store_name.toLowerCase().includes(term) ||
        (ad.external_company_name ?? '').toLowerCase().includes(term)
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
  const activeFilters = [
    query ? { key: 'query', label: `“${query}”`, clear: () => setQuery('') } : null,
    category ? { key: 'category', label: category, clear: () => setCategory('') } : null,
    country ? { key: 'country', label: country, clear: () => setCountry('') } : null,
    storeSlug
      ? {
          key: 'store',
          label: stores.find((store) => store.slug === storeSlug)?.name ?? storeSlug,
          clear: () => setStoreSlug(''),
        }
      : null,
  ].filter(Boolean) as { key: string; label: string; clear: () => void }[];

  return (
    <PublicLayout>
      <div className="site-page-hero">
        <div className="container-page py-10">
          <h1 className="font-display text-3xl font-normal text-white sm:text-4xl">{t('market.title')}</h1>
          <p className="mt-2 text-sm text-white/60">{t('market.subtitle')}</p>
          <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
            <div className="relative sm:col-span-2 lg:col-span-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/45" />
              <TextInput
                className="pl-9"
                placeholder={t('market.search')}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                aria-label={t('market.search')}
              />
            </div>
            <div className="hidden sm:contents">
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
            <Button variant="secondary" className="sm:hidden" onClick={() => setFiltersOpen(true)}>
              <SlidersHorizontal className="h-4 w-4" />
              Filtros{activeFilters.length > 0 ? ` (${activeFilters.length})` : ''}
            </Button>
          </div>
          {activeFilters.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {activeFilters.map((filter) => (
                <button
                  key={filter.key}
                  type="button"
                  onClick={filter.clear}
                  className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-medium text-white/70 transition hover:border-white/30 hover:bg-white/10"
                >
                  {filter.label}
                  <X className="h-3 w-3" aria-hidden />
                </button>
              ))}
            </div>
          )}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm text-white/45">
            <span className="flex items-center gap-1">
              <SlidersHorizontal className="h-4 w-4" /> {filtered.length} {t('market.activeAds')}
            </span>
            {hasFilters && (
              <button type="button" onClick={clear} className="font-medium text-white/80 hover:text-white hover:underline">
                {t('market.clear')}
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="container-page py-8">
        {loading ? (
          <AdGridSkeleton />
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
                    <Button className="site-cta text-white">{t('market.emptyCta')}</Button>
                  </Link>
                  <Link to="/como-funciona">
                    <Button variant="secondary" className="border-black/15 bg-[#fffcf7] text-[#08080c] hover:bg-white">{t('market.emptyCtaSecondary')}</Button>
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

      <Modal
        open={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        title="Filtros"
        footer={
          <>
            <Button variant="ghost" onClick={clear}>
              Limpar
            </Button>
            <Button onClick={() => setFiltersOpen(false)}>Ver {filtered.length}</Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label={t('market.category')} htmlFor="market-category-mobile">
            <Select
              id="market-category-mobile"
              value={category}
              onChange={(event) => setCategory(event.target.value)}
            >
              <option value="">{t('market.allCategories')}</option>
              {CATEGORIES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t('market.country')} htmlFor="market-country-mobile">
            <Select id="market-country-mobile" value={country} onChange={(event) => setCountry(event.target.value)}>
              <option value="">{t('market.allCountries')}</option>
              {COUNTRIES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t('market.store')} htmlFor="market-store-mobile">
            <Select id="market-store-mobile" value={storeSlug} onChange={(event) => setStoreSlug(event.target.value)}>
              <option value="">{t('market.allStores')}</option>
              {stores.map((store) => (
                <option key={store.id} value={store.slug}>
                  {store.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      </Modal>
    </PublicLayout>
  );
}
