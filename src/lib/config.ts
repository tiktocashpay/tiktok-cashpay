const url = (import.meta.env.VITE_SUPABASE_URL ?? '').trim();
const key = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? '').trim();
const demoFlag = (import.meta.env.VITE_DEMO_MODE ?? '').trim().toLowerCase();

export const supabaseConfig = { url, key };
export const isDemoMode = demoFlag === 'true' || demoFlag === '1';
export const isConfigured = Boolean(url && key) || isDemoMode;
export const facebookAuthEnabled = (import.meta.env.VITE_FACEBOOK_AUTH_ENABLED ?? '').trim().toLowerCase() === 'true';
const apkUrl = (import.meta.env.VITE_APK_URL ?? '').trim();
export const appDownloadUrl = apkUrl || null;
export const publicUrl = ((import.meta.env.VITE_PUBLIC_URL ?? '').trim() || `${window.location.origin}${import.meta.env.BASE_URL}`).replace(/\/$/, '');

export const SUBSCRIPTION_FEE_USD = 25;
export const SUBSCRIPTION_MONTHS = 6;
export const DEFAULT_DAILY_START_CAP = 50;
// Mantido para compatibilidade com integrações antigas.
export const JOIN_FEE_USD = SUBSCRIPTION_FEE_USD;
export const DEFAULT_COUNTRY = 'Reino Unido';
export const DEFAULT_CURRENCY = 'GBP';
export const LEGAL_VERSION = '2026-12-15';
export const MIN_PASSWORD_LENGTH = 10;
export { COUNTRIES, COUNTRY_OPTIONS, countryOption, currencyForCountry } from './countries';
export const CURRENCIES = [
  'GBP', 'USD', 'AOA', 'EUR', 'BRL', 'MZN', 'CVE', 'CNY', 'JPY', 'CAD', 'AUD',
  'CHF', 'ZAR', 'NGN', 'KES', 'GHS', 'INR', 'AED', 'SAR', 'TRY', 'MXN', 'ARS',
  'CLP', 'COP', 'PEN', 'EGP', 'MAD', 'RUB', 'KRW', 'SGD', 'HKD', 'NZD', 'SEK',
  'NOK', 'DKK', 'PLN', 'CZK', 'HUF', 'RON', 'BGN', 'ILS', 'PKR', 'BDT', 'LKR',
  'THB', 'VND', 'IDR', 'MYR', 'PHP', 'TWD', 'KZT', 'UAH',
] as const;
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
