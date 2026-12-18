import { DEFAULT_CURRENCY } from './config';
import type {
  AdStatus,
  CommunityStatus,
  JoinStatus,
  PayoutStatus,
  SaleStatus,
  StoreStatus,
} from '../types';

type Tone = 'neutral' | 'info' | 'success' | 'warning' | 'danger';

const TONES: Record<Tone, string> = {
  neutral: 'bg-slate-100 text-slate-700 border-slate-200',
  info: 'bg-sky-50 text-sky-800 border-sky-200',
  success: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  warning: 'bg-[#fe2c55]/10 text-[#be123c] border-[#fe2c55]/20',
  danger: 'bg-rose-50 text-rose-800 border-rose-200',
};

export function toneClass(tone: Tone) {
  return TONES[tone];
}

export const STORE_STATUS: Record<StoreStatus, { label: string; tone: Tone }> = {
  draft: { label: 'Rascunho', tone: 'neutral' },
  payment_pending: { label: 'Assinatura pendente', tone: 'warning' },
  under_review: { label: 'Assinatura em análise', tone: 'info' },
  active: { label: 'Ativa', tone: 'success' },
  suspended: { label: 'Suspensa', tone: 'danger' },
  rejected: { label: 'Rejeitada', tone: 'danger' },
  closed: { label: 'Encerrada', tone: 'neutral' },
};

export const JOIN_STATUS: Record<JoinStatus, { label: string; tone: Tone }> = {
  initiated: { label: 'Assinatura iniciada', tone: 'neutral' },
  proof_submitted: { label: 'Comprovativo enviado', tone: 'warning' },
  under_review: { label: 'Em análise', tone: 'info' },
  confirmed: { label: 'Assinatura ativa', tone: 'success' },
  rejected: { label: 'Assinatura rejeitada', tone: 'danger' },
  refunded: { label: 'Reembolsada', tone: 'neutral' },
};

export const COMMUNITY_STATUS: Record<CommunityStatus, { label: string; tone: Tone }> = {
  pending: { label: 'Comunidade por rever', tone: 'warning' },
  under_review: { label: 'Comunidade em análise', tone: 'info' },
  approved: { label: 'Comunidade aprovada', tone: 'success' },
  rejected: { label: 'Comunidade rejeitada', tone: 'danger' },
  unavailable: { label: 'Comunidade indisponível', tone: 'neutral' },
};

export const AD_STATUS: Record<AdStatus, { label: string; tone: Tone }> = {
  draft: { label: 'Rascunho', tone: 'neutral' },
  submitted: { label: 'Submetido', tone: 'info' },
  under_review: { label: 'Em revisão', tone: 'info' },
  approved: { label: 'Aprovado', tone: 'success' },
  active: { label: 'Ativo', tone: 'success' },
  paused: { label: 'Pausado', tone: 'warning' },
  rejected: { label: 'Rejeitado', tone: 'danger' },
  archived: { label: 'Arquivado', tone: 'neutral' },
};

export const PAYOUT_STATUS: Record<PayoutStatus, { label: string; tone: Tone }> = {
  draft: { label: 'Não submetida', tone: 'neutral' },
  submitted: { label: 'Submetida', tone: 'info' },
  under_review: { label: 'Em verificação', tone: 'info' },
  verified: { label: 'Verificada', tone: 'success' },
  rejected: { label: 'Rejeitada', tone: 'danger' },
  disabled: { label: 'Desativada', tone: 'neutral' },
};

export const SALE_STATUS: Record<SaleStatus, { label: string; tone: Tone }> = {
  created: { label: 'Criada', tone: 'neutral' },
  awaiting_payment: { label: 'Aguarda pagamento', tone: 'warning' },
  payment_reported: { label: 'Pagamento reportado', tone: 'info' },
  confirmed: { label: 'Confirmada', tone: 'success' },
  cancelled: { label: 'Cancelada', tone: 'neutral' },
  disputed: { label: 'Em disputa', tone: 'danger' },
};

export function formatMoney(amount: number, currency = DEFAULT_CURRENCY) {
  const value = Number.isFinite(amount) ? amount : 0;
  try {
    return new Intl.NumberFormat('pt-PT', {
      style: 'currency',
      currency,
      maximumFractionDigits: 2,
    }).format(value);
  } catch {
    return `${value.toFixed(2)} ${currency}`;
  }
}

export function formatUsd(amount: number) {
  return formatMoney(amount, 'USD');
}

export function formatDate(value: string | null | undefined) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('pt-PT', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function formatDateTime(value: string | null | undefined) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('pt-PT', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function relativeTime(value: string) {
  const diff = Date.now() - new Date(value).getTime();
  const minutes = Math.round(diff / 60000);
  if (minutes < 1) return 'agora';
  if (minutes < 60) return `há ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `há ${hours} h`;
  const days = Math.round(hours / 24);
  if (days < 30) return `há ${days} d`;
  return formatDate(value);
}

export function slugify(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 48);
}
