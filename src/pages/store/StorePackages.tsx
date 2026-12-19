import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Package, Pencil } from 'lucide-react';
import type { AdPackage, ParticipationPlan, ParticipationStoreOffer, StorePackageOffer, StoreVaultSummary } from '../../types';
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
  const [participationPlans, setParticipationPlans] = useState<ParticipationPlan[]>([]);
  const [participationOffers, setParticipationOffers] = useState<ParticipationStoreOffer[]>([]);
  const [vaults, setVaults] = useState<StoreVaultSummary | null>(null);
  const [tiktokUrl, setTiktokUrl] = useState('');
  const [tiktokSaving, setTiktokSaving] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState<ParticipationPlan | null>(null);
  const [offerResale, setOfferResale] = useState('');
  const [offerCommission, setOfferCommission] = useState('0');
  const [offerCurrency, setOfferCurrency] = useState(DEFAULT_CURRENCY);
  const [offerActive, setOfferActive] = useState(true);
  const [offerError, setOfferError] = useState('');
  const [offerSaving, setOfferSaving] = useState(false);

  async function reload(storeId: string) {
    const [packageRows, offerRows, planRows, participationRows, vaultSummary] = await Promise.all([
      api.packages(),
      api.storePackageOffers(storeId),
      api.publicParticipationPlans(),
      api.storeParticipationOffers(storeId),
      api.storeVaultSummary(storeId),
    ]);
    setPackages(packageRows);
    setOffers(offerRows);
    setParticipationPlans(planRows);
    setParticipationOffers(participationRows);
    setVaults(vaultSummary);
  }

  useEffect(() => {
    if (!store) return;
    let mounted = true;
    Promise.all([
      api.packages(),
      api.storePackageOffers(store.id),
      api.publicParticipationPlans(),
      api.storeParticipationOffers(store.id),
      api.storeVaultSummary(store.id),
    ])
      .then(([packageRows, offerRows, planRows, participationRows, vaultSummary]) => {
        if (!mounted) return;
        setPackages(packageRows);
        setOffers(offerRows);
        setParticipationPlans(planRows);
        setParticipationOffers(participationRows);
        setVaults(vaultSummary);
      })
      .catch(() => {
        if (mounted) {
          setPackages([]);
          setOffers([]);
          setParticipationPlans([]);
          setParticipationOffers([]);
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

  function startParticipation(plan: ParticipationPlan) {
    const offer = participationOffers.find((row) => row.plan_id === plan.id);
    setSelectedPlan(plan);
    setOfferResale(offer ? String(offer.resale_amount) : String(plan.price_usd));
    setOfferCommission(offer ? String(offer.commission_pct) : '0');
    setOfferCurrency(offer?.currency ?? plan.currency);
    setOfferActive(true);
    setOfferError('');
  }

  async function saveParticipationOffer(event: FormEvent) {
    event.preventDefault();
    if (!store || !selectedPlan) return;
    setOfferError('');
    setOfferSaving(true);
    try {
      await api.saveStoreParticipationOffer({
        store_id: store.id,
        plan_id: selectedPlan.id,
        resale_amount: Number(offerResale.replace(',', '.')),
        currency: offerCurrency,
        commission_pct: Number(offerCommission.replace(',', '.')),
        is_active: offerActive,
      });
      push('Oferta de participação guardada.', 'success');
      setSelectedPlan(null);
      await reload(store.id);
    } catch (err) {
      setOfferError(err instanceof Error ? err.message : 'Não foi possível guardar a oferta.');
    } finally {
      setOfferSaving(false);
    }
  }

  async function saveTiktok() {
    if (!store) return;
    setTiktokSaving(true);
    try {
      await api.storeSetTiktokChannel(store.id, tiktokUrl);
      setTiktokUrl(tiktokUrl.trim());
      push('Canal TikTok guardado.', 'success');
      await reload(store.id);
    } catch (err) {
      push(err instanceof Error ? err.message : 'Não foi possível guardar o canal TikTok.', 'error');
    } finally {
      setTiktokSaving(false);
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

      <div className="mt-8 grid gap-4 xl:grid-cols-2">
        <Card className="p-5 sm:p-6">
          <h2 className="text-lg font-semibold text-navy-900">Canal TikTok</h2>
          <p className="mt-1 text-sm text-slate-600">Obrigatório para vender participações e comunicar com os clientes.</p>
          <div className="mt-4 flex flex-col gap-3 sm:flex-row">
            <TextInput
              value={tiktokUrl || store.tiktok_url || ''}
              onChange={(event) => setTiktokUrl(event.target.value)}
              placeholder="https://www.tiktok.com/@a-sua-loja"
            />
            <Button onClick={saveTiktok} loading={tiktokSaving}>Guardar</Button>
          </div>
        </Card>

        <Card className="p-5 sm:p-6">
          <h2 className="text-lg font-semibold text-navy-900">Cofres da loja</h2>
          <p className="mt-1 text-sm text-slate-600">Declaração, clientes e lucro. Os saldos são calculados pelo sistema.</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {(['declaration', 'clients', 'profit'] as const).map((kind) => {
              const row = vaults?.vaults.find((item) => item.kind === kind);
              const label = kind === 'declaration' ? 'Declaração' : kind === 'clients' ? 'Clientes' : 'Lucro';
              return (
                <div key={kind} className="rounded-xl bg-slate-50 p-3">
                  <p className="text-[11px] uppercase tracking-wide text-slate-500">{label}</p>
                  <p className="mt-1 text-sm font-semibold text-navy-900">
                    {row ? formatMoney(row.balance, row.currency) : '—'}
                  </p>
                </div>
              );
            })}
          </div>
        </Card>
      </div>

      <Card className="mt-6 p-5 sm:p-6">
        <h2 className="text-lg font-semibold text-navy-900">Participações para clientes</h2>
        <p className="mt-1 text-sm text-slate-600">Venda planos do armazém aos clientes. O retorno-alvo é 2x e o pagamento é confirmado pela loja.</p>
        {participationPlans.length === 0 ? (
          <p className="mt-4 text-sm text-slate-600">O admin ainda não publicou planos de participação.</p>
        ) : (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {participationPlans.map((plan) => {
              const offer = participationOffers.find((row) => row.plan_id === plan.id);
              return (
                <div key={plan.id} className="rounded-xl border border-slate-200 p-4">
                  <p className="font-semibold text-navy-900">{plan.name}</p>
                  <p className="mt-1 text-xs text-slate-500">{formatMoney(plan.price_usd, 'USD')} · retorno-alvo {plan.return_multiplier ?? 2}x</p>
                  {offer && <p className="mt-2 text-xs font-semibold text-emerald-700">Revenda: {formatMoney(offer.resale_amount, offer.currency)}</p>}
                  <Button variant="secondary" size="sm" className="mt-3" onClick={() => startParticipation(plan)}>
                    <Pencil className="h-3.5 w-3.5" /> {offer ? 'Editar oferta' : 'Vender este plano'}
                  </Button>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <p className="mt-5 flex items-start gap-2 text-xs leading-relaxed text-slate-500">
        <Package className="mt-0.5 h-4 w-4 shrink-0" />
        O preço de revenda é definido pela loja. A comissão indica a parte da loja; o restante é liquidado à
        plataforma conforme o plano e a retenção configurada.
      </p>

      <Modal
        open={Boolean(selectedPlan)}
        onClose={() => setSelectedPlan(null)}
        title={selectedPlan ? `Vender ${selectedPlan.name}` : 'Vender participação'}
        footer={
          <>
            <Button variant="ghost" onClick={() => setSelectedPlan(null)}>Cancelar</Button>
            <Button type="submit" form="participation-offer-form" loading={offerSaving}>Guardar</Button>
          </>
        }
      >
        <form id="participation-offer-form" className="space-y-4" onSubmit={saveParticipationOffer}>
          {offerError && <p className="text-sm font-medium text-rose-700">{offerError}</p>}
          {selectedPlan && (
            <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-600">
              Preço do armazém: <strong>{formatMoney(selectedPlan.price_usd, 'USD')}</strong> · retorno-alvo <strong>{selectedPlan.return_multiplier ?? 2}x</strong>
            </p>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Preço de revenda" htmlFor="participation-offer-resale">
              <TextInput id="participation-offer-resale" type="number" min="0.01" step="0.01" value={offerResale} onChange={(event) => setOfferResale(event.target.value)} />
            </Field>
            <Field label="Moeda" htmlFor="participation-offer-currency">
              <Select id="participation-offer-currency" value={offerCurrency} onChange={(event) => setOfferCurrency(event.target.value)}>
                {CURRENCIES.map((item) => <option key={item} value={item}>{item}</option>)}
              </Select>
            </Field>
          </div>
          <Field label="Comissão da loja (%)" htmlFor="participation-offer-commission">
            <TextInput id="participation-offer-commission" type="number" min="0" max="100" step="0.01" value={offerCommission} onChange={(event) => setOfferCommission(event.target.value)} />
          </Field>
          <label className="flex items-center gap-2 text-sm text-slate-600">
            <input type="checkbox" checked={offerActive} onChange={(event) => setOfferActive(event.target.checked)} />
            Oferta ativa
          </label>
        </form>
      </Modal>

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
