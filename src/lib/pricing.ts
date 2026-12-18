import { useEffect, useMemo, useState } from 'react';
import { api } from './api';
import { useAuth } from './auth';
import { DEFAULT_CURRENCY } from './config';
import { formatMoney, formatUsd } from './format';

export type CurrencyRates = Record<string, number>;

// Usado apenas enquanto os câmbios públicos não chegam do servidor.
export const FALLBACK_RATES: CurrencyRates = {
  USD: 1,
  GBP: 0.79,
  EUR: 0.92,
  AOA: 920,
  BRL: 5.45,
  MZN: 63.9,
  CVE: 92.5,
  CNY: 7.25,
  JPY: 157,
  CAD: 1.37,
  AUD: 1.52,
  CHF: 0.88,
  ZAR: 18.5,
  NGN: 1500,
  KES: 129,
  GHS: 15,
  INR: 83,
  AED: 3.67,
  SAR: 3.75,
  TRY: 32,
  MXN: 17,
  ARS: 900,
  CLP: 950,
  COP: 4000,
  PEN: 3.7,
  EGP: 48,
  MAD: 10,
  RUB: 90,
  KRW: 1380,
  SGD: 1.35,
  HKD: 7.8,
  NZD: 1.64,
  SEK: 10.5,
  NOK: 10.7,
  DKK: 6.9,
  PLN: 4,
  CZK: 23,
  HUF: 360,
  RON: 4.6,
  BGN: 1.8,
  ILS: 3.7,
  PKR: 278,
  BDT: 117,
  LKR: 300,
  THB: 36,
  VND: 25000,
  IDR: 16000,
  MYR: 4.7,
  PHP: 58,
  TWD: 32,
  KZT: 450,
  UAH: 41,
};

export function convertUsd(amountUsd: number, currency: string, rates: CurrencyRates): number | null {
  const rate = rates[currency.toUpperCase()];
  if (!Number.isFinite(rate) || rate <= 0) return null;
  return Math.round(amountUsd * rate * 100) / 100;
}

export function convertCurrency(
  amount: number,
  fromCurrency: string,
  toCurrency: string,
  rates: CurrencyRates,
): number | null {
  const from = rates[fromCurrency.toUpperCase()];
  const to = rates[toCurrency.toUpperCase()];
  if (!Number.isFinite(amount) || !Number.isFinite(from) || !Number.isFinite(to) || from <= 0 || to <= 0) return null;
  return Math.round((amount / from) * to * 100) / 100;
}

type CurrencyRateRows = Awaited<ReturnType<typeof api.publicCurrencyRates>>;

let ratesRequest: Promise<CurrencyRateRows> | null = null;
let ratesRequestedAt = 0;
const RATES_TTL_MS = 5 * 60 * 1000;

function loadCurrencyRates() {
  const now = Date.now();
  if (!ratesRequest || now - ratesRequestedAt > RATES_TTL_MS) {
    ratesRequestedAt = now;
    ratesRequest = api.publicCurrencyRates().catch((error) => {
      ratesRequest = null;
      ratesRequestedAt = 0;
      throw error;
    });
  }
  return ratesRequest;
}

export function useCurrencyRates(): CurrencyRates {
  const [rates, setRates] = useState<CurrencyRates>(FALLBACK_RATES);

  useEffect(() => {
    let active = true;
    loadCurrencyRates()
      .then((rows) => {
        if (!active || rows.length === 0) return;
        setRates((current) => {
          const next = { ...current };
          for (const row of rows) next[row.currency] = row.units_per_usd;
          return next;
        });
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  return rates;
}

export function usePricing() {
  const { user } = useAuth();
  const rates = useCurrencyRates();
  const currency = (user?.currency || DEFAULT_CURRENCY).toUpperCase();

  return useMemo(() => {
    function convert(amountUsd: number) {
      return convertUsd(amountUsd, currency, rates);
    }

    function format(amountUsd: number) {
      const local = convert(amountUsd);
      return local === null ? formatUsd(amountUsd) : formatMoney(local, currency);
    }

    function formatIn(amountUsd: number, targetCurrency: string) {
      const local = convertUsd(amountUsd, targetCurrency, rates);
      return local === null ? formatUsd(amountUsd) : formatMoney(local, targetCurrency);
    }

    return { currency, rates, convert, format, formatIn };
  }, [currency, rates]);
}
