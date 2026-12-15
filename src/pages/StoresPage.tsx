import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BadgeCheck, MapPin } from 'lucide-react';
import type { Store } from '../types';
import { api } from '../lib/api';
import { PublicLayout } from '../components/PublicLayout';
import { EmptyState, Spinner } from '../components/ui';

export function StoresPage() {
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
      <div className="border-b border-slate-200 bg-white">
        <div className="container-page py-8">
          <h1 className="text-2xl font-bold text-navy-900 sm:text-3xl">Lojas</h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">
            Lojas independentes aprovadas pela PUBLYX. Cada uma gere a sua oferta, os seus clientes e as suas vendas.
          </p>
        </div>
      </div>
      <div className="container-page py-8">
        {loading ? (
          <Spinner />
        ) : stores.length === 0 ? (
          <EmptyState
            title="Ainda não há lojas ativas"
            description="As lojas aparecem aqui depois de o pagamento de assinatura ser confirmado e a loja aprovada."
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {stores.map((store) => (
              <Link key={store.id} to={`/loja/${store.slug}`} className="card p-5 transition hover:border-navy-300">
                <div className="flex items-center gap-3">
                  <span className="flex h-12 w-12 items-center justify-center rounded-lg bg-navy-900 text-lg font-bold text-lime-400">
                    {store.name.slice(0, 1)}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-navy-900">{store.name}</p>
                    <p className="flex items-center gap-1 text-xs text-slate-500">
                      <MapPin className="h-3 w-3" /> {store.country}
                    </p>
                  </div>
                </div>
                <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-slate-600">{store.description}</p>
                <p className="mt-4 flex items-center gap-2 text-xs font-medium text-emerald-700">
                  <BadgeCheck className="h-4 w-4" /> {store.active_ads} anúncios ativos
                </p>
              </Link>
            ))}
          </div>
        )}
      </div>
    </PublicLayout>
  );
}
