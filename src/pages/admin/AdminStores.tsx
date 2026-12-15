import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { Store } from '../../types';
import { api } from '../../lib/api';
import { STORE_STATUS, formatDate } from '../../lib/format';
import { useToast } from '../../lib/toast';
import { Shell } from '../../components/Shell';
import { Badge, Button, Card, Field, Modal, Spinner, TextArea, TextInput } from '../../components/ui';

type Dialog =
  | { type: 'status'; store: Store; next: 'active' | 'suspended' | 'closed' }
  | { type: 'limit'; store: Store }
  | null;

export function AdminStores() {
  const { push } = useToast();
  const navigate = useNavigate();
  const [stores, setStores] = useState<Store[] | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [reason, setReason] = useState('');
  const [limit, setLimit] = useState('5');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function reload() {
    setStores(await api.adminStores());
  }

  useEffect(() => {
    reload().catch(() => setStores([]));
  }, []);

  function openStatus(store: Store, next: 'active' | 'suspended' | 'closed') {
    setDialog({ type: 'status', store, next });
    setReason('');
    setError('');
  }

  function openLimit(store: Store) {
    setDialog({ type: 'limit', store });
    setReason('');
    setLimit(String(store.ad_limit));
    setError('');
  }

  async function confirm() {
    if (!dialog) return;
    setError('');
    setSaving(true);
    try {
      if (dialog.type === 'status') {
        await api.setStoreStatus(dialog.store.id, dialog.next, reason);
        push('Estado da loja atualizado.', 'success');
      } else {
        await api.setStoreAdLimit(dialog.store.id, Number(limit), reason);
        push('Limite de anúncios atualizado.', 'success');
      }
      setDialog(null);
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Operação não concluída.');
    } finally {
      setSaving(false);
    }
  }

  if (stores === null) {
    return (
      <Shell>
        <Spinner />
      </Shell>
    );
  }

  return (
    <Shell>
      <h1 className="text-2xl font-bold text-navy-900">Lojas</h1>
      <p className="mt-1 text-sm text-slate-600">
        Aprovação, suspensão e limites. Todas as ações exigem motivo e ficam auditadas.
      </p>

      <Card className="mt-6 overflow-hidden">
        <div className="table-wrap">
          <table className="w-full min-w-[820px]">
            <thead className="bg-slate-50">
              <tr>
                <th className="th">Loja</th>
                <th className="th">Proprietário</th>
                <th className="th">País</th>
                <th className="th">Estado</th>
                <th className="th">Capacidade</th>
                <th className="th">Criada</th>
                <th className="th">Ações</th>
              </tr>
            </thead>
            <tbody>
              {stores.map((store) => (
                <tr key={store.id}>
                  <td className="td">
                    <p className="font-medium">{store.name}</p>
                    <p className="text-xs text-slate-500">/{store.slug}</p>
                  </td>
                  <td className="td">{store.owner_name}</td>
                  <td className="td">{store.country}</td>
                  <td className="td">
                    <Badge label={STORE_STATUS[store.status].label} tone={STORE_STATUS[store.status].tone} />
                  </td>
                  <td className="td">
                    {store.active_ads}/{store.ad_limit}
                  </td>
                  <td className="td text-slate-500">{formatDate(store.created_at)}</td>
                  <td className="td">
                    <div className="flex flex-wrap gap-1">
                      {store.status === 'active' && (
                        <Button size="sm" variant="secondary" onClick={() => openStatus(store, 'suspended')}>
                          Suspender
                        </Button>
                      )}
                      {store.status === 'suspended' && (
                        <Button size="sm" variant="secondary" onClick={() => openStatus(store, 'active')}>
                          Reativar
                        </Button>
                      )}
                      {['draft', 'payment_pending', 'under_review'].includes(store.status) && (
                        <Button size="sm" variant="secondary" onClick={() => navigate('/admin/pagamentos')}>
                          Ver adesão
                        </Button>
                      )}
                      <Button size="sm" variant="ghost" onClick={() => openLimit(store)}>
                        Limite
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal
        open={dialog !== null}
        onClose={() => setDialog(null)}
        title={dialog?.type === 'limit' ? 'Definir limite de anúncios' : 'Alterar estado da loja'}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDialog(null)}>
              Cancelar
            </Button>
            <Button onClick={confirm} loading={saving}>
              Confirmar
            </Button>
          </>
        }
      >
        {dialog && (
          <div className="space-y-4">
            <p className="text-sm text-slate-600">
              Loja <span className="font-semibold text-navy-900">{dialog.store.name}</span>
              {dialog.type === 'status' && (
                <>
                  {' '}passa para{' '}
                  <span className="font-semibold text-navy-900">{STORE_STATUS[dialog.next].label}</span>.
                </>
              )}
            </p>
            {error && <p className="text-sm font-medium text-rose-700">{error}</p>}
            {dialog.type === 'limit' && (
              <Field label="Máximo de anúncios ativos" htmlFor="ad-limit" hint="Entre 1 e 100. Conta apenas anúncios ativos.">
                <TextInput
                  id="ad-limit"
                  type="number"
                  min={1}
                  max={100}
                  value={limit}
                  onChange={(event) => setLimit(event.target.value)}
                />
              </Field>
            )}
            <Field label="Motivo (obrigatório)" htmlFor="reason">
              <TextArea
                id="reason"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                placeholder="Justificação registada na auditoria."
              />
            </Field>
          </div>
        )}
      </Modal>
    </Shell>
  );
}
