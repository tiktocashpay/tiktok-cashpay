import { useEffect, useState, type FormEvent } from 'react';
import { Plus } from 'lucide-react';
import type { PlatformBankAccount } from '../../types';
import { api } from '../../lib/api';
import { COUNTRY_OPTIONS, CURRENCIES, DEFAULT_COUNTRY, DEFAULT_CURRENCY, countryOption } from '../../lib/config';
import { compactAccountNumber, formatAccountNumber } from '../../lib/masks';
import { hasErrors, validateBankAccountInput, type FieldErrors } from '../../lib/validation';
import { useToast } from '../../lib/toast';
import { useI18n } from '../../lib/i18n';
import { useFormExamples } from '../../lib/formExamples';
import { ibanCountryCode } from '../../lib/iban';
import { countryName } from '../../lib/countries';
import { Shell } from '../../components/Shell';
import { AccountInput, PageHeader, Badge, Button, Card, EmptyState, Field, Modal, Select, Spinner, TextArea, TextInput } from '../../components/ui';

const EMPTY = {
  country: DEFAULT_COUNTRY,
  method: 'iban' as 'iban' | 'multicaixa',
  label: '',
  bank_name: '',
  account_holder: '',
  currency: DEFAULT_CURRENCY,
  account_number: '',
  instructions: 'Transferência bancária. Indique a referência no descritivo.',
  is_preferred: false,
};

