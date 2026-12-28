import { supabase } from '../lib/supabase';
import {
  ALLOWED_RECEIPT_MIME_TYPES,
  generateId,
  MAX_RECEIPT_SIZE_BYTES,
  type AppPreferences,
  type CategoryRecord,
  type CurrencyCode,
  type ReceiptMeta,
  type StashItem,
  type ThemeMode,
  type WarrantyUnit,
} from '../types/stash';

const RECEIPTS_BUCKET = 'receipts';
const THEME_STORAGE_KEY = 'stash-theme';
const CURRENCY_STORAGE_KEY = 'stash-last-currency';

interface ItemRow {
  id: string;
  user_id: string;
  name: string;
  category: string;
  store: string;
  purchase_date: string;
  price: number | string;
  currency: string;
  warranty_value: number;
  warranty_unit: string;
  serial_number: string;
  notes: string;
  receipt_path: string | null;
  receipt_name: string | null;
  receipt_mime_type: string | null;
  receipt_size: number | string | null;
  receipt_added_at: string | null;
  created_at: string;
  updated_at: string;
}

interface CategoryRow {
  id: string;
  user_id: string;
  name: string;
  is_default: boolean;
  created_at: string;
}

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/heic': '.heic',
  'image/heif': '.heif',
  'application/pdf': '.pdf',
};

function getSafeExtension(file: File): string {
  const mapped = MIME_TO_EXT[file.type];
  if (mapped) return mapped;
  const match = file.name.toLowerCase().match(/\.(jpe?g|png|webp|heic|heif|pdf)$/);
  if (!match) return '.bin';
  return match[0] === '.jpeg' ? '.jpg' : match[0];
}

function getMimeType(file: File): string {
  if (ALLOWED_RECEIPT_MIME_TYPES.includes(file.type)) {
    return file.type;
  }
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.heic')) return 'image/heic';
  if (lower.endsWith('.heif')) return 'image/heif';
  return 'image/jpeg';
}

function isSafeHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function mapCategoryRow(row: CategoryRow): CategoryRecord {
  return {
    id: row.id,
    name: row.name,
    isDefault: Boolean(row.is_default),
    createdAt: row.created_at,
  };
}

function mapItemRow(row: ItemRow): StashItem {
  const currency: CurrencyCode =
    row.currency === 'MMK' || row.currency === 'JPY' ? row.currency : 'USD';
  const warrantyUnit: WarrantyUnit =
    row.warranty_unit === 'days' ||
    row.warranty_unit === 'months' ||
    row.warranty_unit === 'years'
      ? row.warranty_unit
      : 'none';

  const receipt: ReceiptMeta | null =
    row.receipt_path && row.receipt_name
      ? {
          path: row.receipt_path,
          name: row.receipt_name,
          mimeType: row.receipt_mime_type ?? 'application/octet-stream',
          size: Number(row.receipt_size ?? 0),
          addedAt: row.receipt_added_at ?? row.updated_at,
        }
      : null;

  return {
    id: row.id,
    name: row.name,
    category: row.category ?? '',
    store: row.store ?? '',
    purchaseDate: row.purchase_date,
    price: Number(row.price ?? 0),
    currency,
    warrantyValue: Number(row.warranty_value ?? 0),
    warrantyUnit,
    serialNumber: row.serial_number ?? '',
    notes: row.notes ?? '',
    receipt,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function requireClient() {
  if (!supabase) {
    throw new Error('Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.');
  }
  return supabase;
}

export function loadLocalPreferences(): AppPreferences {
  let theme: ThemeMode = 'light';
  let lastCurrency: CurrencyCode = 'USD';

  if (typeof window !== 'undefined') {
    try {
      const savedTheme = window.localStorage.getItem(THEME_STORAGE_KEY);
      if (savedTheme === 'dark' || savedTheme === 'light') {
        theme = savedTheme;
      } else if (window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
        theme = 'dark';
      }

      const savedCurrency = window.localStorage.getItem(CURRENCY_STORAGE_KEY);
      if (savedCurrency === 'MMK' || savedCurrency === 'USD' || savedCurrency === 'JPY') {
        lastCurrency = savedCurrency;
      }
    } catch {
      // ignore storage errors
    }
  }

  return { theme, lastCurrency };
}

export function saveLocalPreferences(partial: Partial<AppPreferences>): void {
  if (typeof window === 'undefined') return;
  try {
    if (partial.theme) {
      window.localStorage.setItem(THEME_STORAGE_KEY, partial.theme);
    }
    if (partial.lastCurrency) {
      window.localStorage.setItem(CURRENCY_STORAGE_KEY, partial.lastCurrency);
    }
  } catch {
    // ignore storage errors
  }
}

export async function loadUserData(
  userId: string
): Promise<{ items: StashItem[]; categories: CategoryRecord[] }> {
  const client = requireClient();

  const [itemsResult, categoriesResult] = await Promise.all([
    client
      .from('items')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false }),
    client
      .from('categories')
      .select('*')
      .eq('user_id', userId)
      .order('name', { ascending: true }),
  ]);

  if (itemsResult.error) throw new Error(itemsResult.error.message);
  if (categoriesResult.error) throw new Error(categoriesResult.error.message);

  return {
    items: ((itemsResult.data ?? []) as ItemRow[]).map(mapItemRow),
    categories: ((categoriesResult.data ?? []) as CategoryRow[]).map(mapCategoryRow),
  };
}

