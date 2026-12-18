import { useEffect, useState } from 'react';
import { Check, ExternalLink, Pencil, Plus, X } from 'lucide-react';
import type { CommunitySettings, StoreCommunityAdminRow, StoreCoupon, StoreCouponRedemption } from '../../types';
import { api } from '../../lib/api';
import type { StoreCouponPayload } from '../../lib/backend';
import { COMMUNITY_STATUS, STORE_STATUS, formatDate, formatDateTime } from '../../lib/format';
import { useToast } from '../../lib/toast';
import { Shell } from '../../components/Shell';
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Modal,
  PageHeader,
  Select,
  Spinner,
  TextArea,
  TextInput,
} from '../../components/ui';

type Tab = 'communities' | 'coupons';
type CommunityDecision = 'approved' | 'rejected' | 'under_review';

interface CouponForm extends StoreCouponPayload {
  starts_on: string;
  ends_on: string;
}

const EMPTY_COUPON: CouponForm = {
  code: '',
  description: '',
  max_uses: 1,
  starts_at: null,
  ends_at: null,
  is_active: true,
  starts_on: '',
  ends_on: '',
};

export function AdminCommunityCoupons() {
  const { push } = useToast();
  const [tab, setTab] = useState<Tab>('communities');
  const [communities, setCommunities] = useState<StoreCommunityAdminRow[] | null>(null);
  const [coupons, setCoupons] = useState<StoreCoupon[] | null>(null);
  const [selected, setSelected] = useState<StoreCommunityAdminRow | null>(null);
  const [decision, setDecision] = useState<CommunityDecision>('approved');
  const [confirmedMembers, setConfirmedMembers] = useState('');
  const [communityReason, setCommunityReason] = useState('');
  const [communityError, setCommunityError] = useState('');
  const [communitySaving, setCommunitySaving] = useState(false);
  const [couponOpen, setCouponOpen] = useState(false);
  const [editingCoupon, setEditingCoupon] = useState<StoreCoupon | null>(null);
  const [couponForm, setCouponForm] = useState<CouponForm>({ ...EMPTY_COUPON });
  const [couponError, setCouponError] = useState('');
  const [couponSaving, setCouponSaving] = useState(false);
  const [redemptions, setRedemptions] = useState<StoreCouponRedemption[] | null>(null);
  const [communitySettings, setCommunitySettings] = useState<CommunitySettings | null>(null);
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [settingsError, setSettingsError] = useState('');

  async function reload() {
    const [communityRows, couponRows, settingsRow] = await Promise.all([
      api.adminStoreCommunities(),
      api.adminStoreCoupons(),
      api.adminCommunitySettings(),
    ]);
    setCommunities(communityRows);
    setCoupons(couponRows);
    setCommunitySettings(settingsRow);
  }

  useEffect(() => {
    reload().catch(() => {
      setCommunities([]);
      setCoupons([]);
      setCommunitySettings({ community_required: false, community_min_members: 100 });
    });
  }, []);

  function openCommunity(row: StoreCommunityAdminRow, next: CommunityDecision) {
    setSelected(row);
    setDecision(next);
    setConfirmedMembers(String(row.members_confirmed ?? row.members_declared));
    setCommunityReason('');
    setCommunityError('');
  }

  async function saveCommunity() {
    if (!selected) return;
    setCommunityError('');
    setCommunitySaving(true);
    try {
      await api.reviewStoreCommunity(
        selected.store_id,
        decision,
        confirmedMembers.trim() ? Number(confirmedMembers) : null,
        communityReason,
      );
      push(
        decision === 'approved'
          ? 'Comunidade aprovada. A loja é ativada se o pagamento estiver confirmado.'
          : decision === 'rejected'
            ? 'Comunidade rejeitada.'
            : 'Comunidade colocada em análise.',
        'success',
      );
      setSelected(null);
      await reload();
    } catch (err) {
      setCommunityError(err instanceof Error ? err.message : 'Não foi possível guardar a decisão.');
    } finally {
      setCommunitySaving(false);
    }
  }

  function startCoupon(coupon?: StoreCoupon) {
    setEditingCoupon(coupon ?? null);
    setCouponForm(
      coupon
        ? {
            id: coupon.id,
            code: coupon.code,
            description: coupon.description,
            max_uses: coupon.max_uses,
            starts_at: coupon.starts_at,
            ends_at: coupon.ends_at,
            is_active: coupon.is_active,
            starts_on: coupon.starts_at ? coupon.starts_at.slice(0, 10) : '',
            ends_on: coupon.ends_at ? coupon.ends_at.slice(0, 10) : '',
          }
        : { ...EMPTY_COUPON },
    );
    setCouponError('');
    setCouponOpen(true);
    setRedemptions(null);
    if (coupon) {
      api
        .adminStoreCouponRedemptions(coupon.id)
        .then(setRedemptions)
        .catch(() => setRedemptions([]));
    }
  }

  async function saveCoupon() {
    setCouponError('');
    setCouponSaving(true);
    try {
      await api.saveStoreCoupon({
        ...couponForm,
        code: couponForm.code.trim().toUpperCase(),
        description: couponForm.description.trim(),
        max_uses: Number(couponForm.max_uses),
        starts_at: couponForm.starts_on ? new Date(`${couponForm.starts_on}T00:00:00`).toISOString() : null,
        ends_at: couponForm.ends_on ? new Date(`${couponForm.ends_on}T23:59:59`).toISOString() : null,
      });
      push(editingCoupon ? 'Cupão atualizado.' : 'Cupão criado.', 'success');
      setCouponOpen(false);
      await reload();
    } catch (err) {
      setCouponError(err instanceof Error ? err.message : 'Não foi possível guardar o cupão.');
    } finally {
      setCouponSaving(false);
    }
  }

  async function saveCommunitySettings() {
    if (!communitySettings) return;
    setSettingsError('');
    setSettingsSaving(true);
    try {
      const saved = await api.saveCommunitySettings(
        communitySettings.community_required,
        Number(communitySettings.community_min_members),
      );
      setCommunitySettings(saved);
      push('Configuração de comunidade atualizada.', 'success');
    } catch (err) {
      setSettingsError(err instanceof Error ? err.message : 'Não foi possível guardar a configuração.');
    } finally {
      setSettingsSaving(false);
    }
  }

  if (!communities || !coupons || !communitySettings) {
    return (
      <Shell>
        <Spinner />
      </Shell>
    );
  }

  const pending = communities.filter((row) => row.status === 'pending' || row.status === 'under_review');

  return (
    <Shell>
      <PageHeader
        eyebrow="Operações"
        title="Comunidade e cupões"
        description="Reveja as comunidades declaradas pelas lojas e controle os cupões de isenção da assinatura."
        actions={
          tab === 'coupons' ? (
            <Button onClick={() => startCoupon()}>
              <Plus className="h-4 w-4" /> Novo cupão
            </Button>
          ) : undefined
        }
      />

      <Card className="mt-5 p-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-navy-900">Regra de comunidade</p>
            <p className="mt-1 text-xs text-slate-500">
              Quando obrigatória, a loja só é ativada com uma comunidade aprovada. O mínimo é usado na validação e na revisão.
            </p>
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm">
              <input
                type="checkbox"
                checked={communitySettings.community_required}
                onChange={(event) =>
                  setCommunitySettings({ ...communitySettings, community_required: event.target.checked })
                }
              />
              Obrigatória
            </label>
            <div className="w-36">
              <Field label="Mínimo de membros" htmlFor="community-min-members">
                <TextInput
                  id="community-min-members"
                  type="number"
                  value={communitySettings.community_min_members}
                  onChange={(event) =>
                    setCommunitySettings({ ...communitySettings, community_min_members: Number(event.target.value) })
                  }
                />
              </Field>
            </div>
            <Button size="sm" onClick={saveCommunitySettings} loading={settingsSaving}>Guardar</Button>
          </div>
        </div>
        {settingsError && <p className="mt-2 text-xs font-medium text-rose-700">{settingsError}</p>}
      </Card>

      <div className="mt-5 inline-flex rounded-xl border border-line bg-white p-1">
        <button
          type="button"
          onClick={() => setTab('communities')}
          className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
            tab === 'communities' ? 'bg-navy-900 text-white' : 'text-slate-600 hover:text-navy-900'
          }`}
        >
          Comunidades
          {pending.length > 0 && (
            <span className="ml-2 rounded-full bg-[#fe2c55]/10 px-1.5 py-0.5 text-[10px] text-[#be123c]">{pending.length}</span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setTab('coupons')}
          className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
            tab === 'coupons' ? 'bg-navy-900 text-white' : 'text-slate-600 hover:text-navy-900'
          }`}
        >
          Cupões
        </button>
      </div>

      {tab === 'communities' ? (
        <div className="mt-5">
          {pending.length > 0 && (
            <div className="mb-4">
              <Alert tone="warning">{pending.length} comunidade(s) à espera de decisão.</Alert>
            </div>
          )}
          {communities.length === 0 ? (
            <EmptyState
              title="Sem comunidades registadas"
              description="As comunidades aparecem aqui quando uma loja as indica no pedido de criação."
            />
          ) : (
            <Card className="overflow-hidden">
              <div className="hidden md:block table-wrap">
                <table className="w-full min-w-[1000px]">
                  <thead className="bg-slate-50">
                    <tr>
                      <th className="th">Loja</th>
                      <th className="th">Dono</th>
                      <th className="th">Comunidade</th>
                      <th className="th">Membros</th>
                      <th className="th">Estado</th>
                      <th className="th">Submetido</th>
                      <th className="th">Ações</th>
                    </tr>
                  </thead>
                  <tbody>
                    {communities.map((row) => (
                      <tr key={row.store_id}>
                        <td className="td">
                          <p className="font-medium text-navy-900">{row.store_name}</p>
                          <Badge
                            label={STORE_STATUS[row.store_status].label}
                            tone={STORE_STATUS[row.store_status].tone}
                            className="mt-1"
                          />
                        </td>
                        <td className="td text-xs text-slate-600">
                          <p>{row.owner_name}</p>
                          <p className="text-slate-500">{row.owner_email}</p>
                        </td>
                        <td className="td">
                          <p className="text-sm font-medium text-navy-900">{row.community_name || '—'}</p>
                          <p className="text-xs capitalize text-slate-500">{row.community_type}</p>
                          <a
                            href={row.community_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-1 inline-flex max-w-[220px] items-center gap-1 truncate text-xs text-navy-800 hover:underline"
                          >
                            <ExternalLink className="h-3 w-3 shrink-0" />
                            <span className="truncate">{row.community_url}</span>
                          </a>
                        </td>
                        <td className="td text-xs">
                          <p className="font-semibold text-navy-900">{row.members_declared} declarados</p>
                          <p className="text-slate-500">{row.members_confirmed ?? '—'} confirmados</p>
                          <p className="text-slate-400">mín. {row.min_members_at_creation}</p>
                        </td>
                        <td className="td">
                          <Badge label={COMMUNITY_STATUS[row.status].label} tone={COMMUNITY_STATUS[row.status].tone} />
                        </td>
                        <td className="td text-xs text-slate-500">{formatDateTime(row.submitted_at)}</td>
                        <td className="td">
                          <div className="flex flex-col gap-1">
                            {row.status !== 'approved' && (
                              <Button size="sm" onClick={() => openCommunity(row, 'approved')}>
                                <Check className="h-3.5 w-3.5" /> Aprovar
                              </Button>
                            )}
                            {row.status !== 'rejected' && (
                              <Button size="sm" variant="secondary" onClick={() => openCommunity(row, 'rejected')}>
                                <X className="h-3.5 w-3.5" /> Rejeitar
                              </Button>
                            )}
                            {row.status === 'approved' && (
                              <Button size="sm" variant="ghost" onClick={() => openCommunity(row, 'under_review')}>
                                Rever
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="divide-y divide-slate-100 md:hidden">
                {communities.map((row) => (
                  <div key={row.store_id} className="p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-navy-900">{row.store_name}</p>
                        <p className="text-xs text-slate-500">{row.owner_name}</p>
                      </div>
                      <Badge label={COMMUNITY_STATUS[row.status].label} tone={COMMUNITY_STATUS[row.status].tone} />
                    </div>
                    <div className="mt-3 space-y-1 text-xs">
                      <p className="font-medium text-navy-900">{row.community_name || '—'}</p>
                      <p className="capitalize text-slate-500">{row.community_type}</p>
                      <a
                        href={row.community_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="block truncate text-navy-800 hover:underline"
                      >
                        {row.community_url}
                      </a>
                      <p className="text-slate-500">
                        {row.members_declared} declarados · {row.members_confirmed ?? '—'} confirmados · mínimo{' '}
                        {row.min_members_at_creation}
                      </p>
                      <p className="text-slate-400">Submetido {formatDateTime(row.submitted_at)}</p>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                      {row.status !== 'approved' && (
                        <Button size="sm" onClick={() => openCommunity(row, 'approved')}>
                          Aprovar
                        </Button>
                      )}
                      {row.status !== 'rejected' && (
                        <Button size="sm" variant="secondary" onClick={() => openCommunity(row, 'rejected')}>
                          Rejeitar
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>
      ) : (
        <div className="mt-5">
          {coupons.length === 0 ? (
            <EmptyState
              title="Sem cupões"
              description="Crie um cupão para isentar a assinatura de uma loja. Cada cupão só pode ser usado pelo número de vezes definido."
              action={<Button onClick={() => startCoupon()}>Criar cupão</Button>}
            />
          ) : (
            <Card className="overflow-hidden">
              <div className="table-wrap">
                <table className="w-full min-w-[820px]">
                  <thead className="bg-slate-50">
                    <tr>
                      <th className="th">Código</th>
                      <th className="th">Descrição</th>
                      <th className="th">Utilizações</th>
                      <th className="th">Validade</th>
                      <th className="th">Estado</th>
                      <th className="th">Ações</th>
                    </tr>
                  </thead>
                  <tbody>
                    {coupons.map((coupon) => (
                      <tr key={coupon.id}>
                        <td className="td font-mono text-sm font-semibold text-navy-900">{coupon.code}</td>
                        <td className="td text-xs text-slate-600">{coupon.description || '—'}</td>
                        <td className="td text-sm">
                          <p className="font-semibold text-navy-900">
                            {coupon.used_count} / {coupon.max_uses}
                          </p>
                          <p className="text-xs text-slate-500">{coupon.remaining} restantes</p>
                        </td>
                        <td className="td text-xs text-slate-500">
                          <p>{coupon.starts_at ? formatDate(coupon.starts_at) : 'Sem início'}</p>
                          <p>{coupon.ends_at ? `até ${formatDate(coupon.ends_at)}` : 'sem fim'}</p>
                        </td>
                        <td className="td">
                          <Badge
                            label={coupon.is_active ? 'Ativo' : 'Inativo'}
                            tone={coupon.is_active ? 'success' : 'neutral'}
                          />
                        </td>
                        <td className="td">
                          <Button size="sm" variant="secondary" onClick={() => startCoupon(coupon)}>
                            <Pencil className="h-3.5 w-3.5" /> Editar
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </div>
      )}

      <Modal
        open={selected !== null}
        onClose={() => setSelected(null)}
        title={
          decision === 'approved'
            ? 'Aprovar comunidade'
            : decision === 'rejected'
              ? 'Rejeitar comunidade'
              : 'Rever comunidade'
        }
        footer={
          <>
            <Button variant="ghost" onClick={() => setSelected(null)}>
              Cancelar
            </Button>
            <Button
              onClick={() => void saveCommunity()}
              loading={communitySaving}
              variant={decision === 'rejected' ? 'danger' : 'primary'}
            >
              {decision === 'approved' ? 'Aprovar' : decision === 'rejected' ? 'Rejeitar' : 'Guardar'}
            </Button>
          </>
        }
      >
        {selected && (
          <div className="space-y-4 text-sm">
            <div className="rounded-lg bg-slate-50 p-3">
              <p className="font-semibold text-navy-900">{selected.store_name}</p>
              <p className="mt-1 text-xs text-slate-600">
                {selected.community_name} · {selected.community_type} · {selected.members_declared} declarados
              </p>
              <a
                href={selected.community_url}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1 block break-all text-xs font-semibold text-navy-800 hover:underline"
              >
                {selected.community_url}
              </a>
              <p className="mt-1 text-xs text-slate-500">
                Mínimo exigido: {selected.min_members_at_creation} membros · autorização declarada:{' '}
                {selected.authorized ? 'sim' : 'não'}
              </p>
            </div>
            {decision === 'approved' && (
              <Field label="Membros confirmados" htmlFor="confirmed-members" hint="Indique o número que conseguiu verificar.">
                <TextInput
                  id="confirmed-members"
                  type="number"
                  min={0}
                  value={confirmedMembers}
                  onChange={(event) => setConfirmedMembers(event.target.value)}
                />
              </Field>
            )}
            {communityError && <p className="font-medium text-rose-700">{communityError}</p>}
            <Field
              label={decision === 'approved' ? 'Nota (opcional)' : 'Motivo (obrigatório)'}
              htmlFor="community-reason"
            >
              <TextArea
                id="community-reason"
                value={communityReason}
                onChange={(event) => setCommunityReason(event.target.value)}
                placeholder={
                  decision === 'approved'
                    ? 'Ex.: grupo verificado, link ativo e número de membros confirmado.'
                    : 'Ex.: link inválido, comunidade sem autorização ou número de membros insuficiente.'
                }
              />
            </Field>
          </div>
        )}
      </Modal>

      <Modal
        open={couponOpen}
        onClose={() => setCouponOpen(false)}
        title={editingCoupon ? `Editar cupão ${editingCoupon.code}` : 'Novo cupão'}
        footer={
          <>
            <Button variant="ghost" onClick={() => setCouponOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={() => void saveCoupon()} loading={couponSaving}>
              Guardar cupão
            </Button>
          </>
        }
      >
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            void saveCoupon();
          }}
        >
          {couponError && <Alert tone="danger">{couponError}</Alert>}
          <Field label="Código" htmlFor="coupon-code" hint="Letras, números e hífen. É convertido em maiúsculas.">
            <TextInput
              id="coupon-code"
              value={couponForm.code}
              onChange={(event) => setCouponForm({ ...couponForm, code: event.target.value.toUpperCase() })}
              placeholder="LANÇAMENTO2026"
              disabled={Boolean(editingCoupon && editingCoupon.used_count > 0)}
              autoCapitalize="characters"
            />
          </Field>
          <Field label="Descrição" htmlFor="coupon-description">
            <TextArea
              id="coupon-description"
              value={couponForm.description}
              onChange={(event) => setCouponForm({ ...couponForm, description: event.target.value })}
              placeholder="Isenção da assinatura para as primeiras lojas."
            />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Máximo de utilizações" htmlFor="coupon-max">
              <TextInput
                id="coupon-max"
                type="number"
                min={1}
                value={couponForm.max_uses}
                onChange={(event) => setCouponForm({ ...couponForm, max_uses: Number(event.target.value) })}
                disabled={Boolean(editingCoupon && editingCoupon.used_count > 0)}
              />
            </Field>
            <Field label="Estado" htmlFor="coupon-active">
              <Select
                id="coupon-active"
                value={couponForm.is_active ? 'active' : 'inactive'}
                onChange={(event) => setCouponForm({ ...couponForm, is_active: event.target.value === 'active' })}
              >
                <option value="active">Ativo</option>
                <option value="inactive">Inativo</option>
              </Select>
            </Field>
            <Field label="Início" htmlFor="coupon-start">
              <TextInput
                id="coupon-start"
                type="date"
                value={couponForm.starts_on}
                onChange={(event) => setCouponForm({ ...couponForm, starts_on: event.target.value })}
                disabled={Boolean(editingCoupon && editingCoupon.used_count > 0)}
              />
            </Field>
            <Field label="Fim" htmlFor="coupon-end">
              <TextInput
                id="coupon-end"
                type="date"
                value={couponForm.ends_on}
                onChange={(event) => setCouponForm({ ...couponForm, ends_on: event.target.value })}
                disabled={Boolean(editingCoupon && editingCoupon.used_count > 0)}
              />
            </Field>
          </div>
          {editingCoupon && editingCoupon.used_count > 0 && (
            <Alert tone="info">
              Este cupão já foi utilizado. Por segurança, o código, o limite e as datas não podem ser alterados.
            </Alert>
          )}
          {editingCoupon && (
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Utilizações</p>
              {redemptions === null ? (
                <p className="mt-2 text-xs text-slate-500">A carregar…</p>
              ) : redemptions.length === 0 ? (
                <p className="mt-2 text-xs text-slate-500">Ainda não foi utilizado.</p>
              ) : (
                <ul className="mt-2 divide-y divide-slate-100 rounded-lg border border-line">
                  {redemptions.map((row) => (
                    <li key={row.id} className="px-3 py-2 text-xs">
                      <p className="font-medium text-navy-900">
                        {row.user_name} · {row.store_name}
                      </p>
                      <p className="text-slate-500">
                        {row.user_email} · {formatDateTime(row.redeemed_at)}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </form>
      </Modal>
    </Shell>
  );
}