export function AdminBanks() {
  const { push } = useToast();
  const { lang } = useI18n();
  const [accounts, setAccounts] = useState<PlatformBankAccount[] | null>(null);
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [form, setForm] = useState({ ...EMPTY });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const examples = useFormExamples(form.country);

  function onAccountChange(account_number: string) {
    const code = ibanCountryCode(account_number);
    const detected = code ? countryOption(code) : undefined;
    setForm((current) => ({
      ...current,
      account_number,
      country:
        current.method !== 'multicaixa' && detected && countryOption(current.country)?.code !== detected.code
          ? detected.name
          : current.country,
    }));
  }

  async function reload() {
    setAccounts(await api.adminBankAccounts());
  }

  useEffect(() => {
    reload().catch(() => setAccounts([]));
  }, []);

  function startCreate() {
    setEditingId(undefined);
    setForm({ ...EMPTY });
    setErrors({});
    setError('');
    setOpen(true);
  }

  function startEdit(account: PlatformBankAccount) {
    setEditingId(account.id);
    setForm({
      country: account.country,
      method: account.method,
      label: account.label,
      bank_name: account.bank_name,
      account_holder: account.account_holder,
      currency: account.currency,
      account_number: formatAccountNumber(account.account_number),
      instructions: account.instructions,
      is_preferred: account.is_preferred,
    });
    setErrors({});
    setError('');
    setOpen(true);
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const found = validateBankAccountInput(form, lang);
    setErrors(found);
    setError('');
    if (hasErrors(found)) return;
    setSaving(true);
    try {
      await api.saveBankAccount({ ...form, account_number: compactAccountNumber(form.account_number), id: editingId });
      push(editingId ? 'Conta atualizada.' : 'Conta criada.', 'success');
      setOpen(false);
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível guardar.');
    } finally {
      setSaving(false);
    }
  }

  async function toggle(account: PlatformBankAccount) {
    try {
      await api.setBankAccountStatus(account.id, account.status === 'active' ? 'inactive' : 'active');
      push('Estado da conta atualizado.', 'success');
      await reload();
    } catch (err) {
      push(err instanceof Error ? err.message : 'Operação não concluída.', 'error');
    }
  }

  if (accounts === null) {
    return (
      <Shell>
        <Spinner />
      </Shell>
    );
  }

  return (
    <Shell>
      <PageHeader
        eyebrow="Financeiro"
        title="Contas bancárias TikTok CashPay"
        description="Até 20 contas ativas por país. Apenas um IBAN preferencial por país. A conta é atribuída automaticamente ao pedido de adesão."
        actions={
          <Button onClick={startCreate}>
            <Plus className="h-4 w-4" /> Nova conta
          </Button>
        }
      />

      {accounts.length === 0 ? (
        <div className="mt-6">
          <EmptyState
            title="Sem contas bancárias"
            description="Adicione a conta que vai receber as assinaturas semestrais na moeda do plano. Sem uma conta ativa para o país e a moeda, o comprovativo não pode ser submetido."
            action={<Button onClick={startCreate}>Adicionar conta</Button>}
          />
        </div>
      ) : (
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        {accounts.map((account) => (
          <Card key={account.id} className="p-5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-semibold text-navy-900">
                  {account.bank_name} · {account.currency}
                </p>
                <p className="text-xs text-slate-500">
                  {account.country} · {account.method === 'multicaixa' ? 'Multicaixa Express' : 'IBAN'}
                  {account.label ? ` · ${account.label}` : ''}
                </p>
              </div>
              <div className="flex flex-col items-end gap-1">
                <Badge
                  label={account.status === 'active' ? 'Ativa' : 'Inativa'}
                  tone={account.status === 'active' ? 'success' : 'neutral'}
                />
                {account.is_preferred && <Badge label="Preferencial" tone="info" />}
              </div>
            </div>
            <p className="mt-3 text-sm text-slate-700">{account.account_holder}</p>
            <p className="mt-1 break-all font-mono text-xs text-slate-600">{formatAccountNumber(account.account_number)}</p>
            <p className="mt-2 text-xs leading-relaxed text-slate-500">{account.instructions}</p>
            <div className="mt-4 flex gap-2">
              <Button size="sm" variant="secondary" onClick={() => startEdit(account)}>
                Editar
              </Button>
              <Button size="sm" variant="ghost" onClick={() => toggle(account)}>
                {account.status === 'active' ? 'Desativar' : 'Ativar'}
              </Button>
            </div>
          </Card>
        ))}
      </div>
      )}

      <p className="mt-4 text-xs text-slate-500">
        Desativar não apaga o histórico de pagamentos. Os dados são visíveis apenas no fluxo de assinatura e para
        administradores autorizados.
      </p>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editingId ? 'Editar conta' : 'Nova conta bancária'}
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" form="bank-form" loading={saving}>
              Guardar
            </Button>
          </>
        }
      >
        <form id="bank-form" className="space-y-4" onSubmit={onSubmit}>
          {error && <p className="text-sm font-medium text-rose-700">{error}</p>}
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="País" error={errors.country} htmlFor="bank-country">
              <Select
                id="bank-country"
                value={form.country}
                onChange={(event) => setForm({ ...form, country: event.target.value })}
              >
                {COUNTRY_OPTIONS.map((item) => (
                  <option key={item.code} value={item.name}>
                    {countryName(item.code, lang)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Método" htmlFor="bank-method">
              <Select
                id="bank-method"
                value={form.method}
                onChange={(event) => setForm({ ...form, method: event.target.value as 'iban' | 'multicaixa' })}
              >
                <option value="iban">IBAN / conta bancária</option>
                <option value="multicaixa">Multicaixa Express</option>
              </Select>
            </Field>
            <Field label="Moeda" error={errors.currency} htmlFor="bank-currency">
              <Select
                id="bank-currency"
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
          <Field label="Etiqueta interna" htmlFor="bank-label" hint="Opcional. Não é mostrada ao utilizador.">
            <TextInput
              id="bank-label"
              value={form.label}
              maxLength={60}
              onChange={(event) => setForm({ ...form, label: event.target.value })}
              placeholder={examples.label}
            />
          </Field>
          <Field
            label={form.method === 'multicaixa' ? 'Operador' : 'Banco'}
            error={errors.bank_name}
            htmlFor="bank-name"
          >
            <TextInput
              id="bank-name"
              value={form.bank_name}
              maxLength={60}
              onChange={(event) => setForm({ ...form, bank_name: event.target.value })}
              placeholder={form.method === 'multicaixa' ? 'Multicaixa Express' : examples.bank}
            />
          </Field>
          <Field label="Titular" error={errors.account_holder} htmlFor="bank-holder">
            <TextInput
              id="bank-holder"
              value={form.account_holder}
              onChange={(event) => setForm({ ...form, account_holder: event.target.value })}
              placeholder={examples.holder}
            />
          </Field>
          <Field
            label={form.method === 'multicaixa' ? 'Número Multicaixa Express' : examples.bankNumberLabel}
            error={errors.account_number}
            htmlFor="bank-number"
            hint={form.method === 'multicaixa' ? undefined : examples.bankNumberHint}
          >
            <AccountInput
              id="bank-number"
              value={form.account_number}
              onValueChange={onAccountChange}
              placeholder={form.method === 'multicaixa' ? '923 000 000' : examples.bankNumber}
            />
          </Field>
          <Field label="Instruções para a loja" htmlFor="bank-instructions">
            <TextArea
              id="bank-instructions"
              value={form.instructions}
              onChange={(event) => setForm({ ...form, instructions: event.target.value })}
            />
          </Field>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={form.is_preferred}
              onChange={(event) => setForm({ ...form, is_preferred: event.target.checked })}
              className="h-4 w-4 rounded border-slate-300"
            />
            Preferencial para {form.country} / {form.method === 'multicaixa' ? 'Multicaixa' : 'IBAN'}
          </label>
        </form>
      </Modal>
    </Shell>
  );
}
