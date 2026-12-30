import {
  decryptJson,
  decryptReceiptBytes,
  encryptJson,
  encryptReceiptBytes,
  isEncryptedReceiptBytes,
  type VaultRecord,
} from '../crypto/vault';
import { getUserErrorMessage } from '../lib/errors';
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
  encrypted_data?: string | null;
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
  encrypted_data?: string | null;
  is_default: boolean;
  created_at: string;
}

interface VaultRow {
  user_id: string;
  kdf_algorithm: string;
  kdf_iterations: number;
  passphrase_salt: string;
  passphrase_iv: string;
  passphrase_wrapped_dek: string;
  recovery_iterations: number;
  recovery_salt: string;
  recovery_iv: string;
  recovery_wrapped_dek: string;
  created_at: string;
  updated_at: string;
}

interface EncryptedCategoryPayload {
  name: string;
}

interface EncryptedItemPayload {
  name: string;
  category: string;
  store: string;
  purchaseDate: string;
  price: number;
  currency: CurrencyCode;
  warrantyValue: number;
  warrantyUnit: WarrantyUnit;
  serialNumber: string;
  notes: string;
  receipt: ReceiptMeta | null;
}

export interface LoadedUserData {
  items: StashItem[];
  categories: CategoryRecord[];
  legacyItemIds: string[];
  legacyCategoryIds: string[];
  skippedCount: number;
}

export interface SaveItemResult {
  item: StashItem;
  legacyReceiptPending: boolean;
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

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.length);
  copy.set(bytes);
  return copy.buffer;
}

function normalizeCurrency(value: unknown): CurrencyCode {
  return value === 'MMK' || value === 'JPY' ? value : 'USD';
}

function normalizeWarrantyUnit(value: unknown): WarrantyUnit {
  return value === 'days' || value === 'months' || value === 'years'
    ? value
    : 'none';
}

function normalizeNumber(value: unknown, fallback = 0): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function normalizeString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function normalizeReceipt(value: unknown): ReceiptMeta | null {
  if (!value || typeof value !== 'object') return null;
  const receipt = value as Record<string, unknown>;
  if (
    typeof receipt.path !== 'string' ||
    typeof receipt.name !== 'string' ||
    typeof receipt.mimeType !== 'string' ||
    typeof receipt.addedAt !== 'string'
  ) {
    return null;
  }
  return {
    path: receipt.path,
    name: receipt.name,
    mimeType: receipt.mimeType,
    size: Math.max(0, normalizeNumber(receipt.size)),
    addedAt: receipt.addedAt,
  };
}

function mapLegacyCategoryRow(row: CategoryRow): CategoryRecord {
  return {
    id: row.id,
    name: row.name,
    isDefault: Boolean(row.is_default),
    createdAt: row.created_at,
  };
}

function mapDecryptedCategoryRow(
  row: CategoryRow,
  payload: EncryptedCategoryPayload
): CategoryRecord {
  return {
    id: row.id,
    name: normalizeString(payload.name),
    isDefault: Boolean(row.is_default),
    createdAt: row.created_at,
  };
}

