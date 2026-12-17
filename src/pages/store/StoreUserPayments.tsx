import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Copy, Landmark, MessageCircle, Send } from 'lucide-react';
import type { StorePayoutBeneficiary } from '../../types';
import { api } from '../../lib/api';
import { DEFAULT_CURRENCY } from '../../lib/config';
import { formatDate, formatMoney } from '../../lib/format';
import { useMyStore } from '../../lib/useMyStore';
import { useToast } from '../../lib/toast';
import { Shell } from '../../components/Shell';
import { Alert, Badge, Button, Card, EmptyState, Field, Modal, Spinner, TextInput } from '../../components/ui';

const STATUS_LABEL: Record<StorePayoutBeneficiary['status'], string> = {
  pending: 'Pendente',
  approved: 'Aprovado',
  paid: 'Pago',
  cancelled: 'Cancelado',
};

const STATUS_TONE: Record<StorePayoutBeneficiary['status'], 'warning' | 'info' | 'success' | 'neutral'> = {
  pending: 'warning',
  approved: 'info',
  paid: 'success',
  cancelled: 'neutral',
};

export function StoreUserPayments() {
  const { store, loading } = useMyStore();
  const { push } = useToast();
  const [rows, setRows] = useState<StorePayoutBeneficiary[] | null>(null);
  const [paying, setPaying] = useState<StorePayoutBeneficiary | null>(null);
  const [reference, setReference] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!store) return;
    let active = true;
    api
      .storePayoutBeneficiaries(store.id)
      .then((data) => {
        if (active) setRows(data);
      })
      .catch(() => {
        if (active) setRows([]);
      });
    return () => {
      active = false;
    };
  }, [store]);

  const pending = useMemo(
    () => (rows ?? []).filter((row) => row.status === 'pending' || row.status === 'approved'),
    [rows],
  );

  async function markPaid() {
    if (!store || !paying) return;
    if (reference.trim().length < 3) {
      push('Indique a referência do pagamento.', 'error');
      return;
    }
    setSaving(true);
    try {
      await api.storeMarkUserPaymentPaid(store.id, paying.obligation_id, reference);
      setRows(await api.storePayoutBeneficiaries(store.id));
      setPaying(null);
      setReference('');
      push('Pagamento marcado como pago.', 'success');
    } catch (err) {
      push(err instanceof Error ? err.message : 'Não foi possível marcar o pagamento.', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      push('Copiado.', 'success');
    } catch {
      push('Não foi possível copiar. Selecione o texto.', 'error');
    }
  }

  function paymentLink(row: StorePayoutBeneficiary) {
    const message = [
      `Olá ${row.name ?? 'utilizador'},`,
      `tem ${formatMoney(row.amount, row.currency)} a receber da loja ${store?.name ?? ''}.`,
      row.iban ? `IBAN: ${row.iban}` : 'IBAN não indicado no perfil.',
      row.iban_holder ? `Titular: ${row.iban_holder}` : '',
      row.bank_name ? `Banco: ${row.bank_name}` : '',
    ]
      .filter(Boolean)
      .join('\n');
    return `https://wa.me/?text=${encodeURIComponent(message)}`;
  }

  function copyList() {
    const text = pending
      .map(
        (row) =>
          `${row.name ?? row.email ?? 'Utilizador'} | ${formatMoney(row.amount, row.currency)} | ${
            row.iban ?? 'sem IBAN'
          } | ${row.iban_holder ?? ''}`,
      )
      .join('\n');
    void copy(text);
  }

  if (loading || rows === null) {
    return (
      <Shell>
        <Spinner />
      </Shell>
    );
  }

  if (!store) {
    return (
      <Shell>
        <EmptyState title="Sem loja ativa" description="Precisa de uma loja ativa para pagar utilizadores." />
      </Shell>
    );
  }

  const totalCurrency = pending[0]?.currency ?? DEFAULT_CURRENCY;
  const total = pending
    .filter((row) => row.currency === totalCurrency)
    .reduce((sum, row) => sum + row.amount, 0);

  return (
    <Shell>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">Pagar utilizadores</h1>
          <p className="mt-1 text-sm text-slate-600">
            {store.name} · valores gerados pelas visualizações dos anúncios da loja.
          </p>
        </div>
        <Button variant="secondary" onClick={copyList} disabled={pending.length === 0}>
          <Copy className="h-4 w-4" /> Copiar lista
        </Button>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <Card className="p-4">
          <p className="text-xs uppercase tracking-wide text-slate-500">Utilizadores a pagar</p>
          <p className="mt-1 text-2xl font-extrabold text-navy-900">{pending.length}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs uppercase tracking-wide text-slate-500">Total em {totalCurrency}</p>
          <p className="mt-1 text-2xl font-extrabold text-navy-900">{formatMoney(total, totalCurrency)}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs uppercase tracking-wide text-slate-500">Regra</p>
          <p className="mt-1 text-sm font-semibold text-navy-900">Pague pelo IBAN do perfil.</p>
          <p className="mt-1 text-xs text-slate-500">Cada utilizador recebe no IBAN que indicou no registo.</p>
        </Card>
      </div>

      <Alert tone="info">
        <p className="font-semibold">Pagamento direto ao utilizador</p>
        <p className="mt-1">
          A lista abaixo mostra apenas utilizadores com valores gerados pela sua loja. Use o link para enviar os
          dados por WhatsApp ou copie a lista completa. A TikTok CashPay não intermedeia este pagamento.
        </p>
      </Alert>

      {pending.length === 0 ? (
        <div className="mt-6">
          <EmptyState
            title="Nada a pagar"
            description="Quando os seus anúncios gerarem visualizações pagas, os utilizadores aparecem aqui com o IBAN e o valor."
          />
        </div>
      ) : (
        <div className="mt-6 space-y-3">
          {pending.map((row) => (
            <Card key={row.obligation_id} className="p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-semibold text-navy-900">{row.name ?? row.email ?? 'Utilizador'}</p>
                  <p className="mt-1 text-xs text-slate-500">{row.description}</p>
                  <p className="mt-1 text-xs text-slate-500">
                    {row.iban ? `IBAN ${row.iban}` : 'IBAN não indicado'}
                    {row.bank_name ? ` · ${row.bank_name}` : ''}
                  </p>
                  {row.iban_holder && <p className="mt-1 text-xs text-slate-500">Titular: {row.iban_holder}</p>}
                  {row.due_date && <p className="mt-1 text-xs text-slate-500">Prazo: {formatDate(row.due_date)}</p>}
                </div>
                <div className="flex flex-col items-end gap-2">
                  <p className="text-lg font-extrabold text-navy-900">{formatMoney(row.amount, row.currency)}</p>
                  <Badge label={STATUS_LABEL[row.status]} tone={STATUS_TONE[row.status]} />
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button size="sm" variant="secondary" onClick={() => void copy(row.iban ?? '')} disabled={!row.iban}>
                  <Copy className="h-3.5 w-3.5" /> Copiar IBAN
                </Button>
                <Button
                  size="sm"
                  onClick={() => {
                    setPaying(row);
                    setReference('');
                  }}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" /> Marcar pago
                </Button>
                <a href={paymentLink(row)} target="_blank" rel="noreferrer">
                  <Button size="sm" variant="secondary">
                    <MessageCircle className="h-3.5 w-3.5" /> Enviar link
                  </Button>
                </a>
                {row.email && (
                  <a href={`mailto:${row.email}?subject=${encodeURIComponent('Pagamento TikTok CashPay')}`}>
                    <Button size="sm" variant="ghost">
                      <Send className="h-3.5 w-3.5" /> Email
                    </Button>
                  </a>
                )}
                <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                  <Landmark className="h-3.5 w-3.5" /> Pagamento direto
                </span>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={paying !== null}
        onClose={() => setPaying(null)}
        title="Marcar pagamento como pago"
        footer={
          <>
            <Button variant="ghost" onClick={() => setPaying(null)}>
              Cancelar
            </Button>
            <Button onClick={markPaid} loading={saving}>
              Confirmar pagamento
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            Confirme que pagou {paying ? formatMoney(paying.amount, paying.currency) : ''} a{' '}
            {paying?.name ?? paying?.email ?? 'este utilizador'} pelo IBAN indicado. A TikTok CashPay não intermedeia este
            pagamento.
          </p>
          <Field label="Referência do pagamento" htmlFor="payment-reference" hint="Mínimo 3 caracteres.">
            <TextInput
              id="payment-reference"
              value={reference}
              onChange={(event) => setReference(event.target.value)}
              placeholder="Ex.: TRX-2026-001"
              maxLength={80}
            />
          </Field>
        </div>
      </Modal>
    </Shell>
  );
}
