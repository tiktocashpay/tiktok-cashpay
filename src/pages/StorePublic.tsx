import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { BadgeCheck, Clock3, MapPin, ShieldCheck } from 'lucide-react';
import type { Ad, Store } from '../types';
import { api } from '../lib/api';
import { STORE_STATUS } from '../lib/format';
import { PublicLayout } from '../components/PublicLayout';
import { AdCard } from '../components/AdCard';
import { EmptyState, Spinner } from '../components/ui';

export function StorePublic() {
  const { slug = '' } = useParams();
  const [store, setStore] = useState<Store | null>(null);
  const [ads, setAds] = useState<Ad[]>([]);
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
          const adRows = await api.listAds({ store: row.slug });
          if (active) setAds(adRows);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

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
            title="Loja não encontrada"
            description="A loja não existe ou não está ativa. Apenas lojas com assinatura confirmada aparecem publicamente."
            action={
              <Link to="/lojas" className="text-sm font-semibold text-navy-800 underline">
                Ver todas as lojas
              </Link>
            }
          />
        </div>
      </PublicLayout>
    );
  }

  return (
    <PublicLayout>
      <div className="bg-navy-950 text-white">
        <div className="container-page py-10">
          <div className="flex flex-wrap items-start gap-5">
            <span className="flex h-16 w-16 items-center justify-center rounded-xl bg-white/10 text-2xl font-bold text-lime-400">
              {store.name.slice(0, 1)}
            </span>
            <div className="min-w-0 flex-1">
              <h1 className="text-2xl font-bold sm:text-3xl">{store.name}</h1>
              <p className="mt-1 flex items-center gap-1 text-sm text-slate-300">
                <MapPin className="h-4 w-4" /> {store.country}
                <span className="mx-2 text-slate-600">·</span>
                {store.status === 'active' ? (
                  <>
                    <BadgeCheck className="h-4 w-4 text-lime-400" /> Loja verificada
                  </>
                ) : (
                  <>
                    <Clock3 className="h-4 w-4 text-amber-300" /> {STORE_STATUS[store.status].label}
                  </>
                )}
              </p>
              <p className="mt-4 max-w-3xl text-sm leading-relaxed text-slate-300">{store.description}</p>
            </div>
            <div className="rounded-lg border border-white/10 bg-white/5 px-4 py-3 text-sm">
              <p className="text-xs uppercase tracking-wide text-slate-400">Anúncios ativos</p>
              <p className="mt-1 text-2xl font-bold text-lime-400">{store.active_ads}</p>
            </div>
          </div>
        </div>
      </div>

      <div className="container-page py-8">
        {store.status !== 'active' && (
          <div className="mb-6 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            Pré-visualização privada: esta loja ainda não está ativa e não aparece no marketplace público.
          </div>
        )}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-navy-900">Catálogo público</h2>
          <p className="flex items-center gap-1 text-xs text-slate-500">
            <ShieldCheck className="h-4 w-4" /> Apenas anúncios aprovados e ativos
          </p>
        </div>
        {ads.length === 0 ? (
          <EmptyState
            title="Sem anúncios ativos"
            description="Esta loja ainda não tem anúncios ativos. Volte mais tarde ou explore outras lojas."
            action={
              <Link to="/mercado" className="text-sm font-semibold text-navy-800 underline">
                Ir ao marketplace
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
      </div>
    </PublicLayout>
  );
}
