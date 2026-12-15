const url = (import.meta.env.VITE_SUPABASE_URL ?? '').trim();
const key = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? '').trim();
const demoFlag = (import.meta.env.VITE_DEMO_MODE ?? '').trim().toLowerCase();

export const supabaseConfig = { url, key };
export const isDemoMode = demoFlag === 'true' || demoFlag === '1';
export const isConfigured = Boolean(url && key) || isDemoMode;
export const appDownloadUrl = url ? `${url}/storage/v1/object/public/downloads/publyx.apk` : null;
export const publicUrl = ((import.meta.env.VITE_PUBLIC_URL ?? '').trim() || window.location.origin).replace(/\/$/, '');

export const SUBSCRIPTION_FEE_USD = 25;
export const SUBSCRIPTION_MONTHS = 6;
export const DEFAULT_DAILY_START_CAP = 50;
// Mantido para compatibilidade com integrações antigas.
export const JOIN_FEE_USD = SUBSCRIPTION_FEE_USD;
export const DEFAULT_CURRENCY = 'AOA';
export const COUNTRIES = ['Angola', 'Moçambique', 'Portugal', 'Brasil', 'Cabo Verde'] as const;
export const CURRENCIES = ['AOA', 'USD', 'EUR', 'BRL', 'MZN', 'CVE'] as const;
const COUNTRY_CURRENCY: Record<string, string> = {
  Angola: 'AOA',
  'Moçambique': 'MZN',
  Portugal: 'EUR',
  Brasil: 'BRL',
  'Cabo Verde': 'CVE',
};
export function currencyForCountry(country: string) {
  return COUNTRY_CURRENCY[country] ?? DEFAULT_CURRENCY;
}
export const CATEGORIES = [
  'Comércio',
  'Serviços',
  'Tecnologia',
  'Formação',
  'Imobiliário',
  'Restauração',
  'Saúde',
  'Entretenimento',
] as const;
