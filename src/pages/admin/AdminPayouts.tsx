import { useEffect, useState } from 'react';
import type { PayoutAccount } from '../../types';
import { api } from '../../lib/api';
import { PAYOUT_STATUS, formatDateTime } from '../../lib/format';
import { formatAccountNumber } from '../../lib/masks';
import { useToast } from '../../lib/toast';
import { Shell } from '../../components/Shell';
import { Badge, Button, Card, Field, Modal, PageHeader, TableSkeleton, TextArea } from '../../components/ui';

export function AdminPayouts() {
  const { push } = useToast();
  const [accounts, setAccounts] = useState<PayoutAccount[] | null>(null);
  const [selected, setSelected] = useState<PayoutAccount | null>(null);
  const [decision, setDecision] = useState<'verified' | 'rejected'>('verified');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function reload() {
    setAccounts(await api.adminPayouts());
  }

  useEffect(() => {
    reload().catch(() => setAccounts([]));
  }, []);

  function open(account: PayoutAccount, next: 'verified' | 'rejected') {
    setSelected(account);
    setDecision(next);
    setReason('');
    setError('');
  }

  function renderPayoutActions(account: PayoutAccount) {
    return ['submitted', 'under_review'].includes(account.status) ? (
      <div className="flex gap-1 md:flex-col">
        <Button size="sm" onClick={() => open(account, 'verified')}>
          Verificar
        </Button>
        <Button size="sm" variant="secondary" onClick={() => open(account, 'rejected')}>
          Rejeitar
        </Button>
      </div>
    ) : (
      <span className="text-xs text-slate-400">—</span>
    );
  }

  async function confirm() {
    if (!selected) return;
    setError('');
    setSaving(true);
    try {
      await api.reviewPayoutAccount(selected.id, decision, reason);
      push('Conta de recepção atualizada.', 'success');
      setSelected(null);
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Operação não concluída.');
    } finally {
      setSaving(false);
    }
  }

  if (accounts === null) {
    return (
      <Shell>
        <TableSkeleton columns={6} rows={5} />
      </Shell>
    );
  }

  return (
    <Shell>
      <PageHeader
        eyebrow="Financeiro"
        title="Recebimentos das lojas"
        description="Verificação das contas onde as lojas recebem as vendas. Nunca confirme sem verificar a titularidade."
      />

      <Card className="mt-6 overflow-hidden">
        <div className="hidden md:block table-wrap">
          <table className="w-full min-w-[820px]">
            <thead className="bg-slate-50">
              <tr>
                <th className="th">Banco</th>
                <th className="th">Titular</th>
                <th className="th">País / Moeda</th>
                <th className="th">Conta</th>
                <th className="th">Estado</th>
                <th className="th">Atualização</th>
                <th className="th">Ações</th>
              </tr>
            </thead>
            <tbody>
              {accounts.map((account) => (
                <tr key={account.id}>
                  <td className="td max-w-[220px] whitespace-normal font-medium">{account.bank_name}</td>
                  <td className="td">{account.account_holder}</td>
                  <td className="td">
                    {account.country} / {account.currency}
                  </td>
                  <td className="td font-mono text-xs">{formatAccountNumber(account.account_number)}</td>
                  <td className="td">
                    <Badge label={PAYOUT_STATUS[account.status].label} tone={PAYOUT_STATUS[account.status].tone} />
                  </td>
                  <td className="td text-slate-500">{formatDateTime(account.updated_at)}</td>
                  <td className="td">{renderPayoutActions(account)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="divide-y divide-slate-100 md:hidden">
          {accounts.map((account) => (
            <div key={account.id} className="p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold leading-snug text-navy-900">{account.bank_name}</p>
                  <p className="truncate text-xs text-slate-500">{account.account_holder}</p>
                </div>
                <span className="shrink-0">
                  <Badge label={PAYOUT_STATUS[account.status].label} tone={PAYOUT_STATUS[account.status].tone} />
                </span>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 text-xs">
                <div>
                  <p className="text-slate-500">País / Moeda</p>
                  <p className="mt-1 font-medium text-navy-900">
                    {account.country} / {account.currency}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Atualização</p>
                  <p className="mt-1 font-medium text-navy-900">{formatDateTime(account.updated_at)}</p>
                </div>
                <div className="col-span-2">
                  <p className="text-slate-500">Conta</p>
                  <p className="mt-1 break-all font-mono text-navy-900">{formatAccountNumber(account.account_number)}</p>
                </div>
              </div>
              <div className="mt-3 border-t border-slate-100 pt-3">{renderPayoutActions(account)}</div>
            </div>
          ))}
        </div>
        {accounts.length === 0 && <p className="px-5 py-6 text-sm text-slate-500">Sem contas submetidas.</p>}
      </Card>

      <Modal
        open={selected !== null}
        onClose={() => setSelected(null)}
        title={decision === 'verified' ? 'Verificar conta' : 'Rejeitar conta'}
        footer={
          <>
            <Button variant="ghost" onClick={() => setSelected(null)}>
              Cancelar
            </Button>
            <Button onClick={confirm} loading={saving} variant={decision === 'rejected' ? 'danger' : 'primary'}>
              Confirmar
            </Button>
          </>
        }
      >
        {selected && (
          <div className="space-y-4">
            <div className="rounded-lg bg-slate-50 p-3 text-sm">
              <p className="font-semibold text-navy-900">
                {selected.bank_name} · {selected.currency}
              </p>
              <p className="mt-1 text-xs text-slate-600">{selected.account_holder}</p>
              <p className="mt-1 break-all font-mono text-xs text-slate-700">{formatAccountNumber(selected.account_number)}</p>
            </div>
            {error && <p className="text-sm font-medium text-rose-700">{error}</p>}
            <Field label="Motivo (obrigatório)" htmlFor="payout-reason">
              <TextArea
                id="payout-reason"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                placeholder="Ex.: titularidade confirmada com documento da loja."
              />
            </Field>
          </div>
        )}
      </Modal>
    </Shell>
  );
}
