import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Ban, CheckCircle2, CreditCard, Gauge, MessageCircle, Package, RefreshCw, Search, SlidersHorizontal, Store as StoreIcon } from 'lucide-react';
import type { Store, StoreDebtNotice } from '../../types';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { canFinance as userCanFinance, canManageStoreStatus } from '../../lib/permissions';
import { STORE_STATUS, formatDate } from '../../lib/format';
import { COUNTRIES, DEFAULT_COUNTRY } from '../../lib/config';
import { useToast } from '../../lib/toast';
import { Shell } from '../../components/Shell';
import {
  Badge,
  Button,
  Card,
  Field,
  Modal,
  PageHeader,
  RowAction,
  RowActions,
  Select,
  TableSkeleton,
  TextArea,
  TextInput,
} from '../../components/ui';

type Dialog =
  | { type: 'status'; store: Store; next: 'active' | 'suspended' | 'closed' }
  | { type: 'limit'; store: Store }
  | { type: 'renew'; store: Store }
  | { type: 'distribution'; store: Store }
  | { type: 'debt'; store: Store }
  | { type: 'fund'; store: Store }
  | { type: 'house' }
  | null;

export function AdminStores() {
  const { push } = useToast();
  const { user } = useAuth();
  const isAdminRole = canManageStoreStatus(user?.roles ?? []);
  const canFinance = userCanFinance(user?.roles ?? []);
  const hasStoreActions = isAdminRole || canFinance;
  const navigate = useNavigate();
  const [stores, setStores] = useState<Store[] | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [reason, setReason] = useState('');
  const [limit, setLimit] = useState('5');
  const [months, setMonths] = useState('6');
  const [dailyCap, setDailyCap] = useState('50');
  const [fundAmount, setFundAmount] = useState('');
  const [fundCurrency, setFundCurrency] = useState('AOA');
  const [fundReference, setFundReference] = useState('');
  const [houseName, setHouseName] = useState('');
  const [houseDescription, setHouseDescription] = useState('');
  const [houseCountry, setHouseCountry] = useState(DEFAULT_COUNTRY);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [debt, setDebt] = useState<StoreDebtNotice | null>(null);
  const [debtLoading, setDebtLoading] = useState(false);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [country, setCountry] = useState('');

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

  function openRenew(store: Store) {
    setDialog({ type: 'renew', store });
    setReason('');
    setMonths('6');
    setError('');
  }

  function openDistribution(store: Store) {
    setDialog({ type: 'distribution', store });
    setReason('');
    setDailyCap(String(store.daily_start_cap ?? 50));
    setError('');
  }

  async function openDebt(store: Store) {
    setDialog({ type: 'debt', store });
    setDebt(null);
    setDebtLoading(true);
    setError('');
    try {
      setDebt(await api.adminStoreDebtNotice(store.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível calcular a dívida.');
    } finally {
      setDebtLoading(false);
    }
  }

  function openFund(store: Store) {
    setDialog({ type: 'fund', store });
    setError('');
    setFundAmount('');
    setFundCurrency(store.country === 'Angola' ? 'AOA' : 'USD');
    setFundReference('');
  }

  function openHouse() {
    setDialog({ type: 'house' });
    setReason('');
    setHouseName('');
    setHouseDescription('');
    setHouseCountry(DEFAULT_COUNTRY);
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
      } else if (dialog.type === 'limit') {
        await api.setStoreAdLimit(dialog.store.id, Number(limit), reason);
        push('Limite de anúncios atualizado.', 'success');
      } else if (dialog.type === 'renew') {
        await api.renewSubscription(dialog.store.id, Number(months), reason);
        push('Assinatura renovada.', 'success');
      } else if (dialog.type === 'distribution') {
        await api.setStoreDistribution(dialog.store.id, Number(dailyCap), Boolean(dialog.store.is_house), reason);
        push('Distribuição atualizada.', 'success');
      } else if (dialog.type === 'fund') {
        await api.adminFundStoreClients(dialog.store.id, Number(fundAmount), fundCurrency, fundReference);
        push('Cofre de clientes financiado.', 'success');
      } else {
        await api.createHouseStore({ name: houseName, description: houseDescription, country: houseCountry });
        push('Loja da plataforma criada.', 'success');
      }
      setDialog(null);
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Operação não concluída.');
    } finally {
      setSaving(false);
    }
  }

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return (stores ?? []).filter((store) => {
      if (status && store.status !== status) return false;
      if (country && store.country !== country) return false;
      if (!term) return true;
      return (
        store.name.toLowerCase().includes(term) ||
        store.slug.toLowerCase().includes(term) ||
        store.owner_name.toLowerCase().includes(term)
      );
    });
  }, [stores, query, status, country]);

  function renderStoreActions(store: Store) {
    return (
      <RowActions label={`Ações de ${store.name}`}>
        {isAdminRole && store.is_house && store.owner_id === user?.id && (
          <RowAction icon={<StoreIcon className="h-4 w-4" />} onSelect={() => navigate(`/app/loja?store=${store.id}`)}>
            Gerir loja
          </RowAction>
        )}
        {isAdminRole && store.is_house && store.owner_id === user?.id && (
          <RowAction icon={<Package className="h-4 w-4" />} onSelect={() => navigate('/admin/planos?tab=packages')}>
            Pacotes
          </RowAction>
        )}
        {isAdminRole && store.status === 'active' && (
          <RowAction tone="danger" icon={<Ban className="h-4 w-4" />} onSelect={() => openStatus(store, 'suspended')}>
            Suspender
          </RowAction>
        )}
        {isAdminRole && store.status === 'suspended' && (
          <RowAction icon={<CheckCircle2 className="h-4 w-4" />} onSelect={() => openStatus(store, 'active')}>
            Reativar
          </RowAction>
        )}
        {canFinance && ['draft', 'payment_pending', 'under_review'].includes(store.status) && (
          <RowAction
            icon={<CreditCard className="h-4 w-4" />}
            onSelect={() => navigate(`/admin/pagamentos?loja=${store.id}`)}
          >
            Ver assinatura
          </RowAction>
        )}
        {isAdminRole && (
          <RowAction icon={<Gauge className="h-4 w-4" />} onSelect={() => openLimit(store)}>
            Limite de anúncios
          </RowAction>
        )}
        {canFinance && !store.is_house && (
          <RowAction icon={<MessageCircle className="h-4 w-4" />} onSelect={() => openDebt(store)}>
            Cobrança
          </RowAction>
        )}
        {canFinance && !store.is_house && (
          <RowAction icon={<RefreshCw className="h-4 w-4" />} onSelect={() => openRenew(store)}>
            Renovar assinatura
          </RowAction>
        )}
        {canFinance && store.is_house && (
          <RowAction icon={<CreditCard className="h-4 w-4" />} onSelect={() => openFund(store)}>
            Fundar clientes
          </RowAction>
        )}
        {isAdminRole && (
          <RowAction
            icon={<SlidersHorizontal className="h-4 w-4" />}
            onSelect={() => openDistribution(store)}
          >
            Distribuição
          </RowAction>
        )}
      </RowActions>
    );
  }

  if (stores === null) {
    return (
      <Shell>
        <TableSkeleton columns={8} rows={6} />
      </Shell>
    );
  }

  return (
    <Shell>
      <PageHeader
        eyebrow="Operação"
        title="Lojas"
        description="Assinaturas, suspensão e limites. Todas as ações exigem motivo e ficam auditadas."
        actions={
          isAdminRole ? (
            <Button size="sm" variant="secondary" onClick={openHouse}>
              Nova loja da plataforma
            </Button>
          ) : undefined
        }
      />

      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-[1.6fr_1fr_1fr]">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <TextInput
            className="pl-9"
            placeholder="Pesquisar loja, slug ou proprietário"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            aria-label="Pesquisar lojas"
          />
        </div>
        <Select value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Estado da loja">
          <option value="">Todos os estados</option>
          {Object.entries(STORE_STATUS).map(([value, meta]) => (
            <option key={value} value={value}>
              {meta.label}
            </option>
          ))}
        </Select>
        <Select value={country} onChange={(event) => setCountry(event.target.value)} aria-label="País da loja">
          <option value="">Todos os países</option>
          {COUNTRIES.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </Select>
      </div>
      {(query || status || country) && (
        <button
          type="button"
          onClick={() => {
            setQuery('');
            setStatus('');
            setCountry('');
          }}
          className="mt-2 text-sm font-medium text-navy-800 hover:underline"
        >
          Limpar filtros
        </button>
      )}

      <Card className="mt-4 overflow-hidden">
        <div className="hidden md:block table-wrap">
          <table className="w-full min-w-[980px]">
            <thead className="bg-slate-50">
              <tr>
                <th className="th">Loja</th>
                <th className="th">Proprietário</th>
                <th className="th">País</th>
                <th className="th">Estado</th>
                <th className="th">Capacidade</th>
                <th className="th">Assinatura</th>
                <th className="th">Criada</th>
                <th className="th">Ações</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((store) => (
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
                    <p className="text-xs text-slate-500">Diário: {store.daily_start_cap ?? 50}</p>
                  </td>
                  <td className="td text-xs text-slate-500">
                    {store.is_house
                      ? 'Plataforma'
                      : store.subscription_expires_at
                        ? `Até ${formatDate(store.subscription_expires_at)}`
                        : 'Sem data'}
                  </td>
                  <td className="td text-slate-500">{formatDate(store.created_at)}</td>
                  <td className="td">{hasStoreActions ? renderStoreActions(store) : <span className="text-xs text-slate-400">Leitura</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="divide-y divide-slate-100 md:hidden">
          {filtered.map((store) => (
            <div key={store.id} className="p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate font-semibold text-navy-900">{store.name}</p>
                  <p className="text-xs text-slate-500">/{store.slug}</p>
                </div>
                {hasStoreActions ? renderStoreActions(store) : <span className="text-xs text-slate-400">Leitura</span>}
              </div>
              <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 text-xs">
                <div>
                  <p className="text-slate-500">Estado</p>
                  <div className="mt-1">
                    <Badge label={STORE_STATUS[store.status].label} tone={STORE_STATUS[store.status].tone} />
                  </div>
                </div>
                <div>
                  <p className="text-slate-500">País</p>
                  <p className="mt-1 font-medium text-navy-900">{store.country}</p>
                </div>
                <div>
                  <p className="text-slate-500">Proprietário</p>
                  <p className="mt-1 truncate font-medium text-navy-900">{store.owner_name}</p>
                </div>
                <div>
                  <p className="text-slate-500">Capacidade</p>
                  <p className="mt-1 font-medium text-navy-900">
                    {store.active_ads}/{store.ad_limit} · {store.daily_start_cap ?? 50}/dia
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Assinatura</p>
                  <p className="mt-1 font-medium text-navy-900">
                    {store.is_house
                      ? 'Plataforma'
                      : store.subscription_expires_at
                        ? `Até ${formatDate(store.subscription_expires_at)}`
                        : 'Sem data'}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Criada</p>
                  <p className="mt-1 font-medium text-navy-900">{formatDate(store.created_at)}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
        {filtered.length === 0 && (
          <p className="px-5 py-6 text-sm text-slate-500">Sem lojas para os filtros aplicados.</p>
        )}
      </Card>

      <Modal
        open={dialog !== null}
        onClose={() => setDialog(null)}
        title={
          dialog?.type === 'limit'
            ? 'Definir limite de anúncios'
            : dialog?.type === 'renew'
              ? 'Renovar assinatura'
              : dialog?.type === 'distribution'
                ? 'Distribuição da loja'
                : dialog?.type === 'debt'
                  ? 'Cobrança da loja'
                  : dialog?.type === 'fund'
                    ? 'Fundar cofre de clientes'
                    : dialog?.type === 'house'
                    ? 'Nova loja da plataforma'
                    : 'Alterar estado da loja'
        }
        footer={
          dialog?.type === 'debt' ? (
            <Button variant="ghost" onClick={() => setDialog(null)}>
              Fechar
            </Button>
          ) : (
            <>
              <Button variant="ghost" onClick={() => setDialog(null)}>
                Cancelar
              </Button>
              <Button onClick={confirm} loading={saving}>
                Confirmar
              </Button>
            </>
          )
        }
      >
        {dialog && (
          <div className="space-y-4">
            {dialog.type === 'debt' ? (
              debtLoading ? (
                <p className="text-sm text-slate-500">A calcular obrigações…</p>
              ) : debt ? (
                <div className="space-y-3">
                  <div className="rounded-lg bg-slate-50 p-3 text-sm">
                    <p className="font-semibold text-navy-900">
                      {debt.amount.toFixed(2)} {debt.currency}
                    </p>
                    <p className="mt-1 text-xs text-slate-600">
                      {debt.overdue_count > 0
                        ? `${debt.overdue_count} obrigação(ões) em atraso`
                        : 'Sem obrigações em atraso'}
                    </p>
                  </div>
                  <p className="whitespace-pre-wrap text-sm text-slate-700">{debt.message}</p>
                  {debt.whatsapp_url ? (
                    <a
                      href={debt.whatsapp_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-700 hover:underline"
                    >
                      <MessageCircle className="h-4 w-4" /> Abrir conversa no WhatsApp
                    </a>
                  ) : (
                    <p className="text-sm font-medium text-[#be123c]">
                      O proprietário não tem telefone no perfil. Peça a atualização do contacto.
                    </p>
                  )}
                </div>
              ) : null
            ) : dialog.type === 'house' ? (
              <>
                <Field label="Nome" htmlFor="house-name">
                  <TextInput id="house-name" value={houseName} onChange={(event) => setHouseName(event.target.value)} />
                </Field>
                <Field label="Descrição" htmlFor="house-description">
                  <TextArea
                    id="house-description"
                    value={houseDescription}
                    onChange={(event) => setHouseDescription(event.target.value)}
                  />
                </Field>
                <Field label="País" htmlFor="house-country">
                  <Select id="house-country" value={houseCountry} onChange={(event) => setHouseCountry(event.target.value)}>
                    {COUNTRIES.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </Select>
                </Field>
              </>
            ) : (
              <p className="text-sm text-slate-600">
                Loja <span className="font-semibold text-navy-900">{dialog.store.name}</span>
                {dialog.type === 'fund' && (
                  <> recebe um aporte no cofre de clientes.</>
                )}
                {dialog.type === 'status' && (
                  <>
                    {' '}passa para{' '}
                    <span className="font-semibold text-navy-900">{STORE_STATUS[dialog.next].label}</span>.
                  </>
                )}
              </p>
            )}
            {error && <p className="text-sm font-medium text-rose-700">{error}</p>}
            {dialog.type === 'fund' && (
              <>
                <Field label="Valor" htmlFor="fund-amount">
                  <TextInput
                    id="fund-amount"
                    type="number"
                    min={1}
                    step="0.01"
                    value={fundAmount}
                    onChange={(event) => setFundAmount(event.target.value)}
                  />
                </Field>
                <Field label="Moeda" htmlFor="fund-currency">
                  <TextInput
                    id="fund-currency"
                    value={fundCurrency}
                    maxLength={3}
                    onChange={(event) => setFundCurrency(event.target.value.toUpperCase())}
                  />
                </Field>
                <Field label="Referência" htmlFor="fund-reference">
                  <TextInput
                    id="fund-reference"
                    value={fundReference}
                    onChange={(event) => setFundReference(event.target.value)}
                    placeholder="Aporte de capital da loja"
                  />
                </Field>
              </>
            )}
            {dialog.type === 'limit' && (
              <Field label="Máximo de anúncios ativos" htmlFor="ad-limit" hint="Entre 1 e 1000. Conta apenas anúncios ativos.">
                <TextInput
                  id="ad-limit"
                  type="number"
                  min={1}
                  max={1000}
                  value={limit}
                  onChange={(event) => setLimit(event.target.value)}
                />
              </Field>
            )}
            {dialog.type === 'renew' && (
              <Field label="Meses" htmlFor="renew-months" hint="O período é somado ao fim da assinatura atual.">
                <TextInput
                  id="renew-months"
                  type="number"
                  min={1}
                  max={24}
                  value={months}
                  onChange={(event) => setMonths(event.target.value)}
                />
              </Field>
            )}
            {dialog.type === 'distribution' && (
              <>
                <Field label="Limite diário de inícios" htmlFor="daily-cap">
                  <TextInput
                    id="daily-cap"
                    type="number"
                    min={1}
                    max={100000}
                    value={dailyCap}
                    onChange={(event) => setDailyCap(event.target.value)}
                  />
                </Field>
                {dialog.store.is_house && (
                  <p className="text-sm text-slate-600">
                    Loja da plataforma <span className="text-xs text-slate-500">(marcador permanente)</span>
                  </p>
                )}
              </>
            )}
            {dialog.type !== 'house' && dialog.type !== 'fund' && (
              <Field label="Motivo (obrigatório)" htmlFor="reason">
                <TextArea
                  id="reason"
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  placeholder="Justificação registada na auditoria."
                />
              </Field>
            )}
          </div>
        )}
      </Modal>
    </Shell>
  );
}
