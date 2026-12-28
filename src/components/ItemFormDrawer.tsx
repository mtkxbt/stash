import { FileText, Trash2, Upload, X } from 'lucide-react';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type FormEvent,
} from 'react';
import { CURRENCY_CONFIG, formatFileSize } from '../domain/currency';
import {
  calculateWarrantyInfo,
  formatReadableDate,
  getTodayDateString,
} from '../domain/warranty';
import {
  ALLOWED_RECEIPT_MIME_TYPES,
  CURRENCIES,
  generateId,
  MAX_RECEIPT_SIZE_BYTES,
  type CategoryRecord,
  type CurrencyCode,
  type ReceiptMeta,
  type StashItem,
  type WarrantyUnit,
} from '../types/stash';
import { useAnimatedPresence } from '../hooks/useAnimatedPresence';
import { CustomSelect } from './CustomSelect';
import { Spinner } from './Spinner';
import { WarrantyProgressBar } from './WarrantyProgressBar';

interface ItemFormDrawerProps {
  open: boolean;
  editingItem: StashItem | null;
  categories: CategoryRecord[];
  defaultCurrency: CurrencyCode;
  onClose: () => void;
  onSaveItem: (
    item: StashItem,
    receiptFile?: File | null,
    removeReceiptPath?: string | null
  ) => Promise<void>;
}

interface WarrantyPreset {
  label: string;
  value: number;
  unit: WarrantyUnit;
}

const WARRANTY_PRESETS: WarrantyPreset[] = [
  { label: 'None', value: 0, unit: 'none' },
  { label: '3 mo', value: 3, unit: 'months' },
  { label: '6 mo', value: 6, unit: 'months' },
  { label: '1 yr', value: 1, unit: 'years' },
  { label: '2 yrs', value: 2, unit: 'years' },
  { label: '3 yrs', value: 3, unit: 'years' },
  { label: '5 yrs', value: 5, unit: 'years' },
];

