import { useEffect, useMemo, useState } from 'react';
import { ExternalLink, FileText, MessageCircle, ShieldAlert, ShieldCheck } from 'lucide-react';
import type { AdminExternalAds as AdminExternalAdsData, ExternalAdRequest, ValidationSettings } from '../../types';
import { api } from '../../lib/api';
import { formatDate, formatMoney } from '../../lib/format';
import { useAuth } from '../../lib/auth';
import { isProofPurged, proofStatusLabel } from '../../lib/proofs';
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
  Spinner,
  TextArea,
  TextInput,
} from '../../components/ui';

const PAYMENT_LABEL: Record<ExternalAdRequest['payment_status'], string> = {
  pending: 'Sem pagamento',
  declared: 'Aguarda gestor',
  confirmed: 'Confirmado',
  rejected: 'Rejeitado',
};

const PAYMENT_TONE: Record<ExternalAdRequest['payment_status'], 'neutral' | 'warning' | 'success' | 'danger'> = {
  pending: 'neutral',
  declared: 'warning',
  confirmed: 'success',
  rejected: 'danger',
};

const AD_LABEL: Record<ExternalAdRequest['ad_status'], string> = {
  pending: 'Em moderação',
  approved: 'Aprovado',
  rejected: 'Rejeitado',
};

function phoneLink(phone: string | null, text: string) {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, '');
  if (!digits) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

