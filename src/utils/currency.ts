import { CurrencyCode } from '../types';

export const EXCHANGE_RATES_TO_INR: Record<CurrencyCode, number> = {
  INR: 1,
  USD: 84.5,
  EUR: 91.2,
  GBP: 106.8,
};

export const CURRENCY_SYMBOLS: Record<CurrencyCode, string> = {
  INR: '₹',
  USD: '$',
  EUR: '€',
  GBP: '£',
};

export function convertToINR(amount: number, currency: CurrencyCode): number {
  const rate = EXCHANGE_RATES_TO_INR[currency] ?? 1;
  return Math.round(amount * rate * 100) / 100;
}

export function convertFromINR(amountInINR: number, targetCurrency: CurrencyCode): number {
  const rate = EXCHANGE_RATES_TO_INR[targetCurrency] ?? 1;
  return Math.round((amountInINR / rate) * 100) / 100;
}

export function formatCurrency(amount: number, currency: CurrencyCode = 'INR'): string {
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  if (currency === 'INR') {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(safeAmount);
  }
  const localeMap: Record<Exclude<CurrencyCode, 'INR'>, string> = {
    USD: 'en-US',
    EUR: 'en-IE',
    GBP: 'en-GB',
  };
  return new Intl.NumberFormat(localeMap[currency], {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safeAmount);
}

export function formatExchangeBadge(currency: CurrencyCode): string {
  if (currency === 'INR') return '1 INR = ₹1.00';
  return `1 ${currency} = ₹${EXCHANGE_RATES_TO_INR[currency].toFixed(2)}`;
}
