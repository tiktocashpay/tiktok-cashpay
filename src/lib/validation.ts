import type { CommunityType } from '../types';
import type { Language } from './i18n';
import { bankErrorMessage } from './formCopy.ts';
import { validateBankIdentifier } from './iban.ts';

export type VideoProvider = 'youtube' | 'vimeo' | 'tiktok' | 'file';

export interface ParsedVideo {
  provider: VideoProvider;
  id: string;
  embedUrl: string;
}

const YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'youtu.be',
  'www.youtu.be',
]);

const TIKTOK_HOSTS = new Set(['tiktok.com', 'www.tiktok.com', 'm.tiktok.com']);
const TIKTOK_SHORT_HOSTS = new Set(['vm.tiktok.com', 'vt.tiktok.com']);

export function extractFirstUrl(raw: string): string | null {
  const match = raw.match(/https?:\/\/[^\s<>"']+/i);
  return match ? match[0].replace(/[),.;!?]+$/, '') : null;
}

function youtubeId(url: URL): string | null {
  if (url.hostname === 'youtu.be' || url.hostname === 'www.youtu.be') {
    return url.pathname.split('/').filter(Boolean)[0] ?? null;
  }
  const v = url.searchParams.get('v');
  if (v) return v;
  const match = url.pathname.match(/\/(embed|shorts|live)\/([A-Za-z0-9_-]{6,})/);
  return match ? match[2] : null;
}

function vimeoId(url: URL): string | null {
  const match = url.pathname.match(/\/(\d{6,})/);
  return match ? match[1] : null;
}

function tiktokId(url: URL): string | null {
  const path = url.pathname.replace(/\/+$/, '');
  const match =
    path.match(/\/@[^/]+\/video\/(\d{10,25})/) ??
    path.match(/\/v\/(\d{10,25})\.html/) ??
    path.match(/\/(?:embed\/v2|player\/v1)\/(\d{10,25})/);
  return match ? match[1] : null;
}

export function isTikTokShortUrl(raw: string): boolean {
  const value = extractFirstUrl(raw);
  if (!value) return false;
  try {
    return TIKTOK_SHORT_HOSTS.has(new URL(value).hostname.toLowerCase());
  } catch {
    return false;
  }
}

async function tiktokOembedId(value: string): Promise<string | null> {
  try {
    const response = await fetch(
      `https://www.tiktok.com/oembed?url=${encodeURIComponent(value)}`,
      { headers: { Accept: 'application/json' } },
    );
    if (!response.ok) return null;
    const data = (await response.json()) as { embed_product_id?: unknown };
    const id = String(data.embed_product_id ?? '');
    return /^\d{10,25}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

export async function resolveVideoUrl(raw: string): Promise<string | null> {
  const value = extractFirstUrl(raw);
  if (!value) return null;
  if (!isTikTokShortUrl(value)) return value;

  const candidates = [value];
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    const alternate = host === 'vt.tiktok.com' ? 'vm.tiktok.com' : host === 'vm.tiktok.com' ? 'vt.tiktok.com' : null;
    if (alternate) {
      const swapped = new URL(value);
      swapped.hostname = alternate;
      candidates.push(swapped.toString());
    }
  } catch {
    return null;
  }

  for (const candidate of candidates) {
    const id = await tiktokOembedId(candidate);
    if (id) return `https://www.tiktok.com/player/v1/${id}`;
  }
  return null;
}

export function parseVideoUrl(raw: string): ParsedVideo | null {
  const value = extractFirstUrl(raw);
  if (!value) return null;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;

  const host = url.hostname.toLowerCase();
  if (YOUTUBE_HOSTS.has(host)) {
    const id = youtubeId(url);
    if (!id || !/^[A-Za-z0-9_-]{6,}$/.test(id)) return null;
    return { provider: 'youtube', id, embedUrl: `https://www.youtube-nocookie.com/embed/${id}` };
  }
  if (host === 'vimeo.com' || host === 'www.vimeo.com' || host === 'player.vimeo.com') {
    const id = vimeoId(url);
    if (!id) return null;
    return { provider: 'vimeo', id, embedUrl: `https://player.vimeo.com/video/${id}` };
  }
  if (TIKTOK_HOSTS.has(host)) {
    const id = tiktokId(url);
    if (!id) return null;
    return { provider: 'tiktok', id, embedUrl: `https://www.tiktok.com/player/v1/${id}` };
  }
  if (/\.(mp4|webm|ogv)$/i.test(url.pathname)) {
    return { provider: 'file', id: url.pathname.split('/').pop() ?? 'video', embedUrl: url.toString() };
  }
  return null;
}

export function isEmbeddable(raw: string) {
  return parseVideoUrl(raw) !== null;
}

export interface FieldErrors {
  [field: string]: string;
}

export interface StoreInput {
  name: string;
  description: string;
  country: string;
}

export function validateStoreInput(input: StoreInput): FieldErrors {
  const errors: FieldErrors = {};
  const name = input.name.trim();
  if (name.length < 3) errors.name = 'Indique o nome da loja (mínimo 3 caracteres).';
  if (name.length > 60) errors.name = 'O nome não pode exceder 60 caracteres.';
  if (input.description.trim().length < 20)
    errors.description = 'Descreva a loja com pelo menos 20 caracteres.';
  if (!input.country) errors.country = 'Selecione o país.';
  return errors;
}

export interface CommunityInput {
  type: CommunityType | null;
  url: string;
  name: string;
  members: number;
  authorized: boolean;
  required: boolean;
  minMembers: number;
}

export function communityUrlError(type: CommunityType | null, raw: string): string | null {
  const url = raw.trim().toLowerCase();
  if (!url) return 'Cole o link de convite da comunidade.';
  if (!url.startsWith('https://') || /\s/.test(url)) return 'Use um link https:// válido, sem espaços.';
  if (type === 'whatsapp') {
    if (
      !/^https:\/\/chat\.whatsapp\.com\/[a-z0-9_-]{10,}$/.test(url) &&
      !/^https:\/\/(www\.)?whatsapp\.com\/channel\/[a-z0-9_-]{10,}$/.test(url)
    ) {
      return 'Link do WhatsApp inválido. Use um convite de grupo ou canal.';
    }
    return null;
  }
  if (type === 'telegram') {
    if (!/^https:\/\/(t\.me|telegram\.me)\/[a-z0-9_+/-]{3,}$/.test(url)) {
      return 'Link do Telegram inválido. Use um link t.me.';
    }
    return null;
  }
  return 'Escolha WhatsApp ou Telegram.';
}

export function validateCommunityInput(input: CommunityInput): FieldErrors {
  const errors: FieldErrors = {};
  const touched = Boolean(input.url.trim() || input.name.trim() || input.members > 0 || input.authorized);
  if (!input.required && !touched) return errors;
  if (!input.type) errors.community_type = 'Escolha WhatsApp ou Telegram.';
  const urlError = communityUrlError(input.type, input.url);
  if (urlError) errors.community_url = urlError;
  if (input.name.trim().length < 2) errors.community_name = 'Indique o nome da comunidade.';
  if (input.members < 1) {
    errors.community_members = 'Indique o número de membros.';
  } else if (input.members < input.minMembers) {
    errors.community_members = `A plataforma exige pelo menos ${input.minMembers} membros.`;
  }
  if (!input.authorized) errors.community_authorized = 'Confirme que tem autorização para divulgar a comunidade.';
  return errors;
}

export interface JoinProofInput {
  reference: string;
  paid_on: string;
  proof_name: string;
}

export function validateJoinProof(input: JoinProofInput): FieldErrors {
  const errors: FieldErrors = {};
  if (input.reference.trim().length < 4) errors.reference = 'Indique a referência da transferência.';
  if (!input.paid_on) {
    errors.paid_on = 'Indique a data da transferência.';
  } else if (new Date(input.paid_on).getTime() > Date.now()) {
    errors.paid_on = 'A data não pode estar no futuro.';
  }
  if (!input.proof_name) errors.proof_name = 'Anexe o comprovativo (PDF, JPG ou PNG).';
  return errors;
}

export interface AdInput {
  title: string;
  description: string;
  video_url: string;
  category: string;
  price: number;
  currency: string;
}

export function validateAdInput(input: AdInput): FieldErrors {
  const errors: FieldErrors = {};
  const title = input.title.trim();
  if (title.length < 4) errors.title = 'Indique um título com pelo menos 4 caracteres.';
  if (title.length > 80) errors.title = 'O título não pode exceder 80 caracteres.';
  if (input.description.trim().length < 15)
    errors.description = 'Descreva a oferta com pelo menos 15 caracteres.';
  if (!input.video_url.trim()) {
    errors.video_url = 'Cole o link do vídeo.';
  } else if (!isEmbeddable(input.video_url)) {
    errors.video_url = isTikTokShortUrl(input.video_url)
      ? 'Os links curtos do TikTok não revelam o vídeo. Abra o link e copie o endereço completo com /video/.'
      : 'Link não suportado. Use YouTube, Vimeo, TikTok (link completo) ou um ficheiro MP4/WebM direto.';
  }
  if (!input.category) errors.category = 'Selecione uma categoria.';
  if (!Number.isFinite(input.price) || input.price < 0)
    errors.price = 'Indique um preço válido (0 para gratuito).';
  if (!input.currency) errors.currency = 'Selecione a moeda.';
  return errors;
}

export interface PayoutInput {
  bank_name: string;
  account_holder: string;
  country: string;
  currency: string;
  account_number: string;
}

export function validatePayoutInput(input: PayoutInput, lang: Language = 'pt'): FieldErrors {
  const errors: FieldErrors = {};
  if (input.bank_name.trim().length < 3) errors.bank_name = 'Indique o banco.';
  if (input.account_holder.trim().length < 3) errors.account_holder = 'Indique o titular da conta.';
  if (!input.country) errors.country = 'Selecione o país.';
  if (!input.currency) errors.currency = 'Selecione a moeda.';
  const bank = validateBankIdentifier(input.account_number, input.country);
  if (!bank.valid) errors.account_number = bankErrorMessage(lang, bank.reason, input.country);
  return errors;
}

export function hasErrors(errors: FieldErrors) {
  return Object.keys(errors).length > 0;
}

export function normalizeReference(value: string) {
  return value.trim().toUpperCase().replace(/\s+/g, '');
}

export const PROOF_ACCEPT = '.pdf,.jpg,.jpeg,.png';
export const PROOF_MAX_BYTES = 5 * 1024 * 1024;

export function validateProofFile(file: { name: string; size: number; type: string }): string | null {
  const extension = file.name.toLowerCase().split('.').pop() ?? '';
  if (!['pdf', 'jpg', 'jpeg', 'png'].includes(extension)) {
    return 'Formato não aceite. Envie PDF, JPG ou PNG.';
  }
  if (file.size > PROOF_MAX_BYTES) return 'O ficheiro excede 5 MB.';
  if (file.type && !/^(application\/pdf|image\/(jpeg|png))$/.test(file.type)) {
    return 'Tipo de ficheiro não aceite.';
  }
  return null;
}

export interface ProfileInput {
  full_name: string;
  phone: string | null;
}

export function validateProfileInput(input: ProfileInput): FieldErrors {
  const errors: FieldErrors = {};
  const name = input.full_name.trim();
  if (name.length < 3) errors.full_name = 'Indique o nome completo (mínimo 3 caracteres).';
  if (name.length > 80) errors.full_name = 'O nome não pode exceder 80 caracteres.';
  const phone = (input.phone ?? '').replace(/\D/g, '');
  if (phone && (phone.length < 7 || phone.length > 15)) {
    errors.phone = 'Indique um telefone válido, com indicativo quando aplicável.';
  }
  return errors;
}

export interface BankAccountInput {
  country: string;
  bank_name: string;
  account_holder: string;
  currency: string;
  account_number: string;
}

export function validateBankAccountInput(input: BankAccountInput, lang: Language = 'pt'): FieldErrors {
  const errors: FieldErrors = {};
  if (!input.country) errors.country = 'Selecione o país.';
  if (!input.currency) errors.currency = 'Selecione a moeda.';
  if (input.bank_name.trim().length < 3) errors.bank_name = 'Indique o nome do banco.';
  if (input.account_holder.trim().length < 3) errors.account_holder = 'Indique o titular da conta.';
  const bank = validateBankIdentifier(input.account_number, input.country);
  if (!bank.valid) errors.account_number = bankErrorMessage(lang, bank.reason, input.country);
  return errors;
}

export interface SaleInput {
  buyer_name: string;
  amount: number;
  currency: string;
}

export function validateSaleInput(input: SaleInput): FieldErrors {
  const errors: FieldErrors = {};
  if (input.buyer_name.trim().length < 2) errors.buyer_name = 'Indique o nome do cliente.';
  if (!Number.isFinite(input.amount) || input.amount <= 0) errors.amount = 'Indique um valor maior do que zero.';
  if (!input.currency) errors.currency = 'Selecione a moeda.';
  return errors;
}