function mapLegacyItemRow(row: ItemRow): StashItem {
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
    currency: normalizeCurrency(row.currency),
    warrantyValue: Number(row.warranty_value ?? 0),
    warrantyUnit: normalizeWarrantyUnit(row.warranty_unit),
    serialNumber: row.serial_number ?? '',
    notes: row.notes ?? '',
    receipt,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapDecryptedItemRow(row: ItemRow, payload: EncryptedItemPayload): StashItem {
  const warrantyValue = Math.max(0, Math.round(normalizeNumber(payload.warrantyValue)));
  const warrantyUnit = warrantyValue === 0 ? 'none' : normalizeWarrantyUnit(payload.warrantyUnit);

  return {
    id: row.id,
    name: normalizeString(payload.name),
    category: normalizeString(payload.category),
    store: normalizeString(payload.store),
    purchaseDate:
      typeof payload.purchaseDate === 'string' && payload.purchaseDate
        ? payload.purchaseDate
        : '1970-01-01',
    price: Math.max(0, normalizeNumber(payload.price)),
    currency: normalizeCurrency(payload.currency),
    warrantyValue,
    warrantyUnit,
    serialNumber: normalizeString(payload.serialNumber),
    notes: normalizeString(payload.notes),
    receipt: normalizeReceipt(payload.receipt),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function buildEncryptedItemPayload(
  item: StashItem,
  receipt: ReceiptMeta | null
): EncryptedItemPayload {
  return {
    name: item.name,
    category: item.category,
    store: item.store,
    purchaseDate: item.purchaseDate,
    price: item.price,
    currency: item.currency,
    warrantyValue: item.warrantyValue,
    warrantyUnit: item.warrantyUnit,
    serialNumber: item.serialNumber,
    notes: item.notes,
    receipt,
  };
}

function requireClient() {
  if (!supabase) {
    throw new Error('Could not connect to your account. Please try again.');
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

export async function loadVault(userId: string): Promise<VaultRecord | null> {
  const client = requireClient();
  const { data, error } = await client
    .from('vaults')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    throw new Error(
      getUserErrorMessage(error, 'Could not load your vault. Please try again.')
    );
  }
  if (!data) return null;

  const row = data as VaultRow;
  return {
    kdfAlgorithm: 'PBKDF2-SHA256',
    kdfIterations: Number(row.kdf_iterations),
    passphraseSalt: row.passphrase_salt,
    passphraseIv: row.passphrase_iv,
    passphraseWrappedDek: row.passphrase_wrapped_dek,
    recoveryIterations: Number(row.recovery_iterations),
    recoverySalt: row.recovery_salt,
    recoveryIv: row.recovery_iv,
    recoveryWrappedDek: row.recovery_wrapped_dek,
  };
}

export async function createVaultRecord(
  userId: string,
  record: VaultRecord
): Promise<void> {
  const client = requireClient();
  const { error } = await client.from('vaults').insert({
    user_id: userId,
    kdf_algorithm: record.kdfAlgorithm,
    kdf_iterations: record.kdfIterations,
    passphrase_salt: record.passphraseSalt,
    passphrase_iv: record.passphraseIv,
    passphrase_wrapped_dek: record.passphraseWrappedDek,
    recovery_iterations: record.recoveryIterations,
    recovery_salt: record.recoverySalt,
    recovery_iv: record.recoveryIv,
    recovery_wrapped_dek: record.recoveryWrappedDek,
  });

  if (error) {
    throw new Error(
      getUserErrorMessage(
        error,
        'Could not create your vault. Please try again.'
      )
    );
  }
}

export async function updateVaultRecord(
  userId: string,
  record: VaultRecord
): Promise<void> {
  const client = requireClient();
  const { error } = await client
    .from('vaults')
    .update({
      kdf_algorithm: record.kdfAlgorithm,
      kdf_iterations: record.kdfIterations,
      passphrase_salt: record.passphraseSalt,
      passphrase_iv: record.passphraseIv,
      passphrase_wrapped_dek: record.passphraseWrappedDek,
    })
    .eq('user_id', userId);

  if (error) {
    throw new Error(
      getUserErrorMessage(
        error,
        'Could not update your vault. Please try again.'
      )
    );
  }
}

export async function loadUserData(
  userId: string,
  dek: Uint8Array
): Promise<LoadedUserData> {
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
      .order('created_at', { ascending: true }),
  ]);

  if (itemsResult.error) {
    throw new Error(
      getUserErrorMessage(
        itemsResult.error,
        'Could not load your items. Please try again.'
      )
    );
  }
  if (categoriesResult.error) {
    throw new Error(
      getUserErrorMessage(
        categoriesResult.error,
        'Could not load your items. Please try again.'
      )
    );
  }

  const items: StashItem[] = [];
  const legacyItemIds: string[] = [];
  const categories: CategoryRecord[] = [];
  const legacyCategoryIds: string[] = [];
  let skippedCount = 0;

  for (const row of (itemsResult.data ?? []) as ItemRow[]) {
    if (row.encrypted_data) {
      try {
        const payload = await decryptJson<EncryptedItemPayload>(row.encrypted_data, dek);
        items.push(mapDecryptedItemRow(row, payload));
      } catch {
        skippedCount += 1;
      }
    } else {
      items.push(mapLegacyItemRow(row));
      legacyItemIds.push(row.id);
    }
  }

  for (const row of (categoriesResult.data ?? []) as CategoryRow[]) {
    if (row.encrypted_data) {
      try {
        const payload = await decryptJson<EncryptedCategoryPayload>(row.encrypted_data, dek);
        categories.push(mapDecryptedCategoryRow(row, payload));
      } catch {
        skippedCount += 1;
      }
    } else {
      categories.push(mapLegacyCategoryRow(row));
      legacyCategoryIds.push(row.id);
    }
  }

  return { items, categories, legacyItemIds, legacyCategoryIds, skippedCount };
}

async function writeEncryptedItem(
  userId: string,
  item: StashItem,
  dek: Uint8Array,
  receipt: ReceiptMeta | null
): Promise<StashItem> {
  const client = requireClient();
  const payload = buildEncryptedItemPayload(item, receipt);
  const encryptedData = await encryptJson(payload, dek);

  const rowPayload = {
    id: item.id,
    user_id: userId,
    name: 'Encrypted Item',
    category: '',
    store: '',
    purchase_date: '1970-01-01',
    price: 0,
    currency: 'USD',
    warranty_value: 0,
    warranty_unit: 'none',
    serial_number: '',
    notes: '',
    encrypted_data: encryptedData,
    receipt_path: null,
    receipt_name: null,
    receipt_mime_type: null,
    receipt_size: null,
    receipt_added_at: null,
    created_at: item.createdAt,
    updated_at: item.updatedAt,
  };

  const { data, error } = await client
    .from('items')
    .upsert(rowPayload, { onConflict: 'id' })
    .select('*')
    .single();

  if (error) {
    throw new Error(
      getUserErrorMessage(error, 'Could not save this item. Please try again.')
    );
  }
  const savedRow = data as ItemRow;
  return {
    ...item,
    receipt,
    createdAt: savedRow.created_at,
    updatedAt: savedRow.updated_at,
  };
}

export async function saveItem(
  userId: string,
  item: StashItem,
  dek: Uint8Array,
  receiptFile?: File | null,
  removeReceiptPath?: string | null,
  encryptExistingReceipt = false
): Promise<SaveItemResult> {
  const client = requireClient();
  let nextReceipt: ReceiptMeta | null = item.receipt;
  let uploadedPath: string | null = null;
  let legacyReceiptPending = false;
  const previousReceiptPath = item.receipt?.path ?? null;

  if (receiptFile) {
    if (receiptFile.size > MAX_RECEIPT_SIZE_BYTES) {
      throw new Error('Receipt file must be under 15 MB.');
    }

    const mimeType = getMimeType(receiptFile);
    const storagePath = `${userId}/${generateId()}.enc`;
    const originalBytes = new Uint8Array(await receiptFile.arrayBuffer());
    const encryptedBytes = await encryptReceiptBytes(originalBytes, dek);
    originalBytes.fill(0);

    const { error: uploadError } = await client.storage
      .from(RECEIPTS_BUCKET)
      .upload(storagePath, toArrayBuffer(encryptedBytes), {
        contentType: 'application/octet-stream',
        upsert: false,
      });
    encryptedBytes.fill(0);

    if (uploadError) {
      throw new Error(
        getUserErrorMessage(
          uploadError,
          'Could not upload the receipt. Please try again.'
        )
      );
    }

    uploadedPath = storagePath;
    nextReceipt = {
      path: storagePath,
      name: receiptFile.name,
      mimeType,
      size: receiptFile.size,
      addedAt: new Date().toISOString(),
    };
  } else if (
    encryptExistingReceipt &&
    item.receipt &&
    item.receipt.path.startsWith(`${userId}/`)
  ) {
    const { data: existingBlob, error: downloadError } = await client.storage
      .from(RECEIPTS_BUCKET)
      .download(item.receipt.path);
    if (downloadError || !existingBlob) {
      legacyReceiptPending = true;
    } else {
      const existingBytes = new Uint8Array(await existingBlob.arrayBuffer());
      if (!isEncryptedReceiptBytes(existingBytes)) {
        const storagePath = `${userId}/${generateId()}.enc`;
        const encryptedBytes = await encryptReceiptBytes(existingBytes, dek);
        existingBytes.fill(0);
        const { error: uploadError } = await client.storage
          .from(RECEIPTS_BUCKET)
          .upload(storagePath, toArrayBuffer(encryptedBytes), {
            contentType: 'application/octet-stream',
            upsert: false,
          });
        encryptedBytes.fill(0);
        if (uploadError) {
          throw new Error(
            getUserErrorMessage(
              uploadError,
              'Could not upload the receipt. Please try again.'
            )
          );
        }
        uploadedPath = storagePath;
        nextReceipt = { ...item.receipt, path: storagePath };
      }
    }
  }

  let saved: StashItem;
  try {
    saved = await writeEncryptedItem(userId, item, dek, nextReceipt);
  } catch (err) {
    if (uploadedPath) {
      await client.storage.from(RECEIPTS_BUCKET).remove([uploadedPath]);
    }
    throw err;
  }

  const oldPathToRemove =
    previousReceiptPath && previousReceiptPath !== nextReceipt?.path
      ? previousReceiptPath
      : removeReceiptPath;

  if (
    oldPathToRemove &&
    oldPathToRemove.startsWith(`${userId}/`) &&
    oldPathToRemove !== uploadedPath &&
    oldPathToRemove !== nextReceipt?.path
  ) {
    await client.storage.from(RECEIPTS_BUCKET).remove([oldPathToRemove]);
  }

  return { item: saved, legacyReceiptPending };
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
    throw new Error(
      getUserErrorMessage(
        error,
        'Could not delete this item. Please try again.'
      )
    );
  }

  if (receiptPath && receiptPath.startsWith(`${userId}/`)) {
    await client.storage.from(RECEIPTS_BUCKET).remove([receiptPath]);
  }
}

export async function getReceiptBlob(
  userId: string,
  receipt: ReceiptMeta,
  dek: Uint8Array
): Promise<Blob | null> {
  if (!receipt.path.startsWith(`${userId}/`)) {
    return null;
  }
  const client = requireClient();
  const { data, error } = await client.storage
    .from(RECEIPTS_BUCKET)
    .download(receipt.path);

  if (error || !data) {
    return null;
  }

  const encryptedBytes = new Uint8Array(await data.arrayBuffer());
  const plainBytes = await decryptReceiptBytes(encryptedBytes, dek);
  return new Blob([toArrayBuffer(plainBytes)], {
    type: receipt.mimeType || 'application/octet-stream',
  });
}

export async function createCategory(
  userId: string,
  record: CategoryRecord,
  dek: Uint8Array
): Promise<CategoryRecord> {
  const client = requireClient();
  const encryptedData = await encryptJson<EncryptedCategoryPayload>(
    { name: record.name },
    dek
  );

  const { data, error } = await client
    .from('categories')
    .insert({
      id: record.id,
      user_id: userId,
      name: `enc:${record.id}`,
      encrypted_data: encryptedData,
      is_default: false,
      created_at: record.createdAt,
    })
    .select('*')
    .single();

  if (error) {
    throw new Error(
      getUserErrorMessage(
        error,
        'Could not save the category. Please try again.'
      )
    );
  }
  const row = data as CategoryRow;
  return mapDecryptedCategoryRow(row, { name: record.name });
}

export async function updateCategory(
  userId: string,
  record: CategoryRecord,
  dek: Uint8Array
): Promise<CategoryRecord> {
  const client = requireClient();
  const encryptedData = await encryptJson<EncryptedCategoryPayload>(
    { name: record.name },
    dek
  );

  const { data, error } = await client
    .from('categories')
    .update({
      name: `enc:${record.id}`,
      encrypted_data: encryptedData,
    })
    .eq('id', record.id)
    .eq('user_id', userId)
    .select('*')
    .single();

  if (error) {
    throw new Error(
      getUserErrorMessage(
        error,
        'Could not rename the category. Please try again.'
      )
    );
  }
  const row = data as CategoryRow;
  return mapDecryptedCategoryRow(row, { name: record.name });
}

export async function deleteCategory(
  userId: string,
  categoryId: string
): Promise<void> {
  const client = requireClient();
  const { error } = await client
    .from('categories')
    .delete()
    .eq('id', categoryId)
    .eq('user_id', userId);

  if (error) {
    throw new Error(
      getUserErrorMessage(
        error,
        'Could not delete the category. Please try again.'
      )
    );
  }
}

export async function migrateLegacyData(
  userId: string,
  items: StashItem[],
  categories: CategoryRecord[],
  legacyItemIds: string[],
  legacyCategoryIds: string[],
  dek: Uint8Array
): Promise<{ failures: number }> {
  const client = requireClient();
  const legacyItemSet = new Set(legacyItemIds);
  const legacyCategorySet = new Set(legacyCategoryIds);
  let failures = 0;

  for (const category of categories) {
    if (!legacyCategorySet.has(category.id)) continue;
    try {
      const encryptedData = await encryptJson<EncryptedCategoryPayload>(
        { name: category.name },
        dek
      );
      const { error } = await client
        .from('categories')
        .update({
          name: `enc:${category.id}`,
          encrypted_data: encryptedData,
        })
        .eq('id', category.id)
        .eq('user_id', userId);
      if (error) throw error;
    } catch {
      failures += 1;
    }
  }

  for (const item of items) {
    if (!legacyItemSet.has(item.id)) continue;
    let uploadedPath: string | null = null;
    try {
      let nextReceipt: ReceiptMeta | null = item.receipt;
      if (item.receipt) {
        if (!item.receipt.path.startsWith(`${userId}/`)) {
          throw new Error('Receipt file could not be read.');
        }
        const { data: fileBlob, error: downloadError } = await client.storage
          .from(RECEIPTS_BUCKET)
          .download(item.receipt.path);
        if (downloadError || !fileBlob) {
          throw downloadError ?? new Error('Receipt not found.');
        }
        const bytes = new Uint8Array(await fileBlob.arrayBuffer());
        if (!isEncryptedReceiptBytes(bytes)) {
          const encryptedBytes = await encryptReceiptBytes(bytes, dek);
          bytes.fill(0);
          const newPath = `${userId}/${generateId()}.enc`;
          const { error: uploadError } = await client.storage
            .from(RECEIPTS_BUCKET)
            .upload(newPath, toArrayBuffer(encryptedBytes), {
              contentType: 'application/octet-stream',
              upsert: false,
            });
          encryptedBytes.fill(0);
          if (uploadError) throw uploadError;
          uploadedPath = newPath;
          nextReceipt = { ...item.receipt, path: newPath };
        }
      }

      await writeEncryptedItem(
        userId,
        { ...item, updatedAt: new Date().toISOString() },
        dek,
        nextReceipt
      );

      if (item.receipt && item.receipt.path !== nextReceipt?.path) {
        await client.storage.from(RECEIPTS_BUCKET).remove([item.receipt.path]);
      }
    } catch {
      if (uploadedPath) {
        await client.storage.from(RECEIPTS_BUCKET).remove([uploadedPath]);
      }
      failures += 1;
    }
  }

  return { failures };
}
