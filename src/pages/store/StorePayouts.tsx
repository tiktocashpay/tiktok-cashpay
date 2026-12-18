import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Landmark, ShieldCheck } from 'lucide-react';
import type { PayoutAccount } from '../../types';
import { api } from '../../lib/api';
import { COUNTRIES, CURRENCIES, DEFAULT_COUNTRY, DEFAULT_CURRENCY, countryOption } from '../../lib/config';
import { compactAccountNumber, formatAccountNumber } from '../../lib/masks';
import { PAYOUT_STATUS, formatDateTime } from '../../lib/format';
import { useMyStore } from '../../lib/useMyStore';
import { validatePayoutInput, type FieldErrors } from '../../lib/validation';
import { useToast } from '../../lib/toast';
import { useI18n } from '../../lib/i18n';
import { useFormExamples } from '../../lib/formExamples';
import { ibanCountryCode } from '../../lib/iban';
import { countryName } from '../../lib/countries';
import { Shell } from '../../components/Shell';
import { AccountInput, Alert, Badge, Button, Card, EmptyState, Field, Select, Spinner, TextInput } from '../../components/ui';

export function StorePayouts() {
  const { store, loading } = useMyStore();
  const { push } = useToast();
  const { lang } = useI18n();
  const [account, setAccount] = useState<PayoutAccount | null>(null);
  const [form, setForm] = useState({
    bank_name: '',
    account_holder: '',
    country: DEFAULT_COUNTRY,
    currency: DEFAULT_CURRENCY,
    account_number: '',
  });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const examples = useFormExamples(form.country);

  function onAccountChange(account_number: string) {
    const code = ibanCountryCode(account_number);
    const detected = code ? countryOption(code) : undefined;
    setForm((current) => {
      const changed = detected && countryOption(current.country)?.code !== detected.code;
      return {
        ...current,
        account_number,
        country: changed ? detected.name : current.country,
        currency: changed ? detected.currency : current.currency,
      };
    });
  }

  useEffect(() => {
    if (!store) return;
    let active = true;
    api
      .getPayoutAccount(store.id)
      .then((row) => {
        if (!active) return;
        setAccount(row);
        if (row) {
          setForm({
            bank_name: row.bank_name,
            account_holder: row.account_holder,
            country: row.country,
            currency: row.currency,
            account_number: formatAccountNumber(row.account_number),
          });
        } else {
          setForm((current) => ({ ...current, country: store.country, account_holder: store.name }));
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [store]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!store) return;
    const payload = { ...form, account_number: compactAccountNumber(form.account_number) };
    const found = validatePayoutInput(payload, lang);
    setErrors(found);
    setError('');
    if (Object.keys(found).length > 0) return;
    setSaving(true);
    try {
      const row = await api.submitPayoutAccount(store.id, payload);
      setAccount(row);
      push('Conta de recepção submetida para verificação.', 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível submeter.');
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
          description="Crie a sua loja para configurar a conta de recepção."
          action={
            <Link to="/app/criar-loja">
              <Button>Criar loja</Button>
            </Link>
          }
        />
      </Shell>
    );
  }

  const status = account ? PAYOUT_STATUS[account.status] : null;

  return (
    <Shell>
      <h1 className="text-2xl font-bold text-navy-900">Recebimentos</h1>
      <p className="mt-1 text-sm text-slate-600">
        Conta bancária onde a loja recebe diretamente as vendas. A verificação é feita pela plataforma.
      </p>

      {account && status && (
        <div className="mt-4">
          <Alert tone={account.status === 'verified' ? 'success' : account.status === 'rejected' ? 'danger' : 'info'}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold">Estado: {status.label}</p>
              <Badge label={status.label} tone={status.tone} />
            </div>
            {account.status === 'rejected' && <p className="mt-1">{account.review_reason}</p>}
            <p className="mt-1 text-xs">Última atualização: {formatDateTime(account.updated_at)}</p>
          </Alert>
        </div>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Card className="p-5 sm:p-6">
          <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-slate-500">
            <Landmark className="h-4 w-4" /> Conta de recepção
          </h2>
          <form className="mt-4 space-y-4" onSubmit={onSubmit}>
            {error && <Alert tone="danger">{error}</Alert>}
            <Field label="Banco" error={errors.bank_name} htmlFor="payout-bank">
              <TextInput
                id="payout-bank"
                value={form.bank_name}
                onChange={(event) => setForm({ ...form, bank_name: event.target.value })}
                placeholder={examples.bank}
              />
            </Field>
            <Field label="Titular da conta" error={errors.account_holder} htmlFor="payout-holder">
              <TextInput
                id="payout-holder"
                value={form.account_holder}
                onChange={(event) => setForm({ ...form, account_holder: event.target.value })}
                placeholder={examples.holder}
              />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="País" error={errors.country} htmlFor="payout-country">
                <Select
                  id="payout-country"
                  value={form.country}
                  onChange={(event) => setForm({ ...form, country: event.target.value })}
                >
                  {COUNTRIES.map((item) => (
                    <option key={item} value={item}>
                      {countryName(item, lang)}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Moeda" error={errors.currency} htmlFor="payout-currency">
                <Select
                  id="payout-currency"
                  value={form.currency}
                  onChange={(event) => setForm({ ...form, currency: event.target.value })}
                >
                  {CURRENCIES.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <Field
              label={examples.bankNumberLabel}
              error={errors.account_number}
              htmlFor="payout-number"
              hint={examples.bankNumberHint}
            >
              <AccountInput
                id="payout-number"
                value={form.account_number}
                onValueChange={onAccountChange}
                placeholder={examples.bankNumber}
              />
            </Field>
            <Button type="submit" loading={saving} className="w-full sm:w-auto">
              {account ? 'Submeter nova versão' : 'Submeter conta'}
            </Button>
            <p className="text-xs text-slate-500">
              Alterações exigem nova verificação. Nunca introduza credenciais de homebanking.
            </p>
          </form>
        </Card>

        <div className="space-y-4">
          <Card className="p-5">
            <p className="flex items-center gap-2 text-sm font-semibold text-navy-900">
              <ShieldCheck className="h-4 w-4 text-emerald-600" /> Porque é verificado
            </p>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              As vendas são pagas diretamente à loja. A plataforma confirma que a conta pertence à loja antes de a
              tornar visível aos clientes.
            </p>
          </Card>
          <Card className="p-5">
            <p className="text-sm font-semibold text-navy-900">Dados privados</p>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              A conta de recepção é privada. Só é acessível a membros da loja, administradores autorizados e ao fluxo de
              pagamento da venda.
            </p>
          </Card>
        </div>
      </div>
    </Shell>
  );
}
