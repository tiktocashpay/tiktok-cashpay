import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Landmark, Store as StoreIcon } from 'lucide-react';
import type { Store, SubscriptionPlan } from '../../types';
import { api } from '../../lib/api';
import { COUNTRY_OPTIONS, DEFAULT_COUNTRY } from '../../lib/config';
import { STORE_STATUS } from '../../lib/format';
import { usePricing } from '../../lib/pricing';
import { validateStoreInput, type FieldErrors } from '../../lib/validation';
import { useToast } from '../../lib/toast';
import { useAuth } from '../../lib/auth';
import { Shell } from '../../components/Shell';
import { Alert, Badge, Button, Card, Field, Select, Spinner, TextArea, TextInput } from '../../components/ui';

export function CreateStore() {
  const navigate = useNavigate();
  const { push } = useToast();
  const { refresh } = useAuth();
  const { format: formatLocalPrice, currency } = usePricing();
  const [stores, setStores] = useState<Store[] | null>(null);
  const [plans, setPlans] = useState<SubscriptionPlan[] | null>(null);
  const [planCode, setPlanCode] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [country, setCountry] = useState(DEFAULT_COUNTRY);
  const [hasBanks, setHasBanks] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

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

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!hasBanks) {
      setError(`Ainda não há conta bancária ativa para ${country} em ${currency}. A assinatura fica indisponível até a equipa configurar os dados.`);
      return;
    }
    const found = validateStoreInput({ name, description, country });
    setErrors(found);
    setError('');
    if (Object.keys(found).length > 0) return;
    if (!planCode) {
      setError('Escolha um plano de assinatura.');
      return;
    }
    setLoading(true);
    try {
      await api.requestStore({ name, description, country, plan_code: planCode });
      await refresh();
      push('Pedido de loja criado. Envie o comprovativo da assinatura.', 'success');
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
  const existing = stores.find((store) => store.status !== 'closed');

  if (existing) {
    return (
      <Shell>
        <h1 className="text-2xl font-bold text-navy-900">Criar loja</h1>
        <Card className="mt-6 p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm text-slate-600">Já tem uma loja em processo.</p>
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
        {hasBanks
          ? 'Escolha o plano, preencha os dados da loja e envie o comprovativo da assinatura no passo seguinte.'
          : 'A assinatura está temporariamente indisponível até a equipa configurar uma conta bancária para o país escolhido.'}
      </p>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <Card className="p-5 sm:p-6">
          <form className="space-y-4" onSubmit={onSubmit}>
            {error && <Alert tone="danger">{error}</Alert>}
            {!hasBanks && (
              <Alert tone="warning">
                Ainda não há conta bancária ativa para {country}. Pode preparar os dados, mas o pedido só pode ser
                submetido depois de a equipa configurar a conta.
              </Alert>
            )}
            <Field label="Nome da loja" error={errors.name} htmlFor="store-name" hint="Será o endereço público da loja.">
              <TextInput
                id="store-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Nome público da loja"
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
                placeholder="Loja de publicidade focada em comércio e serviços em Londres…"
              />
            </Field>
            <Field label="País" error={errors.country} htmlFor="store-country">
              <Select id="store-country" value={country} onChange={(event) => setCountry(event.target.value)}>
                {COUNTRY_OPTIONS.map((item) => (
                  <option key={item.code} value={item.name}>
                    {item.name}
                  </option>
                ))}
              </Select>
            </Field>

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

            <Button type="submit" loading={loading} disabled={!hasBanks || !selectedPlan} className="w-full sm:w-auto">
              <StoreIcon className="h-4 w-4" /> Submeter pedido de loja
            </Button>
          </form>
        </Card>

        <div className="space-y-4">
          <Card className="p-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Plano selecionado</p>
            {selectedPlan ? (
              <>
                <p className="mt-2 text-3xl font-extrabold text-navy-900">{formatLocalPrice(selectedPlan.price_usd)}</p>
                <p className="mt-1 text-sm font-semibold text-navy-900">{selectedPlan.name}</p>
                <p className="mt-1 text-xs text-slate-500">
                  {selectedPlan.period_months} meses · {selectedPlan.ad_limit} anúncios ativos ·{' '}
                  {selectedPlan.daily_start_cap} inícios/dia
                </p>
                <p className="mt-1 text-xs text-slate-500">Preço apresentado em {currency}.</p>
                <p className="mt-3 text-xs text-slate-500">
                  A loja só é ativada após confirmação do pagamento.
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
              <Landmark className="h-4 w-4" /> Pagamento por transferência
            </p>
            <p className="mt-2 text-sm text-slate-500">
              A conta de destino é atribuída ao seu pedido depois de submeter os dados da loja. No passo seguinte
              encontra o IBAN e a referência para a transferência.
            </p>
            <p className="mt-3 text-xs text-slate-500">
              O valor e o período dependem do plano escolhido. A loja é ativada depois da confirmação do pagamento.
            </p>
          </Card>
        </div>
      </div>
    </Shell>
  );
}
