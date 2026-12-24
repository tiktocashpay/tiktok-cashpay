import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, BadgeCheck, FileUp, Landmark } from 'lucide-react';
import type { Ad, AdPackage, PackageCooldown, PayoutAccount, PublicPlatformTerms, Store, StorePackageOffer } from '../types';
import { api } from '../lib/api';
import { formatDate, formatMoney } from '../lib/format';
import { usePricing } from '../lib/pricing';
import { PROOF_ACCEPT, validateProofFile } from '../lib/validation';
import { useToast } from '../lib/toast';
import { useFormExamples } from '../lib/formExamples';
import { Shell } from '../components/Shell';
import { BackButton } from '../components/BackButton';
import { AppOnlyGate } from '../components/AppOnlyGate';
import { isAppRuntime } from '../lib/runtime';
import { Alert, Badge, Button, Card, EmptyState, Field, Select, Spinner, TextInput } from '../components/ui';

export function BuyPackage() {
  const { slug = '', packageId = '' } = useParams();
  const { format: formatLocalPrice } = usePricing();
  const navigate = useNavigate();
  const { push } = useToast();
  const [store, setStore] = useState<Store | null>(null);
  const examples = useFormExamples(store?.country);
  const [pack, setPack] = useState<AdPackage | null>(null);
  const [offer, setOffer] = useState<StorePackageOffer | null>(null);
  const [account, setAccount] = useState<PayoutAccount | null>(null);
  const [cooldowns, setCooldowns] = useState<PackageCooldown[]>([]);
  const [terms, setTerms] = useState<PublicPlatformTerms | null>(null);
  const [ads, setAds] = useState<Ad[]>([]);
  const [adId, setAdId] = useState('');
  const [loading, setLoading] = useState(true);
  const [reference, setReference] = useState('');
  const [paidOn, setPaidOn] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .getStoreBySlug(slug)
      .then(async (row) => {
        if (!active) return;
        setStore(row);
        if (!row) return;
        const [packageRows, offerRows, accountRow, adRows, cooldownRows, termRow, companyRow] = await Promise.all([
          api.packages(),
          api.storePackageOffers(row.id),
          api.storePaymentAccount(row.id),
          api.myAds(),
          api.myPackageCooldowns().catch(() => []),
          api.publicPlatformTerms().catch(() => null),
          api.companyPaymentAccount(row.country).catch(() => null),
        ]);
        if (!active) return;
        setPack(packageRows.find((item) => item.id === packageId) ?? null);
        setOffer(offerRows.find((item) => item.package_id === packageId && item.is_active) ?? null);
        setAccount(termRow?.company_model_enabled === false ? accountRow : companyRow);
        setCooldowns(cooldownRows);
        setTerms(termRow);
        setAds(adRows);
        setAdId(adRows.find((item) => item.status === 'active')?.id ?? '');
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Não foi possível carregar o pacote.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug, packageId]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!store || !pack || !offer) return;
    if (cooldowns.some((row) => row.package_id === pack.id)) {
      setError('Já utilizou este pacote nos últimos 30 dias. Escolha outro pacote.');
      return;
    }
    const selectedAd = ads.find((ad) => ad.id === adId && ad.status === 'active');
    if (!selectedAd) {
      setError('Escolha um anúncio ativo para promover.');
      return;
    }
    setError('');
    if (reference.trim().length < 4) {
      setError('Indique a referência da transferência.');
      return;
    }
    if (!paidOn || paidOn > new Date().toISOString().slice(0, 10)) {
      setError('Indique uma data de transferência válida.');
      return;
    }
    if (!file) {
      setError('Anexe o comprovativo.');
      return;
    }
    const fileError = validateProofFile(file);
    if (fileError) {
      setError(fileError);
      return;
    }
    setSaving(true);
    try {
      await api.purchasePackage({
        store_id: store.id,
        package_id: pack.id,
        reference: reference.trim(),
        paid_on: paidOn,
        proof_name: file.name,
        proof_file: file,
        ad_id: selectedAd.id,
      });
      push('Compra registada. A loja vai validar o comprovativo.', 'success');
      navigate('/app/compras');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível registar a compra.');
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

  if (!store || !pack || !offer) {
    return (
      <Shell>
        <EmptyState
          title="Pacote indisponível"
          description="Esta oferta já não está disponível. Volte à loja para escolher outro pacote."
          action={
            <BackButton
              fallback={store ? `/loja/${store.slug}` : '/lojas'}
              variant="secondary"
            />
          }
        />
      </Shell>
    );
  }

  const cooldown = cooldowns.find((row) => row.package_id === pack.id);
  const activeAds = ads.filter((ad) => ad.status === 'active');

  return (
    <Shell>
      <Link to={`/loja/${store.slug}`} className="inline-flex items-center gap-1 text-sm font-medium text-slate-600 hover:text-navy-900">
        <ArrowLeft className="h-4 w-4" /> {store.name}
      </Link>

      {cooldown && (
        <div className="mt-4">
          <Alert tone="warning">
            <strong>Este pacote já foi utilizado.</strong> Cada pacote de anúncios só pode ser usado uma vez a
            cada 30 dias. Pode voltar a comprar este pacote a partir de {formatDate(cooldown.available_at)}.
          </Alert>
        </div>
      )}

      <div className="mt-4 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Card className="p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Comprar pacote</p>
              <h1 className="mt-1 text-2xl font-bold text-navy-900">{pack.name}</h1>
              <p className="mt-1 text-sm text-slate-600">{pack.description || 'Pacote de anúncios.'}</p>
            </div>
            <Badge label={pack.code} tone="info" />
          </div>

          <dl className="mt-5 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
            <div>
              <dt className="text-slate-500">Preço</dt>
              <dd className="mt-1 font-bold text-navy-900">{formatMoney(offer.resale_amount, offer.currency)}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Duração</dt>
              <dd className="mt-1 font-semibold text-navy-900">{pack.duration_days} dias</dd>
            </div>
            <div>
              <dt className="text-slate-500">Visualizações</dt>
              <dd className="mt-1 font-semibold text-navy-900">{pack.total_views || '—'}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Recompensa / conclusão</dt>
              <dd className="mt-1 font-semibold text-navy-900">{formatLocalPrice(terms?.reward_per_complete_usd ?? pack.reward_per_view_usd)}</dd>
            </div>
          </dl>

          <Alert tone="warning" compact className="mt-4">
            Regra TikTok CashPay: o mesmo pacote de anúncios só pode ser utilizado uma vez a cada 30 dias, em qualquer loja.
            Se já o usou, escolha outro pacote.
          </Alert>

          {!isAppRuntime ? (
            <div className="mt-6">
              <AppOnlyGate
                title="Pagamentos apenas na app"
                text="Pode comparar o pacote no site. Para transferir, enviar o comprovativo e ativar as visualizações, use a app TikTok CashPay instalada."
              />
            </div>
          ) : (
          <>
          <div className="mt-6 rounded-xl border border-line bg-slate-50 p-4">
            <p className="flex items-center gap-2 text-sm font-semibold text-navy-900">
              <Landmark className="h-4 w-4" /> Dados para transferência
            </p>
            {account ? (
              <div className="mt-3 grid gap-2 text-sm text-slate-700">
                <p><span className="text-slate-500">Banco:</span> <strong>{account.bank_name}</strong></p>
                <p><span className="text-slate-500">Titular:</span> {account.account_holder}</p>
                <p className="break-all"><span className="text-slate-500">Conta:</span> {account.account_number}</p>
                <p className="text-xs text-slate-500">Depois de transferir, preencha a referência e anexe o comprovativo.</p>
              </div>
            ) : (
              <p className="mt-2 text-sm text-[#be123c]">
                {terms?.company_model_enabled === false ? 'A loja' : 'A plataforma'} ainda não tem uma conta de
                recebimento ativa. A compra fica indisponível até a conta ser configurada.
              </p>
            )}
          </div>

          <form className="mt-6 space-y-4" onSubmit={onSubmit}>
            {error && <Alert tone="danger">{error}</Alert>}
            {activeAds.length > 0 ? (
              <Field label="Anúncio a promover" htmlFor="purchase-ad" hint="As visualizações do pacote são descontadas quando este anúncio é exibido.">
                <Select id="purchase-ad" value={adId} onChange={(event) => setAdId(event.target.value)}>
                  {activeAds.map((ad) => (
                    <option key={ad.id} value={ad.id}>
                      {ad.title}
                    </option>
                  ))}
                </Select>
              </Field>
            ) : (
              <Alert tone="warning">
                Não tem anúncios ativos. Crie ou ative um anúncio antes de comprar um pacote de visualizações.
              </Alert>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Referência da transferência" htmlFor="purchase-reference">
                <TextInput
                  id="purchase-reference"
                  value={reference}
                  onChange={(event) => setReference(event.target.value.toUpperCase())}
                  placeholder={examples.reference}
                  autoCapitalize="characters"
                />
              </Field>
              <Field label="Data da transferência" htmlFor="purchase-date">
                <TextInput
                  id="purchase-date"
                  type="date"
                  value={paidOn}
                  max={new Date().toISOString().slice(0, 10)}
                  onChange={(event) => setPaidOn(event.target.value)}
                />
              </Field>
            </div>
            <Field label="Comprovativo" htmlFor="purchase-proof" hint="PDF, JPG ou PNG até 5 MB.">
              <input
                id="purchase-proof"
                type="file"
                accept={PROOF_ACCEPT}
                onChange={(event) => setFile(event.target.files?.[0] ?? null)}
                className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-md file:border-0 file:bg-navy-900 file:px-3 file:py-2 file:text-sm file:font-medium file:text-white"
              />
            </Field>
            <Button
              type="submit"
              loading={saving}
              disabled={!account || Boolean(cooldown) || activeAds.length === 0 || !adId}
              className="w-full sm:w-auto"
            >
              <FileUp className="h-4 w-4" /> {cooldown ? 'Pacote já utilizado' : 'Registar compra'}
            </Button>
          </form>
          </>
          )}
        </Card>

        <div className="space-y-4">
          <Card className="p-5">
            <p className="flex items-center gap-2 text-sm font-semibold text-navy-900">
              <BadgeCheck className="h-4 w-4 text-emerald-600" /> Loja verificada
            </p>
            <p className="mt-3 font-semibold text-navy-900">{store.name}</p>
            <p className="mt-1 text-sm text-slate-600">{store.country}</p>
            <Link to={`/loja/${store.slug}`} className="mt-4 inline-block text-sm font-semibold text-navy-800 underline">
              Ver loja
            </Link>
          </Card>
          <Card className="p-5">
            <p className="text-sm font-semibold text-navy-900">Como funciona</p>
            <ol className="mt-3 space-y-2 text-sm text-slate-600">
              <li>1. Transfere o valor para a conta da loja.</li>
              <li>2. Regista a referência e o comprovativo.</li>
              <li>3. A loja valida o pagamento.</li>
              <li>4. As visualizações ficam ativas na sua conta.</li>
            </ol>
          </Card>
        </div>
      </div>
    </Shell>
  );
}