export async function saveItem(
  userId: string,
  item: StashItem,
  receiptFile?: File | null,
  removeReceiptPath?: string | null
): Promise<StashItem> {
  const client = requireClient();
  let nextReceipt: ReceiptMeta | null = item.receipt;
  let uploadedPath: string | null = null;

  if (receiptFile) {
    if (receiptFile.size > MAX_RECEIPT_SIZE_BYTES) {
      throw new Error('Receipt file must be under 15 MB.');
    }

    const mimeType = getMimeType(receiptFile);
    const ext = getSafeExtension(receiptFile);
    const storagePath = `${userId}/${generateId()}${ext}`;

    const { error: uploadError } = await client.storage
      .from(RECEIPTS_BUCKET)
      .upload(storagePath, receiptFile, {
        contentType: mimeType,
        upsert: false,
      });

    if (uploadError) {
      throw new Error(uploadError.message);
    }

    uploadedPath = storagePath;
    nextReceipt = {
      path: storagePath,
      name: receiptFile.name,
      mimeType,
      size: receiptFile.size,
      addedAt: new Date().toISOString(),
    };
  }

  const rowPayload = {
    id: item.id,
    user_id: userId,
    name: item.name,
    category: item.category,
    store: item.store,
    purchase_date: item.purchaseDate,
    price: item.price,
    currency: item.currency,
    warranty_value: item.warrantyValue,
    warranty_unit: item.warrantyUnit,
    serial_number: item.serialNumber,
    notes: item.notes,
    receipt_path: nextReceipt?.path ?? null,
    receipt_name: nextReceipt?.name ?? null,
    receipt_mime_type: nextReceipt?.mimeType ?? null,
    receipt_size: nextReceipt?.size ?? null,
    receipt_added_at: nextReceipt?.addedAt ?? null,
    created_at: item.createdAt,
    updated_at: item.updatedAt,
  };

  const { data, error: saveError } = await client
    .from('items')
    .upsert(rowPayload, { onConflict: 'id' })
    .select('*')
    .single();

  if (saveError) {
    // Roll back newly uploaded file if DB save fails
    if (uploadedPath) {
      await client.storage.from(RECEIPTS_BUCKET).remove([uploadedPath]);
    }
    throw new Error(saveError.message);
  }

  // Delete replaced or removed receipt only after DB save succeeds
  if (
    removeReceiptPath &&
    removeReceiptPath.startsWith(`${userId}/`) &&
    removeReceiptPath !== uploadedPath
  ) {
    await client.storage.from(RECEIPTS_BUCKET).remove([removeReceiptPath]);
  }

  return mapItemRow(data as ItemRow);
}

export async function deleteItem(
  userId: string,
  itemId: string,
  receiptPath?: string | null
): Promise<void> {
  const client = requireClient();

  const { error } = await client
    .from('items')
    .delete()
    .eq('id', itemId)
    .eq('user_id', userId);

  if (error) {
    throw new Error(error.message);
  }

  if (receiptPath && receiptPath.startsWith(`${userId}/`)) {
    await client.storage.from(RECEIPTS_BUCKET).remove([receiptPath]);
  }
}

export async function getReceiptSignedUrl(
  userId: string,
  receiptPath: string
): Promise<string | null> {
  if (!receiptPath.startsWith(`${userId}/`)) {
    return null;
  }
  const client = requireClient();

  const { data, error } = await client.storage
    .from(RECEIPTS_BUCKET)
    .createSignedUrl(receiptPath, 3600);

  if (error || !data?.signedUrl || !isSafeHttpUrl(data.signedUrl)) {
    return null;
  }

  return data.signedUrl;
}

export async function createCategory(
  userId: string,
  record: CategoryRecord
): Promise<CategoryRecord> {
  const client = requireClient();

  const { data, error } = await client
    .from('categories')
    .insert({
      id: record.id,
      user_id: userId,
      name: record.name,
      is_default: false,
      created_at: record.createdAt,
    })
    .select('*')
    .single();

  if (error) throw new Error(error.message);
  return mapCategoryRow(data as CategoryRow);
}

export async function renameCategory(
  categoryId: string,
  newName: string
): Promise<CategoryRecord> {
  const client = requireClient();

  const { data, error } = await client.rpc('rename_category', {
    p_category_id: categoryId,
    p_new_name: newName,
  });

  if (error) throw new Error(error.message);

  return mapCategoryRow(data as CategoryRow);
}

export async function deleteCategory(categoryId: string): Promise<void> {
  const client = requireClient();

  const { error } = await client.rpc('delete_category', {
    p_category_id: categoryId,
  });

  if (error) throw new Error(error.message);
}
