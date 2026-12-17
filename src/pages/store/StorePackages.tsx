import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Package, Pencil } from 'lucide-react';
import type { AdPackage, StorePackageOffer } from '../../types';
import { api } from '../../lib/api';
import { CURRENCIES, DEFAULT_CURRENCY } from '../../lib/config';
import { formatMoney } from '../../lib/format';
import { usePricing } from '../../lib/pricing';
import { useMyStore } from '../../lib/useMyStore';
import { useToast } from '../../lib/toast';
import { Shell } from '../../components/Shell';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Modal,
  Select,
  Spinner,
  TextInput,
} from '../../components/ui';

export function StorePackages() {
  const { store, loading } = useMyStore();
  const { format: formatLocalPrice } = usePricing();
  const { push } = useToast();
  const [packages, setPackages] = useState<AdPackage[] | null>(null);
  const [offers, setOffers] = useState<StorePackageOffer[]>([]);
  const [selected, setSelected] = useState<AdPackage | null>(null);
  const [resale, setResale] = useState('');
  const [commission, setCommission] = useState('0');
  const [currency, setCurrency] = useState(DEFAULT_CURRENCY);
  const [active, setActive] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function reload(storeId: string) {
    const [packageRows, offerRows] = await Promise.all([
      api.packages(),
      api.storePackageOffers(storeId),
    ]);
    setPackages(packageRows);
    setOffers(offerRows);
  }

  useEffect(() => {
    if (!store) return;
    let mounted = true;
    Promise.all([api.packages(), api.storePackageOffers(store.id)])
      .then(([packageRows, offerRows]) => {
        if (!mounted) return;
        setPackages(packageRows);
        setOffers(offerRows);
      })
      .catch(() => {
        if (mounted) {
          setPackages([]);
          setOffers([]);
        }
      });
    return () => {
      mounted = false;
    };
  }, [store]);

  function start(pack: AdPackage) {
    const offer = offers.find((row) => row.package_id === pack.id);
    setSelected(pack);
    setResale(offer ? String(offer.resale_amount) : String(pack.price_amount));
    setCommission(offer ? String(offer.commission_pct) : '0');
    setCurrency(offer?.currency ?? pack.currency);
    setActive(offer?.is_active ?? true);
    setError('');
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!store || !selected) return;
    setError('');
    setSaving(true);
    try {
      await api.saveStorePackageOffer({
        store_id: store.id,
        package_id: selected.id,
        resale_amount: Number(resale.replace(',', '.')),
        currency,
        commission_pct: Number(commission.replace(',', '.')),
        is_active: active,
      });
      push('Oferta de pacote guardada.', 'success');
      setSelected(null);
      await reload(store.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível guardar a oferta.');
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <Shell>
        <Spinner />
      </Shell>
    );
  }

  if (!store) {
    return (
      <Shell>
        <EmptyState
          title="Sem loja"
          description="Crie a sua loja para revender pacotes de anúncios."
          action={
            <Link to="/app/criar-loja">
              <Button>Criar loja</Button>
            </Link>
          }
        />
      </Shell>
    );
  }

  if (packages === null) {
    return (
      <Shell>
        <Spinner />
      </Shell>
    );
  }

  return (
    <Shell>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">Pacotes</h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">
            Escolha os pacotes do catálogo da TikTok CashPay e defina o preço de revenda da sua loja. O catálogo e os
            limites são definidos pelo admin.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link to="/app/loja/compras">
            <Button variant="secondary" size="sm">
              Ver compras
            </Button>
          </Link>
          <Badge label={store.status === 'active' ? 'Loja ativa' : 'Loja inativa'} tone={store.status === 'active' ? 'success' : 'warning'} />
        </div>
      </div>

      {packages.length === 0 ? (
        <div className="mt-6">
          <EmptyState
            title="Catálogo vazio"
            description="O admin ainda não publicou pacotes ativos. Volte quando houver ofertas disponíveis."
          />
        </div>
      ) : (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {packages.map((pack) => {
            const offer = offers.find((row) => row.package_id === pack.id);
            return (
              <Card key={pack.id} className="flex flex-col p-5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-navy-900">{pack.name}</p>
                    <p className="mt-1 font-mono text-[11px] text-slate-500">{pack.code}</p>
                  </div>
                  {offer && <Badge label={offer.is_active ? 'Em revenda' : 'Pausado'} tone={offer.is_active ? 'success' : 'neutral'} />}
                </div>
                <p className="mt-3 text-2xl font-extrabold text-navy-900">{formatMoney(pack.price_amount, pack.currency)}</p>
                <p className="mt-1 text-xs text-slate-500">Preço base do catálogo</p>
                <dl className="mt-4 grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <dt className="text-slate-500">Duração</dt>
                    <dd className="font-semibold text-navy-900">{pack.duration_days} dias</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Recompensa</dt>
                    <dd className="font-semibold text-navy-900">{formatLocalPrice(pack.reward_per_view_usd)}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Visualizações</dt>
                    <dd className="font-semibold text-navy-900">{pack.total_views || '—'}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Diárias</dt>
                    <dd className="font-semibold text-navy-900">{pack.daily_views || '—'}</dd>
                  </div>
                </dl>
                {offer && (
                  <div className="mt-4 rounded-xl bg-slate-50 p-3 text-xs">
                    <p className="font-semibold text-navy-900">
                      Revenda: {formatMoney(offer.resale_amount, offer.currency)}
                    </p>
                    <p className="mt-1 text-slate-500">Comissão da loja: {offer.commission_pct}%</p>
                  </div>
                )}
                <Button variant="secondary" size="sm" className="mt-auto pt-2" onClick={() => start(pack)}>
                  <Pencil className="h-3.5 w-3.5" /> {offer ? 'Editar oferta' : 'Adicionar à revenda'}
                </Button>
              </Card>
            );
          })}
        </div>
      )}

      <p className="mt-5 flex items-start gap-2 text-xs leading-relaxed text-slate-500">
        <Package className="mt-0.5 h-4 w-4 shrink-0" />
        O preço de revenda é definido pela loja. A comissão indica a parte da loja; o restante é liquidado à
        plataforma conforme o plano e a retenção configurada.
      </p>

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? `Revender ${selected.name}` : 'Revender pacote'}
        footer={
          <>
            <Button variant="ghost" onClick={() => setSelected(null)}>
              Cancelar
            </Button>
            <Button type="submit" form="offer-form" loading={saving}>
              Guardar
            </Button>
          </>
        }
      >
        <form id="offer-form" className="space-y-4" onSubmit={onSubmit}>
          {error && <p className="text-sm font-medium text-rose-700">{error}</p>}
          {selected && (
            <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-600">
              Preço base: <strong>{formatMoney(selected.price_amount, selected.currency)}</strong>
            </p>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Preço de revenda" htmlFor="offer-resale">
              <TextInput
                id="offer-resale"
                type="number"
                min="0.01"
                step="0.01"
                value={resale}
                onChange={(event) => setResale(event.target.value)}
              />
            </Field>
            <Field label="Moeda" htmlFor="offer-currency">
              <Select id="offer-currency" value={currency} onChange={(event) => setCurrency(event.target.value)}>
                {CURRENCIES.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label="Comissão da loja (%)" htmlFor="offer-commission" hint="Percentagem do valor que fica para a loja.">
            <TextInput
              id="offer-commission"
              type="number"
              min="0"
              max="100"
              step="0.01"
              value={commission}
              onChange={(event) => setCommission(event.target.value)}
            />
          </Field>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={active} onChange={(event) => setActive(event.target.checked)} />
            Oferta ativa
          </label>
        </form>
      </Modal>
    </Shell>
  );
}
