import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { StoreFinance as StoreFinanceModel } from '../../types';
import { api } from '../../lib/api';
import { formatDate, formatMoney, JOIN_STATUS, STORE_STATUS } from '../../lib/format';
import { useMyStore } from '../../lib/useMyStore';
import { Shell } from '../../components/Shell';
import { Badge, Button, Card, EmptyState, SectionTitle, Spinner, Stat } from '../../components/ui';

const OBLIGATION_KIND: Record<string, string> = {
  user_payout: 'Pagamento a utilizador',
  platform_fee: 'Taxa da plataforma',
  adjustment: 'Ajuste',
};

const OBLIGATION_STATUS: Record<string, { label: string; tone: 'neutral' | 'info' | 'success' | 'warning' | 'danger' }> = {
  pending: { label: 'Pendente', tone: 'warning' },
  approved: { label: 'Aprovada', tone: 'info' },
  paid: { label: 'Paga', tone: 'success' },
  cancelled: { label: 'Cancelada', tone: 'neutral' },
};

function salesLabel(rows: StoreFinanceModel['sales']) {
  if (rows.length === 0) return '—';
  return rows.map((row) => formatMoney(row.confirmed_total, row.currency)).join(' · ');
}

function obligationsLabel(rows: StoreFinanceModel['obligations'], status: 'pending' | 'paid') {
  const grouped = new Map<string, number>();
  for (const row of rows) {
    if (status === 'pending' && row.status !== 'pending' && row.status !== 'approved') continue;
    if (status === 'paid' && row.status !== 'paid') continue;
    grouped.set(row.currency, (grouped.get(row.currency) ?? 0) + row.amount);
  }
  if (grouped.size === 0) return '—';
  return [...grouped.entries()].map(([currency, amount]) => formatMoney(amount, currency)).join(' · ');
}

export function StoreFinance() {
  const { store, loading: storeLoading } = useMyStore();
  const [finance, setFinance] = useState<StoreFinanceModel | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!store) {
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    api
      .storeFinance(store.id)
      .then((data) => {
        if (active) {
          setFinance(data);
          setError('');
        }
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : 'Não foi possível carregar as finanças.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [store]);

  if (storeLoading || loading) {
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
          description="Crie a sua loja para consultar as finanças."
          action={
            <Link to="/app/criar-loja">
              <Button>Criar loja</Button>
            </Link>
          }
        />
      </Shell>
    );
  }

  if (error || !finance) {
    return (
      <Shell>
        <EmptyState title="Finanças indisponíveis" description={error || 'Tente novamente mais tarde.'} />
      </Shell>
    );
  }

  const pendingCount = finance.obligations.filter(
    (row) => row.status === 'pending' || row.status === 'approved',
  ).length;
  const paidCount = finance.obligations.filter((row) => row.status === 'paid').length;

  return (
    <Shell>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">Finanças da loja</h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">
            Valores gerados pelas vendas, assinatura da plataforma e obrigações registadas. As vendas são
            pagas diretamente à loja; a TikTok CashPay não intermedeia esse pagamento.
          </p>
        </div>
        <Badge label={STORE_STATUS[finance.status].label} tone={STORE_STATUS[finance.status].tone} />
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Vendas confirmadas" value={salesLabel(finance.sales)} hint="Registo da loja" />
        <Stat
          label="Assinatura confirmada"
          value={formatMoney(finance.subscriptions.confirmed_usd, 'USD')}
          hint={`${finance.subscriptions.confirmed_count} pagamento(s)`}
        />
        <Stat label="Obrigações pendentes" value={obligationsLabel(finance.obligations, 'pending')} hint={`${pendingCount} registo(s)`} />
        <Stat label="Obrigações pagas" value={obligationsLabel(finance.obligations, 'paid')} hint={`${paidCount} registo(s)`} />
      </div>

      <Card className="mt-6 overflow-hidden">
        <div className="px-5 pt-5">
          <SectionTitle
            title="Obrigações"
            description="Valores que a plataforma registou para regularização. A loja só deve pagar após aprovação."
          />
        </div>
        {finance.obligations.length === 0 ? (
          <div className="p-5">
            <EmptyState
              title="Sem obrigações"
              description="Não existem valores pendentes ou pagos registados para esta loja."
            />
          </div>
        ) : (
          <div className="table-wrap">
            <table className="w-full min-w-[760px]">
              <thead className="bg-slate-50">
                <tr>
                  <th className="th">Tipo</th>
                  <th className="th">Descrição</th>
                  <th className="th">Vencimento</th>
                  <th className="th">Estado</th>
                  <th className="th">Valor</th>
                </tr>
              </thead>
              <tbody>
                {finance.obligations.map((obligation) => (
                  <tr key={obligation.id}>
                    <td className="td">{OBLIGATION_KIND[obligation.kind] ?? obligation.kind}</td>
                    <td className="td max-w-[320px] truncate">{obligation.description}</td>
                    <td className="td">{formatDate(obligation.due_date)}</td>
                    <td className="td">
                      <Badge
                        label={OBLIGATION_STATUS[obligation.status]?.label ?? obligation.status}
                        tone={OBLIGATION_STATUS[obligation.status]?.tone ?? 'neutral'}
                      />
                      {obligation.payment_reference && (
                        <p className="mt-1 break-all text-[11px] text-slate-500">{obligation.payment_reference}</p>
                      )}
                    </td>
                    <td className="td font-medium">{formatMoney(obligation.amount, obligation.currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card className="mt-6 overflow-hidden">
        <div className="px-5 pt-5">
          <SectionTitle title="Assinaturas" description="Pagamentos de adesão e renovações registados." />
        </div>
        {finance.subscriptions.payments.length === 0 ? (
          <div className="p-5">
            <EmptyState title="Sem assinaturas" description="Ainda não existe um pedido de assinatura para esta loja." />
          </div>
        ) : (
          <div className="table-wrap">
            <table className="w-full min-w-[760px]">
              <thead className="bg-slate-50">
                <tr>
                  <th className="th">Referência</th>
                  <th className="th">Data</th>
                  <th className="th">Período</th>
                  <th className="th">Estado</th>
                  <th className="th">Valor</th>
                </tr>
              </thead>
              <tbody>
                {finance.subscriptions.payments.map((payment) => (
                  <tr key={payment.id}>
                    <td className="td font-medium">{payment.reference || '—'}</td>
                    <td className="td">{formatDate(payment.paid_on)}</td>
                    <td className="td">
                      {formatDate(payment.period_start)} — {formatDate(payment.period_end)}
                    </td>
                    <td className="td">
                      <Badge label={JOIN_STATUS[payment.status].label} tone={JOIN_STATUS[payment.status].tone} />
                    </td>
                    <td className="td font-medium">{formatMoney(payment.amount_usd, 'USD')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <p className="mt-4 text-xs leading-relaxed text-slate-500">
        Os valores apresentados vêm dos registos da loja e das obrigações financeiras. Não são apresentadas
        estimativas nem saldos fictícios. A plataforma não altera saldos manualmente.
      </p>
    </Shell>
  );
}
