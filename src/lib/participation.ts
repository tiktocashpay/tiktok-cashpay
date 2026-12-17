import type { DeclarationBenefitStatus, DeclarationUiStatus, ParticipationPurchaseStatus } from '../types';

type Tone = 'neutral' | 'info' | 'success' | 'warning' | 'danger';

export const DECLARATION_UI_STATUS: Record<DeclarationUiStatus, { label: string; tone: Tone }> = {
  not_eligible: { label: 'Ainda não elegível', tone: 'neutral' },
  near_limit: { label: 'Próximo do limite', tone: 'warning' },
  required: { label: 'Declaração obrigatória', tone: 'danger' },
  payment_pending: { label: 'Pagamento da declaração pendente', tone: 'info' },
  completed: { label: 'Declaração concluída', tone: 'success' },
};

export const PARTICIPATION_PURCHASE_STATUS: Record<ParticipationPurchaseStatus, { label: string; tone: Tone }> = {
  pending_payment: { label: 'Pagamento pendente', tone: 'warning' },
  active: { label: 'Participação ativa', tone: 'success' },
  completed: { label: 'Participação concluída', tone: 'neutral' },
  cancelled: { label: 'Cancelada', tone: 'danger' },
  suspended: { label: 'Suspensa', tone: 'danger' },
};

export const BENEFIT_STATUS: Record<DeclarationBenefitStatus, { label: string; tone: Tone }> = {
  pending: { label: 'Bónus pendente de loja ativa', tone: 'warning' },
  applied: { label: 'Bónus aplicado', tone: 'success' },
  expired: { label: 'Bónus expirado', tone: 'neutral' },
};

export function declarationStatusLabel(status: DeclarationUiStatus) {
  return DECLARATION_UI_STATUS[status]?.label ?? status;
}

export function participationPercent(returnAccrued: number, planValue: number) {
  if (!Number.isFinite(returnAccrued) || !Number.isFinite(planValue) || planValue <= 0) return 0;
  return Math.round((returnAccrued / planValue) * 10000) / 100;
}

export function defaultDeclarationRange(periodDays = 7) {
  const end = new Date();
  const start = new Date(end);
  start.setDate(start.getDate() - Math.max(1, periodDays) + 1);
  return { start: start.toISOString().slice(0, 10), end: end.toISOString().slice(0, 10) };
}

export function isInvoiceReference(value: string) {
  return value.trim().length >= 4;
}
