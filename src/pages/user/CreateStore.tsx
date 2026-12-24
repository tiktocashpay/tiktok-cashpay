import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Landmark, Store as StoreIcon } from 'lucide-react';
import type { CommunityType, PublicPlatformTerms, Store, StoreCouponValidation, SubscriptionPlan } from '../../types';
import { api } from '../../lib/api';
import { COUNTRY_OPTIONS, DEFAULT_COUNTRY } from '../../lib/config';
import { STORE_STATUS } from '../../lib/format';
import { usePricing } from '../../lib/pricing';
import { validateCommunityInput, validateStoreInput, type FieldErrors } from '../../lib/validation';
import { useToast } from '../../lib/toast';
import { useAuth } from '../../lib/auth';
import { useI18n } from '../../lib/i18n';
import { useFormExamples } from '../../lib/formExamples';
import { countryName } from '../../lib/countries';
import { Shell } from '../../components/Shell';
import { Alert, Badge, Button, Card, Field, Select, Spinner, TextArea, TextInput } from '../../components/ui';

export function CreateStore() {
  const navigate = useNavigate();
  const { push } = useToast();
  const { refresh } = useAuth();
  const { lang } = useI18n();
  const { format: formatLocalPrice, currency } = usePricing();
  const [stores, setStores] = useState<Store[] | null>(null);
  const [plans, setPlans] = useState<SubscriptionPlan[] | null>(null);
  const [terms, setTerms] = useState<PublicPlatformTerms | null>(null);
  const [planCode, setPlanCode] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [country, setCountry] = useState(DEFAULT_COUNTRY);
  const [hasBanks, setHasBanks] = useState(false);
  const [couponCode, setCouponCode] = useState('');
  const [coupon, setCoupon] = useState<StoreCouponValidation | null>(null);
  const [couponLoading, setCouponLoading] = useState(false);
  const [communityType, setCommunityType] = useState<CommunityType>('whatsapp');
  const [communityUrl, setCommunityUrl] = useState('');
  const [communityName, setCommunityName] = useState('');
  const [communityMembers, setCommunityMembers] = useState('');
  const [communityAuthorized, setCommunityAuthorized] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const examples = useFormExamples(country);

  useEffect(() => {
    api.myStores().then(setStores).catch(() => setStores([]));
  }, []);

  useEffect(() => {
    let active = true;
    api
      .plans()
      .then((rows) => {
        if (!active) return;
        setPlans(rows);
        setPlanCode(rows.find((row) => row.is_featured)?.code ?? rows[0]?.code ?? '');
      })
      .catch(() => {
        if (active) setPlans([]);
      });
    api
      .publicPlatformTerms()
      .then((row) => {
        if (active) setTerms(row);
      })
      .catch(() => {
        if (active) setTerms(null);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    api
      .joinBankAvailability(country, currency)
      .then((available) => {
        if (active) setHasBanks(available);
      })
      .catch(() => setHasBanks(false));
    return () => {
      active = false;
    };
  }, [country, currency]);

  const communityRequired = terms?.community_required ?? false;
  const communityMinMembers = terms?.community_min_members ?? 100;
  const couponApplied = coupon?.valid === true && coupon.code === couponCode.trim().toUpperCase();

  async function checkCoupon() {
    if (!couponCode.trim()) {
      setCoupon(null);
      return null;
    }
    setCouponLoading(true);
    try {
      const result = await api.validateStoreCoupon(couponCode);
      setCoupon(result);
      return result;
    } catch (err) {
      const result = { valid: false, reason: err instanceof Error ? err.message : 'Cupão inválido.' };
      setCoupon(result);
      return result;
    } finally {
      setCouponLoading(false);
    }
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError('');
    let activeCoupon = couponApplied ? coupon : null;
    if (couponCode.trim() && !activeCoupon) {
      activeCoupon = await checkCoupon();
      if (!activeCoupon?.valid) {
        setError(activeCoupon?.reason ?? 'Cupão inválido ou indisponível.');
        return;
      }
    }
    const communityErrors = validateCommunityInput({
      type: communityType,
      url: communityUrl,
      name: communityName,
      members: Number(communityMembers) || 0,
      authorized: communityAuthorized,
      required: communityRequired,
      minMembers: communityMinMembers,
    });
    const found = { ...validateStoreInput({ name, description, country }), ...communityErrors };
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    if (!planCode) {
      setError('Escolha um plano de assinatura.');
      return;
    }
    if (!activeCoupon && !hasBanks) {
      setError(
        `Ainda não há conta bancária ativa para ${country} em ${currency}. A assinatura fica indisponível até a equipa configurar os dados.`,
      );
      return;
    }
    setLoading(true);
    try {
      await api.requestStore({
        name,
        description,
        country,
        plan_code: planCode,
        coupon_code: activeCoupon?.code ?? null,
        community_type: communityRequired || communityUrl.trim() ? communityType : null,
        community_url: communityUrl.trim() || null,
        community_name: communityName.trim() || null,
        community_members: Number(communityMembers) || 0,
        community_authorized: communityAuthorized,
      });
      await refresh();
      push(
        activeCoupon
          ? 'Loja criada com plano isento pelo cupão.'
          : 'Pedido de loja criado. Envie o comprovativo da assinatura.',
        'success',
      );
      navigate('/app/assinatura');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível criar a loja.');
    } finally {
      setLoading(false);
    }
  }

  if (stores === null || plans === null) {
    return (
      <Shell>
        <Spinner />
      </Shell>
    );
  }

  const selectedPlan = plans.find((plan) => plan.code === planCode) ?? null;
  const canSubmit = Boolean(selectedPlan) && (couponApplied || hasBanks);
  const openStores = stores.filter((store) => store.status !== 'closed');
  const maxStores = selectedPlan?.max_stores ?? 1;

  if (openStores.length >= maxStores) {
    const existing = openStores[0];
    return (
      <Shell>
        <h1 className="text-2xl font-bold text-navy-900">Criar loja</h1>
        <Card className="mt-6 p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm text-slate-600">
                Já atingiu o limite de lojas do plano selecionado ({openStores.length} de {maxStores}).
              </p>
              <p className="mt-1 text-lg font-bold text-navy-900">{existing.name}</p>
              <p className="mt-1 text-sm text-slate-500">
                Estado: <Badge label={STORE_STATUS[existing.status].label} tone={STORE_STATUS[existing.status].tone} />
              </p>
            </div>
            <div className="flex gap-2">
              <Link to="/app/assinatura">
                <Button variant="secondary">Ver assinatura</Button>
              </Link>
              {existing.status === 'active' && (
                <Link to="/app/loja">
                  <Button>
                    Painel da loja <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
              )}
            </div>
          </div>
        </Card>
      </Shell>
    );
  }

  return (
    <Shell>
      <h1 className="text-2xl font-bold text-navy-900">Criar loja</h1>
      <p className="mt-1 text-sm text-slate-600">
        {couponApplied
          ? 'Cupão validado. Preencha os dados da loja para ativar o plano sem pagamento.'
          : hasBanks
            ? 'Escolha o plano, preencha os dados da loja e envie o comprovativo da assinatura no passo seguinte.'
            : 'A assinatura está temporariamente indisponível até a equipa configurar uma conta bancária para o país escolhido.'}
      </p>

      {openStores.length > 0 && (
        <Alert tone="info">
          Já tem {openStores.length} loja(s) em processo. O plano selecionado permite até {maxStores}.
        </Alert>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <Card className="p-5 sm:p-6">
          <form className="space-y-4" onSubmit={onSubmit}>
            {error && <Alert tone="danger">{error}</Alert>}
            {!hasBanks && !couponApplied && (
              <Alert tone="warning">
                Ainda não há conta bancária ativa para {country}. Pode preparar os dados, mas o pedido só pode ser
                submetido depois de a equipa configurar a conta ou validar um cupão.
              </Alert>
            )}
            <Field label="Nome da loja" error={errors.name} htmlFor="store-name" hint="Será o endereço público da loja.">
              <TextInput
                id="store-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder={examples.storeName}
                maxLength={60}
              />
            </Field>
            <Field
              label="Descrição"
              error={errors.description}
              htmlFor="store-description"
              hint="Explique o que a loja vende e a quem se dirige (mínimo 20 caracteres)."
            >
              <TextArea
                id="store-description"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder={examples.storeDescription}
              />
            </Field>
            <Field label="País" error={errors.country} htmlFor="store-country">
              <Select id="store-country" value={country} onChange={(event) => setCountry(event.target.value)}>
                {COUNTRY_OPTIONS.map((item) => (
                  <option key={item.code} value={item.name}>
                    {countryName(item.code, lang)}
                  </option>
                ))}
              </Select>
            </Field>

            <Field
              label="Cupão de isenção (opcional)"
              htmlFor="store-coupon"
              hint="Se recebeu um código da equipa, valide-o para criar a loja sem pagamento."
            >
              <div className="flex flex-col gap-2 sm:flex-row">
                <TextInput
                  id="store-coupon"
                  value={couponCode}
                  onChange={(event) => {
                    setCouponCode(event.target.value.toUpperCase());
                    setCoupon(null);
                  }}
                  placeholder={examples.coupon}
                  autoCapitalize="characters"
                />
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => void checkCoupon()}
                  loading={couponLoading}
                  disabled={!couponCode.trim()}
                >
                  Validar cupão
                </Button>
              </div>
            </Field>
            {coupon &&
              (coupon.valid ? (
                <Alert tone="success">
                  <p className="font-semibold">Cupão válido: {coupon.code}</p>
                  <p className="mt-1">
                    {coupon.description || 'Isenção total do plano de assinatura.'}
                    {coupon.remaining != null ? ` Restam ${coupon.remaining} utilizações.` : ''}
                  </p>
                </Alert>
              ) : (
                <Alert tone="danger">{coupon.reason ?? 'Cupão inválido ou indisponível.'}</Alert>
              ))}

            <div className="rounded-xl border border-line bg-slate-50/60 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-navy-900">Comunidade</p>
                  <p className="mt-1 text-xs text-slate-500">
                    {communityRequired
                      ? `A plataforma exige uma comunidade com pelo menos ${communityMinMembers} membros.`
                      : 'Opcional. Se indicar uma comunidade, ela é verificada antes da ativação.'}
                  </p>
                </div>
                <Badge
                  label={communityRequired ? 'Obrigatória' : 'Opcional'}
                  tone={communityRequired ? 'warning' : 'neutral'}
                />
              </div>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <Field label="Tipo" error={errors.community_type} htmlFor="community-type">
                  <Select
                    id="community-type"
                    value={communityType}
                    onChange={(event) => setCommunityType(event.target.value as CommunityType)}
                  >
                    <option value="whatsapp">WhatsApp</option>
                    <option value="telegram">Telegram</option>
                  </Select>
                </Field>
                <Field label="Nome da comunidade" error={errors.community_name} htmlFor="community-name">
                  <TextInput
                    id="community-name"
                    value={communityName}
                    onChange={(event) => setCommunityName(event.target.value)}
                    placeholder={examples.communityName}
                  />
                </Field>
                <Field
                  label="Link de convite"
                  error={errors.community_url}
                  htmlFor="community-url"
                  hint={communityType === 'whatsapp' ? 'Use chat.whatsapp.com/… ou whatsapp.com/channel/…' : 'Use t.me/…'}
                >
                  <TextInput
                    id="community-url"
                    value={communityUrl}
                    onChange={(event) => setCommunityUrl(event.target.value)}
                    placeholder={communityType === 'whatsapp' ? examples.communityUrl : 'https://t.me/…'}
                  />
                </Field>
                <Field
                  label="Membros"
                  error={errors.community_members}
                  htmlFor="community-members"
                  hint={communityRequired ? `Mínimo: ${communityMinMembers}.` : 'Número aproximado declarado.'}
                >
                  <TextInput
                    id="community-members"
                    type="number"
                    min={1}
                    value={communityMembers}
                    onChange={(event) => setCommunityMembers(event.target.value)}
                    placeholder="0"
                  />
                </Field>
              </div>
              <label className="mt-3 flex items-start gap-2 text-xs text-slate-600">
                <input
                  type="checkbox"
                  checked={communityAuthorized}
                  onChange={(event) => setCommunityAuthorized(event.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300"
                />
                <span>Confirmo que tenho autorização para divulgar esta comunidade na plataforma.</span>
              </label>
              {errors.community_authorized && (
                <p className="mt-1 text-xs font-medium text-rose-700">{errors.community_authorized}</p>
              )}
            </div>

            <Field label="Plano de assinatura" htmlFor="store-plan">
              {plans.length === 0 ? (
                <Alert tone="warning">Ainda não há planos ativos. A equipa tem de publicar um plano antes da adesão.</Alert>
              ) : (
                <div id="store-plan" role="radiogroup" aria-label="Plano de assinatura" className="grid gap-3 sm:grid-cols-2">
                  {plans.map((plan) => {
                    const selected = plan.code === planCode;
                    return (
                      <label
                        key={plan.code}
                        className={`cursor-pointer rounded-xl border p-4 transition ${
                          selected
                            ? 'border-navy-900 bg-navy-50 ring-2 ring-navy-900/10'
                            : 'border-line bg-white hover:border-slate-300'
                        }`}
                      >
                        <input
                          type="radio"
                          name="plan"
                          value={plan.code}
                          checked={selected}
                          onChange={() => setPlanCode(plan.code)}
                          className="sr-only"
                        />
                        <span className="flex items-start justify-between gap-2">
                          <span className="font-semibold text-navy-900">{plan.name}</span>
                          {plan.is_featured && <Badge label="Recomendado" tone="success" />}
                        </span>
                        <span className="mt-2 block text-2xl font-extrabold text-navy-900">{formatLocalPrice(plan.price_usd)}</span>
                        <span className="mt-1 block text-xs text-slate-500">
                          {plan.period_months} meses · {plan.ad_limit} anúncios · {plan.daily_start_cap} inícios/dia
                        </span>
                        {plan.features.length > 0 && (
                          <span className="mt-2 block space-y-1 text-xs text-slate-600">
                            {plan.features.slice(0, 3).map((feature) => (
                              <span key={feature} className="block">• {feature}</span>
                            ))}
                          </span>
                        )}
                      </label>
                    );
                  })}
                </div>
              )}
            </Field>

            <Button type="submit" loading={loading} disabled={!canSubmit} className="w-full sm:w-auto">
              <StoreIcon className="h-4 w-4" /> {couponApplied ? 'Criar loja com cupão' : 'Submeter pedido de loja'}
            </Button>
          </form>
        </Card>

        <div className="space-y-4">
          <Card className="p-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Plano selecionado</p>
            {selectedPlan ? (
              <>
                <p className={`mt-2 text-3xl font-extrabold ${couponApplied ? 'text-emerald-700' : 'text-navy-900'}`}>
                  {couponApplied ? 'Isento' : formatLocalPrice(selectedPlan.price_usd)}
                </p>
                {couponApplied && (
                  <p className="mt-1 text-sm text-slate-400 line-through">{formatLocalPrice(selectedPlan.price_usd)}</p>
                )}
                <p className="mt-1 text-sm font-semibold text-navy-900">{selectedPlan.name}</p>
                <p className="mt-1 text-xs text-slate-500">
                  {selectedPlan.period_months} meses · {selectedPlan.ad_limit} anúncios ativos ·{' '}
                  {selectedPlan.daily_start_cap} inícios/dia
                </p>
                <p className="mt-1 text-xs text-slate-500">Preço apresentado em {currency}.</p>
                <p className="mt-3 text-xs text-slate-500">
                  {couponApplied
                    ? 'O cupão isenta a assinatura. A loja fica ativa assim que a comunidade (se exigida) for aprovada.'
                    : communityRequired
                      ? 'A loja é ativada após confirmação do pagamento e aprovação da comunidade.'
                      : 'A loja só é ativada após confirmação do pagamento.'}
                </p>
                <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-emerald-800">
                    Potencial de rentabilidade
                  </p>
                  <p className="mt-1 text-sm font-semibold text-emerald-950">
                    Até {(selectedPlan.ad_limit * selectedPlan.daily_start_cap * 30).toLocaleString('pt-PT')} inícios
                    de visualização por mês.
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-emerald-900">
                    Mais capacidade de distribuição significa mais oportunidades de vender pacotes de anúncios.
                    O resultado depende da procura real e do desempenho da loja.
                  </p>
                </div>
              </>
            ) : (
              <p className="mt-2 text-sm text-slate-500">Escolha um plano para continuar.</p>
            )}
          </Card>
          <Card className="p-5">
            <p className="flex items-center gap-2 text-sm font-semibold text-navy-900">
              <Landmark className="h-4 w-4" /> {couponApplied ? 'Cupão aplicado' : 'Pagamento por transferência'}
            </p>
            {couponApplied ? (
              <>
                <p className="mt-2 text-sm text-slate-500">
                  O cupão <strong className="text-navy-900">{coupon?.code}</strong> isenta a assinatura deste plano.
                  Não é necessário enviar comprovativo.
                </p>
                <p className="mt-3 text-xs text-slate-500">
                  A loja fica ativa após a criação, ou após a aprovação da comunidade quando a plataforma a exige.
                </p>
              </>
            ) : (
              <>
                <p className="mt-2 text-sm text-slate-500">
                  A conta de destino da plataforma é atribuída ao seu pedido depois de submeter os dados da loja. No passo seguinte
                  encontra o IBAN e a referência para a transferência.
                </p>
                <p className="mt-3 text-xs text-slate-500">
                  O valor e o período dependem do plano escolhido. A loja é ativada depois da confirmação do pagamento.
                </p>
              </>
            )}
          </Card>
        </div>
      </div>
    </Shell>
  );
}
