import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Landmark, Store as StoreIcon } from 'lucide-react';
import type { PlatformBankAccount, Store } from '../../types';
import { api } from '../../lib/api';
import { COUNTRIES, JOIN_FEE_USD } from '../../lib/config';
import { STORE_STATUS, formatUsd } from '../../lib/format';
import { validateStoreInput, type FieldErrors } from '../../lib/validation';
import { useToast } from '../../lib/toast';
import { Shell } from '../../components/Shell';
import { Alert, Badge, Button, Card, Field, Select, Spinner, TextArea, TextInput } from '../../components/ui';

export function CreateStore() {
  const navigate = useNavigate();
  const { push } = useToast();
  const [stores, setStores] = useState<Store[] | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [country, setCountry] = useState('Angola');
  const [banks, setBanks] = useState<PlatformBankAccount[]>([]);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    api.myStores().then(setStores).catch(() => setStores([]));
  }, []);

  useEffect(() => {
    let active = true;
    api
      .platformBankAccounts(country)
      .then((rows) => {
        if (active) setBanks(rows);
      })
      .catch(() => setBanks([]));
    return () => {
      active = false;
    };
  }, [country]);

  const hasBanks = banks.length > 0;

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!hasBanks) {
      setError(`Ainda não há conta bancária ativa para ${country}. A adesão fica indisponível até a equipa configurar os dados.`);
      return;
    }
    const found = validateStoreInput({ name, description, country });
    setErrors(found);
    setError('');
    if (Object.keys(found).length > 0) return;
    setLoading(true);
    try {
      await api.requestStore({ name, description, country });
      push('Pedido de loja criado. Envie o comprovativo da adesão.', 'success');
      navigate('/app/adesao');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível criar a loja.');
    } finally {
      setLoading(false);
    }
  }

  if (stores === null) {
    return (
      <Shell>
        <Spinner />
      </Shell>
    );
  }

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
              <Link to="/app/adesao">
                <Button variant="secondary">Ver adesão</Button>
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
          ? `Preencha os dados. Depois recebe os dados bancários e envia o comprovativo da adesão de ${formatUsd(JOIN_FEE_USD)}.`
          : 'A adesão está temporariamente indisponível até a equipa configurar uma conta bancária para o país escolhido.'}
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
                placeholder="Loja de publicidade focada em comércio e serviços em Luanda…"
              />
            </Field>
            <Field label="País" error={errors.country} htmlFor="store-country">
              <Select id="store-country" value={country} onChange={(event) => setCountry(event.target.value)}>
                {COUNTRIES.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </Select>
            </Field>
            <Button type="submit" loading={loading} disabled={!hasBanks}>
              <StoreIcon className="h-4 w-4" /> Submeter pedido de loja
            </Button>
          </form>
        </Card>

        <div className="space-y-4">
          <Card className="p-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Taxa de adesão</p>
            <p className="mt-2 text-3xl font-extrabold text-navy-900">{formatUsd(JOIN_FEE_USD)}</p>
            <p className="mt-1 text-xs text-slate-500">
              Taxa única de 25 USD. A loja só é ativada após confirmação do pagamento e aprovação.
            </p>
          </Card>
          <Card className="p-5">
            <p className="flex items-center gap-2 text-sm font-semibold text-navy-900">
              <Landmark className="h-4 w-4" /> Contas para {country}
            </p>
            {banks.length === 0 ? (
              <p className="mt-2 text-sm text-slate-500">
                Ainda não há conta ativa para este país. A equipa tem de configurar os dados bancários antes de a
                adesão poder ser submetida.
              </p>
            ) : (
              <ul className="mt-3 space-y-3 text-sm">
                {banks.map((bank) => (
                  <li key={bank.id} className="rounded-lg border border-slate-200 p-3">
                    <p className="font-medium text-navy-900">
                      {bank.bank_name} · {bank.currency}
                    </p>
                    <p className="text-xs text-slate-600">{bank.account_holder}</p>
                    <p className="mt-1 font-mono text-xs text-slate-700">{bank.account_number}</p>
                  </li>
                ))}
              </ul>
            )}
            {hasBanks && (
              <p className="mt-3 text-xs text-slate-500">
                Confirme os dados no passo do comprovativo antes de transferir.
              </p>
            )}
          </Card>
        </div>
      </div>
    </Shell>
  );
}