export function ItemFormDrawer({
  open,
  editingItem,
  categories,
  defaultCurrency,
  onClose,
  onSaveItem,
}: ItemFormDrawerProps) {
  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [store, setStore] = useState('');
  const [purchaseDate, setPurchaseDate] = useState(getTodayDateString());
  const [priceInput, setPriceInput] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>(defaultCurrency);
  const [warrantyValue, setWarrantyValue] = useState<number>(0);
  const [warrantyUnit, setWarrantyUnit] = useState<'' | WarrantyUnit>('');
  const [serialNumber, setSerialNumber] = useState('');
  const [notes, setNotes] = useState('');

  // Receipt attachment state
  const [existingReceipt, setExistingReceipt] = useState<ReceiptMeta | null>(null);
  const [newReceiptFile, setNewReceiptFile] = useState<File | null>(null);
  const [newReceiptPreviewUrl, setNewReceiptPreviewUrl] = useState<string | null>(null);
  const [removeExistingReceipt, setRemoveExistingReceipt] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);

  const wasOpenRef = useRef(false);
  const lastEditingIdRef = useRef<string | null>(null);
  const [cachedEditingItem, setCachedEditingItem] = useState<StashItem | null>(editingItem);
  const { mounted, closing } = useAnimatedPresence(open, 160);

  useEffect(() => {
    if (open) {
      setCachedEditingItem(editingItem);
    }
  }, [open, editingItem]);

  const activeEditingItem = open ? editingItem : cachedEditingItem;

  useEffect(() => {
    const currentEditingId = editingItem?.id ?? null;
    const justOpened = open && !wasOpenRef.current;
    const switchedItem = open && currentEditingId !== lastEditingIdRef.current;

    wasOpenRef.current = open;
    lastEditingIdRef.current = currentEditingId;

    if (!justOpened && !switchedItem) return;

    if (editingItem) {
      setName(editingItem.name);
      setCategory(editingItem.category || '');
      setStore(editingItem.store);
      setPurchaseDate(editingItem.purchaseDate);
      setPriceInput(String(editingItem.price));
      setCurrency(editingItem.currency);
      setWarrantyValue(editingItem.warrantyValue);
      setWarrantyUnit(editingItem.warrantyUnit);
      setSerialNumber(editingItem.serialNumber);
      setNotes(editingItem.notes);
      setExistingReceipt(editingItem.receipt);
      setRemoveExistingReceipt(false);
    } else {
      setName('');
      setCategory('');
      setStore('');
      setPurchaseDate(getTodayDateString());
      setPriceInput('');
      setCurrency(defaultCurrency);
      setWarrantyValue(0);
      setWarrantyUnit('');
      setSerialNumber('');
      setNotes('');
      setExistingReceipt(null);
      setRemoveExistingReceipt(false);
    }

    setNewReceiptFile(null);
    setError(null);
    setSaving(false);

    const timer = setTimeout(() => nameInputRef.current?.focus(), 60);
    return () => clearTimeout(timer);
  }, [open, editingItem, defaultCurrency]);

  // Create & revoke object URL safely for newly uploaded image previews
  useEffect(() => {
    if (!newReceiptFile || !newReceiptFile.type.startsWith('image/')) {
      setNewReceiptPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(newReceiptFile);
    setNewReceiptPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [newReceiptFile]);

  const warrantyPreview = useMemo(
    () =>
      calculateWarrantyInfo(
        purchaseDate,
        warrantyUnit === 'none' || warrantyUnit === '' ? 0 : warrantyValue,
        warrantyUnit === '' ? 'none' : warrantyUnit
      ),
    [purchaseDate, warrantyValue, warrantyUnit]
  );

  if (!mounted) return null;

  const validateAndAttachFile = (file: File) => {
    setError(null);
    const mime = file.type || '';
    const isPdfByExt = file.name.toLowerCase().endsWith('.pdf');
    const isImageByExt = /\.(jpe?g|png|webp|heic|heif)$/i.test(file.name);

    if (!ALLOWED_RECEIPT_MIME_TYPES.includes(mime) && !isPdfByExt && !isImageByExt) {
      setError('Receipts must be an image (JPG, PNG, WebP, HEIC) or PDF.');
      return;
    }

    if (file.size > MAX_RECEIPT_SIZE_BYTES) {
      setError('Receipt file must be under 15 MB.');
      return;
    }

    setNewReceiptFile(file);
    setRemoveExistingReceipt(false);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingFile(false);
    const file = e.dataTransfer.files?.[0];
    if (file) validateAndAttachFile(file);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Please enter an item name.');
      return;
    }

    if (!purchaseDate || !/^\d{4}-\d{2}-\d{2}$/.test(purchaseDate)) {
      setError('Please choose a valid purchase date.');
      return;
    }

    const parsedPrice = priceInput.trim() === '' ? 0 : Number(priceInput.replace(/,/g, ''));
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      setError('Please enter a valid non-negative price.');
      return;
    }

    const normalizedUnit: WarrantyUnit = warrantyUnit === '' ? 'none' : warrantyUnit;
    const safeWarrantyValue =
      normalizedUnit === 'none' ? 0 : Math.max(0, Math.round(Number(warrantyValue) || 0));
    const safeWarrantyUnit: WarrantyUnit = safeWarrantyValue === 0 ? 'none' : normalizedUnit;

    const now = new Date().toISOString();
    const nextReceiptMeta: ReceiptMeta | null =
      newReceiptFile || removeExistingReceipt ? null : existingReceipt;
    const receiptPathToRemove: string | null =
      (newReceiptFile || removeExistingReceipt) && existingReceipt
        ? existingReceipt.path
        : null;

    const itemPayload: StashItem = {
      id: editingItem?.id ?? generateId(),
      name: trimmedName,
      category: category.trim(),
      store: store.trim(),
      purchaseDate,
      price: CURRENCY_CONFIG[currency].decimals === 0 ? Math.round(parsedPrice) : Number(parsedPrice.toFixed(2)),
      currency,
      warrantyValue: safeWarrantyValue,
      warrantyUnit: safeWarrantyUnit,
      serialNumber: serialNumber.trim(),
      notes: notes.trim(),
      receipt: nextReceiptMeta,
      createdAt: editingItem?.createdAt ?? now,
      updatedAt: now,
    };

    setSaving(true);
    try {
      await onSaveItem(itemPayload, newReceiptFile, receiptPathToRemove);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to save this item.'
      );
    } finally {
      setSaving(false);
    }
  };

  const activePresetMatch = WARRANTY_PRESETS.find(
    (preset) => preset.unit === warrantyUnit && preset.value === warrantyValue
  );

  const maxWarrantyValue =
    warrantyUnit === 'days' ? 36500 : warrantyUnit === 'years' ? 100 : 1200;

  const hasVisibleReceipt = Boolean(newReceiptFile || (existingReceipt && !removeExistingReceipt));

  return (
    <div
      className={`fixed inset-0 z-40 flex items-center justify-center bg-backdrop p-4 ${
        closing ? 'animate-stash-fade-out pointer-events-none' : 'animate-stash-fade'
      }`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="item-form-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving && !closing) onClose();
      }}
    >
      <div
        className={`flex max-h-[88vh] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-border-hairline bg-surface shadow-md ${
          closing ? 'animate-stash-sheet-out' : 'animate-stash-sheet'
        }`}
      >
        {/* Header */}
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-border-hairline px-5 sm:px-6">
          <h2
            id="item-form-title"
            className="font-display text-lg font-semibold text-ink"
          >
            {activeEditingItem ? 'Edit Item' : 'Add Item'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Form"
            title="Close Form"
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-transparent bg-transparent text-ink-muted transition-colors hover:bg-surface-subtle hover:text-ink focus-visible:border-focus-ring focus-visible:outline-none focus-visible:shadow-none"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 space-y-6 overflow-y-auto px-5 py-6 sm:px-6">
            {error && (
              <div
                role="alert"
                className="rounded-lg border border-danger/25 bg-danger-soft px-3.5 py-2.5 text-sm text-danger"
              >
                {error}
              </div>
            )}

            {/* Item name */}
            <div>
              <input
                ref={nameInputRef}
                id="stash-item-name"
                type="text"
                autoComplete="off"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Name"
                aria-label="Item Name"
                className="h-9 w-full rounded-[10px] border border-border-hairline bg-surface px-3 text-sm text-ink placeholder:text-ink-muted focus:border-focus-ring focus:outline-none focus:shadow-none"
              />
            </div>

            {/* Category & Store */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <CustomSelect
                  id="stash-item-category"
                  value={category}
                  placeholder="Category"
                  ariaLabel="Category"
                  onChange={setCategory}
                  options={categories.map((cat) => ({
                    value: cat.name,
                    label: cat.name,
                  }))}
                  buttonClassName="h-9 rounded-[10px] px-3"
                />
              </div>

              <div>
                <input
                  id="stash-item-store"
                  type="text"
                  autoComplete="off"
                  value={store}
                  onChange={(e) => setStore(e.target.value)}
                  placeholder="Store"
                  aria-label="Store or Platform"
                  className="h-9 w-full rounded-[10px] border border-border-hairline bg-surface px-3 text-sm text-ink placeholder:text-ink-muted focus:border-focus-ring focus:outline-none focus:shadow-none"
                />
              </div>
            </div>

            {/* Price, Currency & Purchase Date */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
              <div className="sm:col-span-5">
                <input
                  id="stash-item-price"
                  type="number"
                  autoComplete="off"
                  inputMode="decimal"
                  min="0"
                  step={CURRENCY_CONFIG[currency].step}
                  value={priceInput}
                  onChange={(e) => setPriceInput(e.target.value)}
                  placeholder="Price"
                  aria-label="Price"
                  className="tabular-nums h-9 w-full rounded-[10px] border border-border-hairline bg-surface px-3 text-sm text-ink placeholder:font-sans placeholder:text-ink-muted focus:border-focus-ring focus:outline-none focus:shadow-none"
                />
              </div>

              <div className="sm:col-span-3">
                <CustomSelect
                  id="stash-item-currency"
                  value={currency}
                  placeholder="Currency"
                  ariaLabel="Currency"
                  onChange={(next) => setCurrency(next as CurrencyCode)}
                  options={CURRENCIES.map((code) => ({
                    value: code,
                    label: code,
                  }))}
                  buttonClassName="h-9 rounded-[10px] px-3"
                />
              </div>

              <div className="sm:col-span-4">
                <input
                  id="stash-item-date"
                  type="date"
                  autoComplete="off"
                  required
                  value={purchaseDate}
                  onChange={(e) => setPurchaseDate(e.target.value)}
                  aria-label="Purchase Date"
                  title="Purchase Date"
                  className="tabular-nums h-9 w-full rounded-[10px] border border-border-hairline bg-surface px-3 text-sm text-ink focus:border-focus-ring focus:outline-none focus:shadow-none"
                />
              </div>
            </div>

            {/* Warranty section with live preview */}
            <div className="space-y-3 border-t border-border-hairline pt-6">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-ink">
                  Warranty Period
                </span>
                <span className="tabular-nums text-xs text-ink-muted">
                  {warrantyPreview.expiryDate
                    ? `Expires ${formatReadableDate(warrantyPreview.expiryDate)}`
                    : 'No Expiry Date'}
                </span>
              </div>

              {/* Presets */}
              <div className="flex flex-wrap gap-2">
                {WARRANTY_PRESETS.map((preset) => {
                  const selected =
                    activePresetMatch?.label === preset.label;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        setWarrantyValue(preset.value);
                        setWarrantyUnit(preset.unit);
                      }}
                      className={`h-9 rounded-full border px-3.5 text-sm font-medium transition-colors whitespace-nowrap focus-visible:border-focus-ring focus-visible:outline-none focus-visible:shadow-none ${
                        selected
                          ? 'border-accent-border bg-accent text-on-accent'
                          : 'border-border-hairline bg-surface text-ink-muted hover:bg-surface-subtle hover:text-ink'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              {/* Custom duration */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <input
                    id="stash-warranty-value"
                    type="number"
                    autoComplete="off"
                    min="0"
                    max={maxWarrantyValue}
                    value={warrantyUnit === 'none' || warrantyUnit === '' ? '' : warrantyValue}
                    onChange={(e) => {
                      const raw = e.target.value;
                      if (raw === '') {
                        setWarrantyValue(0);
                        setWarrantyUnit('');
                      } else {
                        const parsed = Math.max(0, Math.round(Number(raw) || 0));
                        setWarrantyValue(parsed);
                        if (parsed === 0) {
                          setWarrantyUnit('none');
                        } else if (warrantyUnit === 'none' || warrantyUnit === '') {
                          setWarrantyUnit('months');
                        }
                      }
                    }}
                    placeholder="Duration"
                    aria-label="Custom Warranty Length"
                    className="tabular-nums h-9 w-full rounded-[10px] border border-border-hairline bg-surface px-3 text-sm text-ink placeholder:font-sans placeholder:text-ink-muted focus:border-focus-ring focus:outline-none focus:shadow-none"
                  />
                </div>
                <div>
                  <CustomSelect
                    id="stash-warranty-unit"
                    value={warrantyUnit}
                    placeholder="Unit"
                    ariaLabel="Warranty Unit"
                    onChange={(next) => {
                      const unit = next as WarrantyUnit;
                      setWarrantyUnit(unit);
                      if (unit === 'none') {
                        setWarrantyValue(0);
                      } else if (warrantyValue <= 0) {
                        setWarrantyValue(
                          unit === 'years' ? 1 : unit === 'days' ? 30 : 6
                        );
                      }
                    }}
                    options={[
                      { value: 'none', label: 'No Warranty' },
                      { value: 'days', label: 'Days' },
                      { value: 'months', label: 'Months' },
                      { value: 'years', label: 'Years' },
                    ]}
                    buttonClassName="h-9 rounded-[10px] px-3"
                  />
                </div>
              </div>

              {/* Live expiry preview bar */}
              <div className="rounded-lg bg-pearl p-3.5">
                <WarrantyProgressBar warranty={warrantyPreview} />
              </div>
            </div>

            {/* Serial / Order ID & Notes */}
            <div className="space-y-3 border-t border-border-hairline pt-6">
              <div>
                <input
                  id="stash-item-serial"
                  type="text"
                  autoComplete="off"
                  value={serialNumber}
                  onChange={(e) => setSerialNumber(e.target.value)}
                  placeholder="Serial"
                  aria-label="Serial Number or Order ID"
                  className="tabular-nums h-9 w-full rounded-[10px] border border-border-hairline bg-surface px-3 text-sm text-ink placeholder:text-ink-muted focus:border-focus-ring focus:outline-none focus:shadow-none"
                />
              </div>

              <div>
                <textarea
                  id="stash-item-notes"
                  rows={3}
                  autoComplete="off"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Notes"
                  aria-label="Notes"
                  className="w-full resize-none rounded-[10px] border border-border-hairline bg-surface px-3 py-2.5 text-sm text-ink placeholder:text-ink-muted focus:border-focus-ring focus:outline-none focus:shadow-none"
                />
              </div>
            </div>

            {/* Receipt Attachment */}
            <div className="space-y-3 border-t border-border-hairline pt-6">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,.pdf,application/pdf"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) validateAndAttachFile(file);
                  e.target.value = '';
                }}
              />

              {hasVisibleReceipt ? (
                <div className="flex items-center gap-3 rounded-lg border border-border-hairline bg-pearl p-3">
                  {newReceiptPreviewUrl ? (
                    <img
                      src={newReceiptPreviewUrl}
                      alt="Selected receipt preview"
                      className="h-12 w-12 shrink-0 rounded-md border border-border-hairline object-cover"
                    />
                  ) : (
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-md border border-border-hairline bg-surface text-ink-muted">
                      <FileText className="h-5 w-5" />
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-ink">
                      {newReceiptFile ? newReceiptFile.name : existingReceipt?.name}
                    </p>
                    <p className="tabular-nums text-xs text-ink-muted">
                      {formatFileSize(
                        newReceiptFile ? newReceiptFile.size : existingReceipt?.size ?? 0
                      )}
                      {newReceiptFile ? ' · Ready to Upload' : ' · Uploaded'}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex h-8 items-center rounded-full border border-transparent px-3 text-sm font-medium text-accent-ink transition-colors hover:bg-accent-soft focus-visible:border-focus-ring focus-visible:outline-none focus-visible:shadow-none"
                    >
                      Replace
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setNewReceiptFile(null);
                        setRemoveExistingReceipt(true);
                      }}
                      aria-label="Remove Receipt"
                      title="Remove Receipt"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-transparent bg-transparent text-ink-muted transition-colors hover:bg-danger-soft hover:text-danger focus-visible:border-focus-ring focus-visible:outline-none focus-visible:shadow-none"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ) : (
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDraggingFile(true);
                  }}
                  onDragLeave={() => setIsDraggingFile(false)}
                  onDrop={handleDrop}
                  onClick={() => fileInputRef.current?.click()}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      fileInputRef.current?.click();
                    }
                  }}
                  className={`flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed px-4 py-6 text-center transition-colors focus-visible:border-solid focus-visible:border-focus-ring focus-visible:outline-none focus-visible:shadow-none ${
                    isDraggingFile
                      ? 'border-accent bg-accent-soft'
                      : 'border-border-hairline bg-pearl hover:bg-surface-subtle'
                  }`}
                >
                  <Upload className="h-5 w-5 text-ink-muted" />
                  <p className="mt-2 text-sm text-ink">
                    Attach receipt photo or PDF
                  </p>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    Stored privately in your account (max 15 MB).
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Sticky Footer */}
          <div className="grid shrink-0 grid-cols-2 gap-2 border-t border-border-hairline bg-surface px-5 py-3.5 sm:px-6">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="inline-flex h-9 w-full items-center justify-center rounded-full border border-border-hairline bg-surface px-4 text-sm font-semibold text-ink transition-colors hover:bg-surface-subtle focus-visible:border-focus-ring focus-visible:outline-none focus-visible:shadow-none disabled:opacity-60"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              aria-busy={saving}
              className="relative inline-flex h-9 w-full items-center justify-center rounded-full border border-accent-border bg-accent px-4 text-sm font-semibold text-on-accent transition-colors hover:bg-accent-hover focus-visible:border-focus-ring focus-visible:outline-none focus-visible:shadow-none disabled:cursor-not-allowed disabled:opacity-60"
            >
              <span className={saving ? 'invisible' : ''}>
                {activeEditingItem ? 'Save Changes' : 'Save Item'}
              </span>
              {saving && (
                <span className="absolute inset-0 flex items-center justify-center">
                  <Spinner />
                </span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