export function AdminExternalAds() {
  const { user } = useAuth();
  const { push } = useToast();
  const [data, setData] = useState<AdminExternalAdsData | null>(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<'requests' | 'settings' | 'suspensions'>('requests');
  const [query, setQuery] = useState('');
  const [saving, setSaving] = useState(false);
  const [review, setReview] = useState<{ row: ExternalAdRequest; decision: 'approved' | 'rejected' } | null>(null);
  const [reason, setReason] = useState('');
  const [suspend, setSuspend] = useState<ExternalAdRequest | null>(null);
  const [suspendDays, setSuspendDays] = useState('10');
  const [suspendReason, setSuspendReason] = useState('');
  const [validation, setValidation] = useState<ValidationSettings | null>(null);
  const [planLimits, setPlanLimits] = useState<Record<string, { limit: string; redotpay: boolean }>>({});

  async function reload() {
    const row = await api.adminExternalAds();
    setData(row);
    setValidation(row.settings);
    setPlanLimits(
      Object.fromEntries(
        row.plans.map((plan) => [
          plan.code,
          { limit: String(plan.external_ad_limit), redotpay: plan.external_redotpay },
        ]),
      ),
    );
  }

  useEffect(() => {
    reload().catch((err) => setError(err instanceof Error ? err.message : 'Não foi possível carregar.'));
  }, []);

  const requests = useMemo(() => {
    const term = query.trim().toLowerCase();
    return (data?.requests ?? []).filter((row) => {
      if (!term) return true;
      return [row.code, row.company_name, row.contact_name, row.contact_email, row.manager?.owner_name, row.manager?.store_name]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(term));
    });
  }, [data, query]);

  const pendingModeration = (data?.requests ?? []).filter(
    (row) => row.ad_status === 'pending' && row.status === 'submitted' && row.payment_status !== 'rejected',
  );
  const pendingPayment = (data?.requests ?? []).filter((row) => row.payment_status === 'declared');
  const overdue = (data?.requests ?? []).filter(
    (row) => row.payment_status !== 'rejected' && (row.overdue_payment || row.overdue_review),
  );

  async function openProof(row: ExternalAdRequest) {
    if (!row.proof_path) return;
    if (isProofPurged(row.proof_path)) {
      push('Comprovativo eliminado após 3 dias por política de retenção. O histórico permanece disponível.', 'error');
      return;
    }
    try {
      const url = await api.externalAdProofUrl(row.proof_path);
      if (!url) {
        push('Pré-visualização disponível apenas com armazenamento configurado.', 'error');
        return;
      }
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      push(err instanceof Error ? err.message : 'Não foi possível abrir o comprovativo.', 'error');
    }
  }

  async function submitReview() {
    if (!review) return;
    setSaving(true);
    try {
      await api.adminReviewExternalAd(review.row.id, review.decision, reason);
      setReview(null);
      setReason('');
      await reload();
      push(review.decision === 'approved' ? 'Anúncio externo aprovado e ativo.' : 'Anúncio externo rejeitado.', 'success');
    } catch (err) {
      push(err instanceof Error ? err.message : 'Não foi possível concluir.', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function submitSuspend() {
    if (!suspend?.manager) return;
    setSaving(true);
    try {
      await api.adminSuspendUser(suspend.manager.owner_id, Number(suspendDays), suspendReason);
      setSuspend(null);
      setSuspendReason('');
      await reload();
      push('Gestor suspenso.', 'success');
    } catch (err) {
      push(err instanceof Error ? err.message : 'Não foi possível suspender.', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function saveValidation() {
    if (!validation) return;
    setSaving(true);
    try {
      const row = await api.adminSaveValidationSettings(validation);
      setValidation(row);
      await reload();
      push('Prazos atualizados.', 'success');
    } catch (err) {
      push(err instanceof Error ? err.message : 'Não foi possível guardar os prazos.', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function savePlan(code: string) {
    const row = planLimits[code];
    if (!row) return;
    setSaving(true);
    try {
      await api.adminSaveExternalPlanLimits(code, Number(row.limit), row.redotpay);
      await reload();
      push('Limite do plano atualizado.', 'success');
    } catch (err) {
      push(err instanceof Error ? err.message : 'Não foi possível guardar o limite.', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function lift(id: string) {
    setSaving(true);
    try {
      await api.adminLiftSuspension(id);
      await reload();
      push('Suspensão levantada.', 'success');
    } catch (err) {
      push(err instanceof Error ? err.message : 'Não foi possível levantar a suspensão.', 'error');
    } finally {
      setSaving(false);
    }
  }

  if (!data) {
    return (
      <Shell>
        {error ? <Alert tone="danger">{error}</Alert> : <Spinner />}
      </Shell>
    );
  }

  return (
    <Shell>
      <PageHeader
        eyebrow="Operação"
        title="Publicidade externa"
        description="Pedidos de empresas, aprovação de anúncios, pagamentos, limites por plano e prazos de validação."
      />

      <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Em moderação</p>
          <p className="mt-1 text-2xl font-bold text-navy-900">{pendingModeration.length}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Pagamentos por confirmar</p>
          <p className="mt-1 text-2xl font-bold text-navy-900">{pendingPayment.length}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Prazos ultrapassados</p>
          <p className="mt-1 text-2xl font-bold text-navy-900">{overdue.length}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Adesões em atraso</p>
          <p className="mt-1 text-2xl font-bold text-navy-900">{data.store_requests_overdue}</p>
        </Card>
      </div>

      {overdue.length > 0 && (
        <div className="mt-4">
          <Alert tone="warning">
            {overdue.length} pedido(s) externos com prazo ultrapassado. Contacte o gestor por WhatsApp para regularizar.
          </Alert>
        </div>
      )}

      <div className="mt-6 flex flex-wrap gap-2">
        {[
          ['requests', 'Pedidos'],
          ['settings', 'Limites e prazos'],
          ['suspensions', 'Suspensões'],
        ].map(([value, label]) => (
          <button
            key={value}
            type="button"
            onClick={() => setTab(value as typeof tab)}
            className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
              tab === value ? 'bg-navy-950 text-white' : 'bg-white text-slate-600 ring-1 ring-line hover:text-navy-900'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'requests' && (
        <Card className="mt-5 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-4">
            <h2 className="font-semibold text-navy-900">Solicitações recebidas</h2>
            <div className="w-full sm:w-64">
              <TextInput
                placeholder="Filtrar por empresa, gestor ou código"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </div>
          </div>
          {requests.length === 0 ? (
            <div className="p-5">
              <EmptyState title="Sem pedidos" description="Ainda não há solicitações de publicidade externa." />
            </div>
          ) : (
            <div className="divide-y divide-line">
              {requests.map((row) => {
                const wa = phoneLink(
                  row.manager?.owner_phone ?? null,
                  `Olá ${row.manager?.owner_name ?? ''}, a TikTok CashPay precisa da confirmação do pagamento externo ${row.code} (${row.company_name}).`,
                );
                return (
                  <div key={row.id} className="grid gap-4 p-4 xl:grid-cols-[1.3fr_0.9fr_0.8fr]">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-navy-900">{row.company_name}</span>
                        <Badge label={PAYMENT_LABEL[row.payment_status]} tone={PAYMENT_TONE[row.payment_status]} />
                        <Badge
                          label={AD_LABEL[row.ad_status]}
                          tone={row.ad_status === 'approved' ? 'success' : row.ad_status === 'rejected' ? 'danger' : 'warning'}
                        />
                        {row.overdue_review && <Badge label="Revisão em atraso" tone="danger" />}
                        {row.overdue_payment && <Badge label="Pagamento em atraso" tone="danger" />}
                      </div>
                      <p className="mt-1 text-sm text-slate-600">{row.products_description}</p>
                      <p className="mt-1 text-xs text-slate-500">
                        {row.code} · {row.contact_name} · {row.contact_email} · {row.location}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-3 text-xs font-semibold text-navy-800">
                        <a
                          href={row.video_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 underline"
                        >
                          <ExternalLink className="h-3.5 w-3.5" /> Conteúdo
                        </a>
                        {row.proof_path && !isProofPurged(row.proof_path) ? (
                          <button
                            type="button"
                            onClick={() => openProof(row)}
                            className="inline-flex items-center gap-1 underline"
                          >
                            <FileText className="h-3.5 w-3.5" /> Comprovativo
                          </button>
                        ) : row.proof_path ? (
                          <span className="text-xs text-slate-500">{proofStatusLabel(row.proof_path)}</span>
                        ) : null}
                        {row.ad_id && (
                          <a href={`/anuncio/${row.ad_id}`} className="inline-flex items-center gap-1 underline">
                            Abrir anúncio
                          </a>
                        )}
                      </div>
                    </div>
                    <div className="text-sm">
                      <p className="font-semibold text-navy-900">{row.manager?.store_name}</p>
                      <p className="text-slate-600">
                        {row.manager?.owner_name} · {row.manager?.plan_code}
                      </p>
                      <p className="text-xs text-slate-500">{row.manager?.owner_email}</p>
                      {wa && (
                        <a
                          href={wa}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 underline"
                        >
                          <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
                        </a>
                      )}
                      <p className="mt-2 text-xs text-slate-500">
                        {formatMoney(row.amount, row.currency)} · {row.payment_method?.label ?? 'Sem método'}
                      </p>
                      <p className="text-xs text-slate-500">Ref. {row.payment_reference ?? '—'}</p>
                    </div>
                    <div className="flex flex-col gap-2">
                      {row.ad_status === 'pending' && row.status === 'submitted' && row.payment_status !== 'rejected' && (
                        <>
                          <Button
                            size="sm"
                            onClick={() => {
                              setReason('Conteúdo validado.');
                              setReview({ row, decision: 'approved' });
                            }}
                          >
                            <ShieldCheck className="h-4 w-4" /> Aprovar anúncio
                          </Button>
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => {
                              setReason('');
                              setReview({ row, decision: 'rejected' });
                            }}
                          >
                            Rejeitar
                          </Button>
                        </>
                      )}
                      {row.ad_status === 'approved' && (
                        <p className="text-xs text-slate-500">
                          Tráfego: {row.metrics.impressions} impressões · {row.metrics.starts} inícios
                        </p>
                      )}
                      {row.manager_rejection_reason && (
                        <p className="text-xs text-rose-700">Gestor: {row.manager_rejection_reason}</p>
                      )}
                      {row.admin_rejection_reason && (
                        <p className="text-xs text-rose-700">{row.admin_rejection_reason}</p>
                      )}
                      {user?.isAdmin && row.manager && (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            setSuspend(row);
                            setSuspendDays(String(data.settings.external_payment_suspension_days));
                            setSuspendReason('');
                          }}
                        >
                          <ShieldAlert className="h-4 w-4" /> Suspender gestor
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      )}

      {tab === 'settings' && (
        <div className="mt-5 grid gap-6 xl:grid-cols-2">
          <Card className="p-5">
            <h2 className="font-semibold text-navy-900">Limites de anúncios por plano</h2>
            <p className="text-sm text-slate-600">0 significa que o plano não tem acesso ao módulo.</p>
            <div className="mt-4 space-y-3">
              {data.plans.map((plan) => {
                const row = planLimits[plan.code] ?? {
                  limit: String(plan.external_ad_limit),
                  redotpay: plan.external_redotpay,
                };
                return (
                  <div key={plan.code} className="rounded-xl border border-line p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-semibold text-navy-900">{plan.name}</p>
                        <p className="text-xs text-slate-500">{formatMoney(plan.price_usd, 'USD')} / semestre</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <TextInput
                          className="w-20"
                          inputMode="numeric"
                          value={row.limit}
                          disabled={!user?.isAdmin}
                          onChange={(event) =>
                            setPlanLimits({
                              ...planLimits,
                              [plan.code]: { ...row, limit: event.target.value.replace(/\D/g, '') },
                            })
                          }
                        />
                        <label className="flex items-center gap-1 text-xs font-medium text-slate-700">
                          <input
                            type="checkbox"
                            checked={row.redotpay}
                            disabled={!user?.isAdmin}
                            onChange={(event) =>
                              setPlanLimits({
                                ...planLimits,
                                [plan.code]: { ...row, redotpay: event.target.checked },
                              })
                            }
                          />
                          RedotPay
                        </label>
                        {user?.isAdmin && (
                          <Button size="sm" variant="secondary" onClick={() => savePlan(plan.code)} loading={saving}>
                            Guardar
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>

          <Card className="p-5">
            <h2 className="font-semibold text-navy-900">Prazos de validação</h2>
            <p className="text-sm text-slate-600">Aplicados às adesões de loja e ao módulo de publicidade externa.</p>
            {validation && (
              <div className="mt-4 space-y-4">
                <Field label="Validação de adesão de loja (horas)" htmlFor="validation-store">
                  <TextInput
                    id="validation-store"
                    inputMode="numeric"
                    value={validation.store_request_hours}
                    disabled={!user?.isAdmin}
                    onChange={(event) =>
                      setValidation({
                        ...validation,
                        store_request_hours: Number(event.target.value.replace(/\D/g, '')),
                      })
                    }
                  />
                </Field>
                <Field label="Revisão do anúncio externo (horas)" htmlFor="validation-review">
                  <TextInput
                    id="validation-review"
                    inputMode="numeric"
                    value={validation.external_ad_review_hours}
                    disabled={!user?.isAdmin}
                    onChange={(event) =>
                      setValidation({
                        ...validation,
                        external_ad_review_hours: Number(event.target.value.replace(/\D/g, '')),
                      })
                    }
                  />
                </Field>
                <Field label="Confirmação do pagamento pelo gestor (horas)" htmlFor="validation-payment">
                  <TextInput
                    id="validation-payment"
                    inputMode="numeric"
                    value={validation.external_payment_confirm_hours}
                    disabled={!user?.isAdmin}
                    onChange={(event) =>
                      setValidation({
                        ...validation,
                        external_payment_confirm_hours: Number(event.target.value.replace(/\D/g, '')),
                      })
                    }
                  />
                </Field>
                <Field label="Suspensão por incumprimento (dias)" htmlFor="validation-suspension">
                  <TextInput
                    id="validation-suspension"
                    inputMode="numeric"
                    value={validation.external_payment_suspension_days}
                    disabled={!user?.isAdmin}
                    onChange={(event) =>
                      setValidation({
                        ...validation,
                        external_payment_suspension_days: Number(event.target.value.replace(/\D/g, '')),
                      })
                    }
                  />
                </Field>
                {user?.isAdmin ? (
                  <Button onClick={saveValidation} loading={saving}>
                    Guardar prazos
                  </Button>
                ) : (
                  <Alert tone="info">Apenas administradores podem alterar os prazos.</Alert>
                )}
              </div>
            )}
          </Card>
        </div>
      )}

      {tab === 'suspensions' && (
        <Card className="mt-5 overflow-hidden">
          <div className="border-b border-line p-4">
            <h2 className="font-semibold text-navy-900">Suspensões de gestores</h2>
          </div>
          {data.suspensions.length === 0 ? (
            <div className="p-5">
              <EmptyState title="Sem suspensões" description="Não há gestores suspensos." />
            </div>
          ) : (
            <div className="divide-y divide-line">
              {data.suspensions.map((row) => (
                <div key={row.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div>
                    <p className="font-semibold text-navy-900">{row.user_name}</p>
                    <p className="text-xs text-slate-500">{row.user_email}</p>
                    <p className="mt-1 text-sm text-slate-600">{row.reason}</p>
                    <p className="text-xs text-slate-500">
                      {formatDate(row.starts_at)} → {formatDate(row.ends_at)} ·{' '}
                      {row.status === 'lifted'
                        ? 'Levantada'
                        : new Date(row.ends_at).getTime() > Date.now()
                          ? 'Ativa'
                          : 'Expirada'}
                    </p>
                  </div>
                  {row.status === 'active' && new Date(row.ends_at).getTime() > Date.now() && user?.isAdmin && (
                    <Button size="sm" variant="secondary" onClick={() => lift(row.id)} loading={saving}>
                      Levantar
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      <Modal
        open={Boolean(review)}
        onClose={() => setReview(null)}
        title={review?.decision === 'approved' ? 'Aprovar anúncio externo' : 'Rejeitar anúncio externo'}
      >
        {review && (
          <div className="space-y-4">
            <p className="text-sm text-slate-600">
              {review.decision === 'approved'
                ? 'O anúncio fica ativo e pode entrar na distribuição TikTok CashPay. O pagamento continua a aguardar confirmação do gestor.'
                : 'O anúncio não será distribuído. Indique o motivo para o gestor e a empresa.'}
            </p>
            <Field label="Motivo" htmlFor="admin-external-reason">
              <TextArea
                id="admin-external-reason"
                rows={3}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
              />
            </Field>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setReview(null)}>
                Cancelar
              </Button>
              <Button
                onClick={submitReview}
                loading={saving}
                variant={review.decision === 'rejected' ? 'danger' : 'primary'}
              >
                Confirmar
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={Boolean(suspend)} onClose={() => setSuspend(null)} title="Suspender gestor">
        {suspend?.manager && (
          <div className="space-y-4">
            <p className="text-sm text-slate-600">
              Suspender {suspend.manager.owner_name} ({suspend.manager.store_name}) por incumprimento na confirmação
              de pagamentos externos.
            </p>
            <Field label="Dias de suspensão" htmlFor="suspend-days">
              <TextInput
                id="suspend-days"
                inputMode="numeric"
                value={suspendDays}
                onChange={(event) => setSuspendDays(event.target.value.replace(/\D/g, ''))}
              />
            </Field>
            <Field label="Motivo" htmlFor="suspend-reason">
              <TextArea
                id="suspend-reason"
                rows={3}
                value={suspendReason}
                onChange={(event) => setSuspendReason(event.target.value)}
              />
            </Field>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setSuspend(null)}>
                Cancelar
              </Button>
              <Button variant="danger" onClick={submitSuspend} loading={saving}>
                Suspender
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </Shell>
  );
}
