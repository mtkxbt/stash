export type CurrencyCode = 'MMK' | 'USD' | 'JPY';

export type WarrantyUnit = 'none' | 'days' | 'months' | 'years';

export type WarrantyStatus = 'active' | 'expiring' | 'expired' | 'none';

export type ThemeMode = 'light' | 'dark';

export type SortField = 'purchaseDate' | 'expiryDate' | 'price' | 'name';

export type SortDirection = 'asc' | 'desc';

export interface ReceiptMeta {
  path: string; // Storage object key inside private `receipts` bucket: `${userId}/${fileId}.${ext}`
  name: string;
  mimeType: string;
  size: number;
  addedAt: string;
}

export interface StashItem {
  id: string;
  name: string;
  category: string;
  store: string;
  purchaseDate: string; // YYYY-MM-DD local calendar date
  price: number;
  currency: CurrencyCode;
  warrantyValue: number;
  warrantyUnit: WarrantyUnit;
  serialNumber: string;
  notes: string;
  receipt: ReceiptMeta | null;
  createdAt: string;
  updatedAt: string;
}

export interface CategoryRecord {
  id: string;
  name: string;
  isDefault: boolean;
  createdAt: string;
}

export interface AppPreferences {
  theme: ThemeMode;
  lastCurrency: CurrencyCode;
}

export interface WarrantyInfo {
  hasWarranty: boolean;
  expiryDate: string | null; // YYYY-MM-DD
  status: WarrantyStatus;
  statusLabel: string;
  daysRemaining: number | null;
  totalDays: number | null;
  remainingLabel: string;
  elapsedPercent: number; // 0..100 elapsed
  remainingPercent: number; // 0..100 remaining
  durationLabel: string;
}

export interface FilterState {
  query: string;
  currency: 'ALL' | CurrencyCode;
  status: 'ALL' | WarrantyStatus;
  category: string | null;
  sortField: SortField;
  sortDirection: SortDirection;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}

export const CURRENCIES: CurrencyCode[] = ['MMK', 'USD', 'JPY'];

export const MAX_RECEIPT_SIZE_BYTES = 15 * 1024 * 1024; // 15 MB

export const ALLOWED_RECEIPT_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
  'application/pdf',
];

export function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const rand = Math.floor(Math.random() * 16);
    const value = char === 'x' ? rand : (rand & 0x3) | 0x8;
    return value.toString(16);
  });
}
