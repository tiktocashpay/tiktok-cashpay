import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ExternalLink, FileText } from 'lucide-react';
import type { JoinPayment as Payment } from '../../types';
import { api } from '../../lib/api';
import { COMMUNITY_STATUS, JOIN_STATUS, formatDate, formatDateTime, formatMoney, formatUsd } from '../../lib/format';
import { formatAccountNumber } from '../../lib/masks';
import { isProofPurged, proofFileName, proofStatusLabel } from '../../lib/proofs';
import { useToast } from '../../lib/toast';
import { Shell } from '../../components/Shell';
import { Alert, Badge, Button, Card, EmptyState, Field, Modal, PageHeader, TableSkeleton, TextArea } from '../../components/ui';

function localAmount(payment: Payment) {
  if (payment.amount_local != null && payment.local_currency) {
    return formatMoney(payment.amount_local, payment.local_currency);
  }
  return formatUsd(payment.amount_usd);
}

function baseAmount(payment: Payment) {
  return payment.local_currency && payment.local_currency !== 'USD'
    ? `${formatUsd(payment.amount_usd)} base`
    : null;
}

export function AdminPayments() {
  const { push } = useToast();
  const [searchParams] = useSearchParams();
  const storeFilter = searchParams.get('loja');
  const [payments, setPayments] = useState<Payment[] | null>(null);
  const [selected, setSelected] = useState<Payment | null>(null);
  const [decision, setDecision] = useState<'confirmed' | 'rejected'>('confirmed');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [checks, setChecks] = useState({ reference: false, amount: false, destination: false, proof: false });

  async function reload() {
    setPayments(await api.adminJoinPayments());
  }

  async function openProof(payment: Payment) {
    if (!payment.proof_path) return;
    if (isProofPurged(payment.proof_path)) {
      push('Comprovativo eliminado após 3 dias por política de retenção. O histórico permanece disponível.', 'error');
      return;
    }
    try {
      const url = await api.proofUrl(payment.proof_path);
      if (!url) {
        push('Pré-visualização disponível apenas com armazenamento configurado.', 'error');
        return;
      }
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      push(err instanceof Error ? err.message : 'Não foi possível abrir o comprovativo.', 'error');
    }
  }

  useEffect(() => {
    reload().catch(() => setPayments([]));
  }, []);

  function open(payment: Payment, next: 'confirmed' | 'rejected') {
    setSelected(payment);
    setDecision(next);
    setReason('');
    setError('');
    setChecks({ reference: false, amount: false, destination: false, proof: false });
  }

  async function confirm() {
    if (!selected) return;
    setError('');
    setSaving(true);
    try {
      await api.reviewJoinPayment(selected.id, decision, reason);
      push(decision === 'confirmed' ? 'Pagamento confirmado e loja ativada.' : 'Pedido rejeitado.', 'success');
      setSelected(null);
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Operação não concluída.');
    } finally {
      setSaving(false);
    }
  }

  if (payments === null) {
    return (
      <Shell>
        <TableSkeleton columns={8} rows={5} />
      </Shell>
    );
  }

  const visiblePayments = storeFilter
    ? payments.filter((payment) => payment.store_id === storeFilter)
    : payments;
  const filteredStoreName = storeFilter ? visiblePayments[0]?.store_name : null;
  const pending = visiblePayments.filter((p) => ['proof_submitted', 'under_review'].includes(p.status));
  const overdue = pending.filter(
    (payment) => payment.review_due_at && new Date(payment.review_due_at).getTime() < Date.now(),
  );

  function renderPaymentActions(payment: Payment) {
    return ['proof_submitted', 'under_review'].includes(payment.status) ? (
      <div className="flex flex-col gap-1">
        <Button size="sm" onClick={() => open(payment, 'confirmed')}>
          Confirmar
        </Button>
        <Button size="sm" variant="secondary" onClick={() => open(payment, 'rejected')}>
          Rejeitar
        </Button>
      </div>
    ) : (
      <span className="text-xs text-slate-500">
        {payment.reviewed_by ? `${payment.reviewed_by} · ${formatDate(payment.reviewed_at)}` : '—'}
      </span>
    );
  }

  return (
    <Shell>
      <PageHeader
        eyebrow="Financeiro"
        title="Assinaturas"
        description="Verificação de pagamentos. Confirme apenas com evidência verificável — o comprovativo enviado não equivale a pagamento confirmado."
      />

      {storeFilter && (
        <div className="mt-4">
          <Alert tone="info">
            A mostrar pagamentos de <strong>{filteredStoreName ?? 'uma loja'}</strong>.{' '}
            <Link to="/admin/pagamentos" className="font-semibold underline">
              Ver todos
            </Link>
          </Alert>
        </div>
      )}

      {pending.length > 0 && (
        <div className="mt-4">
          <Alert tone="warning">{pending.length} pedido(s) à espera de verificação.</Alert>
        </div>
      )}
      {overdue.length > 0 && (
        <div className="mt-2">
          <Alert tone="danger">
            {overdue.length} pedido(s) ultrapassaram o prazo de validação definido pela administração.
          </Alert>
        </div>
      )}

      {visiblePayments.length === 0 ? (
        <div className="mt-6">
          <EmptyState
            title={storeFilter ? 'Sem assinaturas para esta loja' : 'Sem assinaturas registadas'}
            description={
              storeFilter
                ? 'Não existem pagamentos de assinatura associados a esta loja.'
                : 'Quando uma loja submeter o comprovativo, o pedido aparece aqui para verificação.'
            }
          />
        </div>
      ) : (
      <Card className="mt-6 overflow-hidden">
        <div className="hidden md:block table-wrap">
          <table className="w-full min-w-[1080px]">
            <thead className="bg-slate-50">
              <tr>
                <th className="th">Loja</th>
                <th className="th">Plano</th>
                <th className="th">Montante local</th>
                <th className="th">Referência</th>
                <th className="th">Comprovativo</th>
                <th className="th">Comunidade</th>
                <th className="th">Conta</th>
                <th className="th">Período</th>
                <th className="th">Estado</th>
                <th className="th">Ações</th>
              </tr>
            </thead>
            <tbody>
              {visiblePayments.map((payment) => (
                <tr key={payment.id}>
                  <td className="td font-medium">{payment.store_name}</td>
                  <td className="td text-xs text-slate-600">{payment.plan_code || '—'}</td>
                  <td className="td font-semibold">
                    <p>{localAmount(payment)}</p>
                    {baseAmount(payment) && <p className="text-xs font-normal text-slate-500">{baseAmount(payment)}</p>}
                  </td>
                  <td className="td whitespace-nowrap">
                    <p>{payment.reference || '—'}</p>
                    <p className="text-xs text-slate-500">{formatDate(payment.paid_on)}</p>
                  </td>
                  <td className="td">
                    {payment.proof_path && !isProofPurged(payment.proof_path) ? (
                      <button
                        type="button"
                        onClick={() => void openProof(payment)}
                        className="flex max-w-[160px] items-center gap-1 text-xs text-navy-800 hover:underline"
                      >
                        <FileText className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{proofFileName(payment.proof_path)}</span>
                      </button>
                    ) : (
                      <span className="text-xs text-slate-500">{payment.proof_path ? proofStatusLabel(payment.proof_path) : '—'}</span>
                    )}
                  </td>
                  <td className="td">
                    {payment.community_status ? (
                      <Badge
                        label={COMMUNITY_STATUS[payment.community_status].label}
                        tone={COMMUNITY_STATUS[payment.community_status].tone}
                      />
                    ) : (
                      <span className="text-xs text-slate-500">—</span>
                    )}
                  </td>
                  <td className="td text-xs">
                    <p className="font-medium text-navy-900">{payment.bank_name || '—'}</p>
                    <p className="text-slate-500">
                      {payment.bank_currency || '—'}
                      {payment.bank_account_number ? ` · ${formatAccountNumber(payment.bank_account_number)}` : ''}
                    </p>
                  </td>
                  <td className="td text-xs text-slate-500">
                    {payment.period_start && payment.period_end
                      ? `${formatDate(payment.period_start)} — ${formatDate(payment.period_end)}`
                      : `${payment.period_months ?? 6} meses`}
                  </td>
                  <td className="td">
                    <Badge label={JOIN_STATUS[payment.status].label} tone={JOIN_STATUS[payment.status].tone} />
                  </td>
                  <td className="td">{renderPaymentActions(payment)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="divide-y divide-slate-100 md:hidden">
          {visiblePayments.map((payment) => (
            <div key={payment.id} className="p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate font-semibold text-navy-900">{payment.store_name}</p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {localAmount(payment)} · {payment.plan_code || '—'}
                  </p>
                  {baseAmount(payment) && <p className="text-xs text-slate-500">{baseAmount(payment)}</p>}
                </div>
                <Badge label={JOIN_STATUS[payment.status].label} tone={JOIN_STATUS[payment.status].tone} />
              </div>
              <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 text-xs">
                <div>
                  <p className="text-slate-500">Referência</p>
                  <p className="mt-1 font-medium text-navy-900">{payment.reference || '—'}</p>
                  <p className="text-slate-500">{formatDate(payment.paid_on)}</p>
                </div>
                <div>
                  <p className="text-slate-500">Conta</p>
                  <p className="mt-1 font-medium text-navy-900">{payment.bank_name || '—'}</p>
                  <p className="text-slate-500">
                    {payment.bank_currency || '—'}
                    {payment.bank_account_number ? ` · ${formatAccountNumber(payment.bank_account_number)}` : ''}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Período</p>
                  <p className="mt-1 font-medium text-navy-900">
                    {payment.period_start && payment.period_end
                      ? `${formatDate(payment.period_start)} — ${formatDate(payment.period_end)}`
                      : `${payment.period_months ?? 6} meses`}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Comprovativo</p>
                  {payment.proof_path && !isProofPurged(payment.proof_path) ? (
                    <button
                      type="button"
                      onClick={() => void openProof(payment)}
                      className="mt-1 flex max-w-full items-center gap-1 font-medium text-navy-800 hover:underline"
                    >
                      <FileText className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{proofFileName(payment.proof_path)}</span>
                    </button>
                  ) : (
                    <p className="mt-1 text-slate-500">{proofStatusLabel(payment.proof_path)}</p>
                  )}
                </div>
                <div>
                  <p className="text-slate-500">Comunidade</p>
                  {payment.community_status ? (
                    <div className="mt-1">
                      <Badge
                        label={COMMUNITY_STATUS[payment.community_status].label}
                        tone={COMMUNITY_STATUS[payment.community_status].tone}
                      />
                    </div>
                  ) : (
                    <p className="mt-1 text-slate-500">—</p>
                  )}
                </div>
              </div>
              <div className="mt-3 border-t border-slate-100 pt-3">{renderPaymentActions(payment)}</div>
            </div>
          ))}
        </div>
      </Card>
      )}

      <Modal
        open={selected !== null}
        onClose={() => setSelected(null)}
        title={decision === 'confirmed' ? 'Confirmar assinatura' : 'Rejeitar assinatura'}
        footer={
          <>
            <Button variant="ghost" onClick={() => setSelected(null)}>
              Cancelar
            </Button>
            <Button
              onClick={confirm}
              loading={saving}
              variant={decision === 'rejected' ? 'danger' : 'primary'}
              disabled={decision === 'confirmed' && !Object.values(checks).every(Boolean)}
            >
              {decision === 'confirmed' ? 'Confirmar e ativar loja' : 'Rejeitar pedido'}
            </Button>
          </>
        }
      >
        {selected && (
          <div className="space-y-4 text-sm">
            <div className="rounded-lg bg-slate-50 p-3">
              <p className="font-semibold text-navy-900">{selected.store_name}</p>
              <p className="mt-1 text-xs text-slate-600">
                {localAmount(selected)} · {baseAmount(selected) ? `${baseAmount(selected)} · ` : ''}Plano {selected.plan_code || '—'} · Ref. {selected.reference || '—'} ·{' '}
                {formatDate(selected.paid_on)} · Submetido {formatDateTime(selected.created_at)}
                {' '}· Período {selected.period_months ?? 6} meses
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Conta de destino:{' '}
                {selected.bank_name
                  ? `${selected.bank_name} · ${selected.bank_currency ?? ''} · ${selected.bank_account_number ? formatAccountNumber(selected.bank_account_number) : ''}`
                  : 'não registada'}
              </p>
              {selected.bank_holder && (
                <p className="mt-1 text-xs text-slate-500">Titular de destino: {selected.bank_holder}</p>
              )}
              <p className="mt-1 text-xs text-slate-500">
                Comprovativo: {proofStatusLabel(selected.proof_path, { missing: 'não enviado', received: proofFileName(selected.proof_path), purged: 'eliminado após 3 dias' })}
              </p>
              {selected.payment_method === 'coupon' && (
                <p className="mt-1 text-xs font-semibold text-emerald-700">
                  Isenção por cupão: {formatUsd(selected.waived_amount_usd ?? 0)} dispensados.
                </p>
              )}
              <p className="mt-1 text-xs text-slate-500">
                Comunidade:{' '}
                {selected.community_status
                  ? `${COMMUNITY_STATUS[selected.community_status].label} (${selected.members_declared ?? 0} declarados, ${selected.members_confirmed ?? '—'} confirmados)`
                  : 'não indicada'}
              </p>
              {selected.proof_path && !isProofPurged(selected.proof_path) && (
                <button
                  type="button"
                  onClick={() => void openProof(selected)}
                  className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-navy-800 hover:underline"
                >
                  <ExternalLink className="h-3.5 w-3.5" /> Abrir comprovativo
                </button>
              )}
            </div>
            {decision === 'confirmed' &&
              selected.community_status &&
              selected.community_status !== 'approved' && (
                <Alert tone="warning">
                  A loja não será ativada enquanto a comunidade não estiver aprovada. Confirme o pagamento e reveja a
                  comunidade na área de comunidade e cupões.
                </Alert>
              )}
            {decision === 'confirmed' && (
              <div className="rounded-xl border border-line bg-slate-50/80 p-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Verificações obrigatórias</p>
                <div className="mt-2 space-y-2 text-sm text-slate-700">
                  {[
                    ['reference', 'A referência e a data coincidem com o comprovativo.'],
                    ['amount', 'O montante e a moeda coincidem com o pedido.'],
                    ['destination', 'A conta de destino é a conta PUBLYX/TikTok CashPay atribuída.'],
                    ['proof', 'O comprovativo está legível e não é duplicado.'],
                  ].map(([key, label]) => (
                    <label key={key} className="flex items-start gap-2">
                      <input
                        type="checkbox"
                        checked={checks[key as keyof typeof checks]}
                        onChange={(event) => setChecks((current) => ({ ...current, [key]: event.target.checked }))}
                        className="mt-0.5 h-4 w-4 accent-navy-900"
                      />
                      <span className="text-xs leading-5">{label}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}
            {error && <p className="font-medium text-rose-700">{error}</p>}
            <Field label="Motivo da decisão (obrigatório)" htmlFor="review-reason">
              <TextArea
                id="review-reason"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                placeholder={
                  decision === 'confirmed'
                    ? 'Ex.: montante e referência confirmados no extrato da conta TikTok CashPay.'
                    : 'Ex.: comprovativo ilegível ou montante divergente.'
                }
              />
            </Field>
            <p className="text-xs text-slate-500">
              A decisão fica registada na auditoria com o seu utilizador, data e motivo.
            </p>
          </div>
        )}
      </Modal>
    </Shell>
  );
}
