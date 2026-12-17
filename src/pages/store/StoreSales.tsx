import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Plus } from 'lucide-react';
import type { Ad, Sale } from '../../types';
import { api } from '../../lib/api';
import { CURRENCIES, DEFAULT_CURRENCY } from '../../lib/config';
import { SALE_STATUS, formatDate, formatMoney } from '../../lib/format';
import { SALE_TRANSITIONS } from '../../lib/domain';
import { hasErrors, validateSaleInput, type FieldErrors } from '../../lib/validation';
import { useMyStore } from '../../lib/useMyStore';
import { useToast } from '../../lib/toast';
import { useFormExamples } from '../../lib/formExamples';
import { Shell } from '../../components/Shell';
import { Alert, Badge, Button, Card, EmptyState, Field, Modal, MoneyInput, Select, Spinner, TextArea, TextInput } from '../../components/ui';

const EMPTY = {
  ad_id: '',
  buyer_name: '',
  buyer_contact: '',
  amount: '',
  currency: DEFAULT_CURRENCY,
  note: '',
};

export function StoreSales() {
  const { store, loading } = useMyStore();
  const { push } = useToast();
  const examples = useFormExamples(store?.country);
  const [sales, setSales] = useState<Sale[]>([]);
  const [ads, setAds] = useState<Ad[]>([]);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ ...EMPTY });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function reload() {
    if (!store) return;
    const [saleRows, adRows] = await Promise.all([api.listSales(store.id), api.listStoreAds(store.id)]);
    setSales(saleRows);
    setAds(adRows);
  }

  useEffect(() => {
    if (!store) return;
    let active = true;
    Promise.all([api.listSales(store.id), api.listStoreAds(store.id)]).then(([saleRows, adRows]) => {
      if (!active) return;
      setSales(saleRows);
      setAds(adRows);
    });
    return () => {
      active = false;
    };
  }, [store]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!store) return;
    const found = validateSaleInput({
      buyer_name: form.buyer_name,
      amount: Number(form.amount),
      currency: form.currency,
    });
    setErrors(found);
    setError('');
    if (hasErrors(found)) return;
    setSaving(true);
    try {
      await api.createSale(store.id, {
        ad_id: form.ad_id || null,
        buyer_name: form.buyer_name,
        buyer_contact: form.buyer_contact,
        amount: Number(form.amount),
        currency: form.currency,
        note: form.note,
      });
      push('Venda registada.', 'success');
      setOpen(false);
      setForm({ ...EMPTY });
      setErrors({});
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível registar a venda.');
    } finally {
      setSaving(false);
    }
  }

  async function move(sale: Sale, status: Sale['status']) {
    try {
      await api.updateSaleStatus(sale.id, status);
      push('Estado da venda atualizado.', 'success');
      await reload();
    } catch (err) {
      push(err instanceof Error ? err.message : 'Operação não concluída.', 'error');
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
          description="Crie a sua loja para registar vendas."
          action={
            <Link to="/app/criar-loja">
              <Button>Criar loja</Button>
            </Link>
          }
        />
      </Shell>
    );
  }

  return (
    <Shell>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">Vendas</h1>
          <p className="mt-1 text-sm text-slate-600">
            Registo das vendas diretas da loja. O pagamento é recebido na conta de recepção verificada.
          </p>
        </div>
        <Button onClick={() => setOpen(true)}>
          <Plus className="h-4 w-4" /> Registar venda
        </Button>
      </div>

      <div className="mt-5">
        <Alert tone="info">
          A TikTok CashPay mantém o registo para auditoria, sem se apresentar como recebedor. Não edite saldos nem apague
          vendas confirmadas: use o estado adequado.
        </Alert>
      </div>

      {sales.length === 0 ? (
        <div className="mt-6">
          <EmptyState
            title="Sem vendas registadas"
            description="Quando fechar uma campanha, registe a venda para manter o histórico e o estado informado."
            action={<Button onClick={() => setOpen(true)}>Registar venda</Button>}
          />
        </div>
      ) : (
        <Card className="mt-6 overflow-hidden">
          <div className="table-wrap">
            <table className="w-full min-w-[720px]">
              <thead className="bg-slate-50">
                <tr>
                  <th className="th">Cliente</th>
                  <th className="th">Anúncio</th>
                  <th className="th">Valor</th>
                  <th className="th">Estado</th>
                  <th className="th">Data</th>
                  <th className="th w-[170px]">Ações</th>
                </tr>
              </thead>
              <tbody>
                {sales.map((sale) => (
                  <tr key={sale.id}>
                    <td className="td">
                      <p className="font-medium">{sale.buyer_name}</p>
                      <p className="text-xs text-slate-500">{sale.buyer_contact}</p>
                    </td>
                    <td className="td max-w-[220px] truncate">{sale.ad_title ?? '—'}</td>
                    <td className="td font-semibold">{formatMoney(sale.amount, sale.currency)}</td>
                    <td className="td">
                      <Badge label={SALE_STATUS[sale.status].label} tone={SALE_STATUS[sale.status].tone} />
                    </td>
                    <td className="td text-slate-500">{formatDate(sale.created_at)}</td>
                    <td className="td w-[170px]">
                      <div className="flex flex-col items-start gap-1">
                        {SALE_TRANSITIONS[sale.status].map((next) => (
                          <Button key={next} size="sm" variant="secondary" onClick={() => move(sale, next)}>
                            {SALE_STATUS[next].label}
                          </Button>
                        ))}
                        {SALE_TRANSITIONS[sale.status].length === 0 && <span className="text-xs text-slate-500">—</span>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Registar venda"
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" form="sale-form" loading={saving}>
              Registar
            </Button>
          </>
        }
      >
        <form id="sale-form" className="space-y-4" onSubmit={onSubmit}>
          {error && <Alert tone="danger">{error}</Alert>}
          <Field label="Cliente" error={errors.buyer_name} htmlFor="buyer-name">
            <TextInput
              id="buyer-name"
              required
              value={form.buyer_name}
              onChange={(event) => setForm({ ...form, buyer_name: event.target.value })}
              placeholder={examples.buyer}
            />
          </Field>
          <Field label="Contacto" htmlFor="buyer-contact">
            <TextInput
              id="buyer-contact"
              value={form.buyer_contact}
              onChange={(event) => setForm({ ...form, buyer_contact: event.target.value })}
              placeholder={examples.contact}
            />
          </Field>
          <Field label="Anúncio (opcional)" htmlFor="sale-ad">
            <Select id="sale-ad" value={form.ad_id} onChange={(event) => setForm({ ...form, ad_id: event.target.value })}>
              <option value="">Sem anúncio associado</option>
              {ads.map((ad) => (
                <option key={ad.id} value={ad.id}>
                  {ad.title}
                </option>
              ))}
            </Select>
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Valor" error={errors.amount} htmlFor="sale-amount">
              <MoneyInput
                id="sale-amount"
                required
                value={form.amount}
                onValueChange={(amount) => setForm({ ...form, amount })}
                currency={form.currency}
                placeholder={examples.amount}
              />
            </Field>
            <Field label="Moeda" error={errors.currency} htmlFor="sale-currency">
              <Select
                id="sale-currency"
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
          <Field label="Nota (opcional)" htmlFor="sale-note">
            <TextArea
              id="sale-note"
              value={form.note}
              onChange={(event) => setForm({ ...form, note: event.target.value })}
              placeholder={examples.notes}
            />
          </Field>
        </form>
      </Modal>
    </Shell>
  );
}
