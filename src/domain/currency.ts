import { CURRENCIES, type CurrencyCode, type StashItem } from '../types/stash';

export interface CurrencyConfig {
  code: CurrencyCode;
  name: string;
  symbol: string;
  decimals: number;
  step: string;
}

export const CURRENCY_CONFIG: Record<CurrencyCode, CurrencyConfig> = {
  MMK: {
    code: 'MMK',
    name: 'Myanmar Kyat',
    symbol: 'Ks',
    decimals: 0,
    step: '100',
  },
  USD: {
    code: 'USD',
    name: 'US Dollar',
    symbol: '$',
    decimals: 2,
    step: '0.01',
  },
  JPY: {
    code: 'JPY',
    name: 'Japanese Yen',
    symbol: '¥',
    decimals: 0,
    step: '1',
  },
};

export function formatCurrencyAmount(amount: number, currency: CurrencyCode): string {
  const config = CURRENCY_CONFIG[currency];
  const safeAmount = Number.isFinite(amount) ? amount : 0;

  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: config.decimals,
    maximumFractionDigits: config.decimals,
  }).format(safeAmount);
}

export function formatMoney(amount: number, currency: CurrencyCode): string {
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  const formatted = formatCurrencyAmount(safeAmount, currency);

  if (currency === 'MMK') {
    return `${formatted} ${CURRENCY_CONFIG[currency].symbol}`;
  }

  return `${CURRENCY_CONFIG[currency].symbol}${formatted}`;
}

export interface CurrencySummary {
  currency: CurrencyCode;
  total: number;
  count: number;
  formattedTotal: string;
}

export function groupTotalsByCurrency(items: StashItem[]): CurrencySummary[] {
  const totals: Record<CurrencyCode, { total: number; count: number }> = {
    MMK: { total: 0, count: 0 },
    USD: { total: 0, count: 0 },
    JPY: { total: 0, count: 0 },
  };

  for (const item of items) {
    if (totals[item.currency]) {
      totals[item.currency].total += Number.isFinite(item.price) ? item.price : 0;
      totals[item.currency].count += 1;
    }
  }

  return CURRENCIES.map((code) => ({
    currency: code,
    total: totals[code].total,
    count: totals[code].count,
    formattedTotal: formatMoney(totals[code].total, code),
  }));
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
