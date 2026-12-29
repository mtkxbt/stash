import {
  Check,
  Copy,
  Download,
  FileText,
  Maximize2,
  Minimize2,
  Pencil,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { formatFileSize, formatMoney } from '../domain/currency';
import {
  calculateWarrantyInfo,
  formatReadableDate,
} from '../domain/warranty';
import { useAnimatedPresence } from '../hooks/useAnimatedPresence';
import type { ReceiptMeta, StashItem } from '../types/stash';
import { WarrantyProgressBar } from './WarrantyProgressBar';

interface ItemDetailDrawerProps {
  item: StashItem | null;
  onClose: () => void;
  onEdit: (item: StashItem) => void;
  onRequestDelete: (item: StashItem) => void;
  getReceiptBlob: (receipt: ReceiptMeta) => Promise<Blob | null>;
  onCopySuccess: (message: string) => void;
  onCopyError: (message: string) => void;
}

export function ItemDetailDrawer({
  item,
  onClose,
  onEdit,
  onRequestDelete,
  getReceiptBlob,
  onCopySuccess,
  onCopyError,
}: ItemDetailDrawerProps) {
  const [receiptUrl, setReceiptUrl] = useState<string | null>(null);
  const [receiptMime, setReceiptMime] = useState<string>('');
  const [receiptLoading, setReceiptLoading] = useState(false);
  const [receiptMissing, setReceiptMissing] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const [copiedSerial, setCopiedSerial] = useState(false);
  const [cachedItem, setCachedItem] = useState<StashItem | null>(item);

  const { mounted, closing } = useAnimatedPresence(item !== null, 160);

  useEffect(() => {
    if (item) {
      setCachedItem(item);
    }
  }, [item]);

  const activeItem = item ?? cachedItem;

  useEffect(() => {
    setCopiedSerial(false);
    setZoomed(false);
  }, [item?.id]);

  useEffect(() => {
    let cancelled = false;
    let objectUrl: string | null = null;

    const load = async () => {
      setReceiptUrl(null);
      if (!item?.receipt?.path) {
        setReceiptMime('');
        setReceiptMissing(false);
        setReceiptLoading(false);
        return;
      }

      setReceiptLoading(true);
      setReceiptMissing(false);
      try {
        const blob = await getReceiptBlob(item.receipt);
        if (cancelled) return;
        if (!blob) {
          setReceiptUrl(null);
          setReceiptMissing(true);
          return;
        }
        objectUrl = URL.createObjectURL(blob);
        setReceiptUrl(objectUrl);
        setReceiptMime(item.receipt.mimeType || blob.type);
      } catch {
        if (!cancelled) {
          setReceiptUrl(null);
          setReceiptMissing(true);
        }
      } finally {
        if (!cancelled) setReceiptLoading(false);
      }
    };

    void load();

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [item?.receipt?.path, item?.receipt?.mimeType, getReceiptBlob]);

  if (!mounted || !activeItem) return null;

  const currentItem = activeItem;

  const warranty = calculateWarrantyInfo(
    currentItem.purchaseDate,
    currentItem.warrantyValue,
    currentItem.warrantyUnit
  );

  const isPdf =
    receiptMime === 'application/pdf' ||
    Boolean(currentItem.receipt?.name.toLowerCase().endsWith('.pdf'));

  const isImage = receiptMime.startsWith('image/') && !isPdf;

  const handleCopySerial = async () => {
    if (!currentItem.serialNumber) return;
    try {
      await navigator.clipboard.writeText(currentItem.serialNumber);
      setCopiedSerial(true);
      onCopySuccess('Serial number copied to clipboard.');
      setTimeout(() => setCopiedSerial(false), 2000);
    } catch {
      onCopyError('Could not access clipboard. Please select and copy manually.');
    }
  };

  const handleDownloadReceipt = () => {
    if (!receiptUrl || !currentItem.receipt) return;
    const link = document.createElement('a');
    link.href = receiptUrl;
    link.download = currentItem.receipt.name || 'receipt';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div
      className={`fixed inset-0 z-40 flex items-center justify-center bg-backdrop p-4 ${
        closing ? 'animate-stash-fade-out pointer-events-none' : 'animate-stash-fade'
      }`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="item-detail-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !closing) onClose();
      }}
    >
      <div
        className={`flex max-h-[88vh] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-border-hairline bg-surface shadow-md ${
          closing ? 'animate-stash-sheet-out' : 'animate-stash-sheet'
        }`}
      >
        {/* Header */}
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-border-hairline px-5 sm:px-6">
          <span className="font-display text-lg font-semibold text-ink">
            Item Details
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onEdit(currentItem)}
              aria-label="Edit Item"
              title="Edit Item"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-transparent bg-transparent text-ink-muted transition-colors hover:bg-surface-subtle hover:text-ink focus-visible:border-focus-ring focus-visible:outline-none focus-visible:shadow-none"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onRequestDelete(currentItem)}
              aria-label="Delete Item"
              title="Delete Item"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-transparent bg-transparent text-ink-muted transition-colors hover:bg-danger-soft hover:text-danger focus-visible:border-focus-ring focus-visible:outline-none focus-visible:shadow-none"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Item Details"
              title="Close Item Details"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-transparent bg-transparent text-ink-muted transition-colors hover:bg-surface-subtle hover:text-ink focus-visible:border-focus-ring focus-visible:outline-none focus-visible:shadow-none"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-6 sm:px-6">
          {/* Primary heading & price */}
          <div>
            {(currentItem.category || currentItem.store) && (
              <p className="flex flex-wrap items-center gap-x-1.5 text-xs text-ink-muted">
                {currentItem.category && <span>{currentItem.category}</span>}
                {currentItem.category && currentItem.store && <span aria-hidden="true">·</span>}
                {currentItem.store && <span>{currentItem.store}</span>}
              </p>
            )}
            <h2
              id="item-detail-title"
              className="font-display mt-2 text-lg font-semibold tracking-tight text-ink"
            >
              {currentItem.name}
            </h2>
            <p className="tabular-nums mt-3 text-xl font-semibold text-ink">
              {formatMoney(currentItem.price, currentItem.currency)}
            </p>
          </div>

          {/* Warranty status & timeline */}
          <div className="rounded-xl border border-border-hairline bg-pearl p-4">
            <WarrantyProgressBar warranty={warranty} />
            <div className="mt-3 grid grid-cols-3 gap-3 border-t border-border-hairline pt-3 text-xs">
              <div>
                <p className="text-ink-muted">Purchased</p>
                <p className="tabular-nums mt-1 font-medium text-ink">
                  {formatReadableDate(currentItem.purchaseDate)}
                </p>
              </div>
              <div>
                <p className="text-ink-muted">Duration</p>
                <p className="tabular-nums mt-1 font-medium text-ink">
                  {warranty.durationLabel}
                </p>
              </div>
              <div>
                <p className="text-ink-muted">Expires</p>
                <p className="tabular-nums mt-1 font-medium text-ink">
                  {warranty.expiryDate ? formatReadableDate(warranty.expiryDate) : '—'}
                </p>
              </div>
            </div>
          </div>

          {/* Serial number / Order ID with one-click copy */}
          <div className="border-t border-border-hairline pt-6">
            <p className="text-xs font-medium text-ink-muted">
              Serial Number / Order ID
            </p>
            {currentItem.serialNumber ? (
              <div className="mt-2 flex items-center justify-between gap-3 rounded-lg border border-border-hairline bg-pearl px-3.5 py-2.5">
                <code className="tabular-nums min-w-0 flex-1 break-all text-sm text-ink">
                  {currentItem.serialNumber}
                </code>
                <button
                  type="button"
                  onClick={() => void handleCopySerial()}
                  className="inline-flex h-8 shrink-0 items-center gap-2 rounded-full border border-border-hairline bg-surface px-3 text-sm font-semibold text-ink transition-colors hover:bg-surface-subtle focus-visible:border-focus-ring focus-visible:outline-none focus-visible:shadow-none"
                >
                  {copiedSerial ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-active" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy
                    </>
                  )}
                </button>
              </div>
            ) : (
              <p className="mt-2 text-sm text-ink-muted">
                Not recorded
              </p>
            )}
          </div>

          {/* Notes */}
          <div className="border-t border-border-hairline pt-6">
            <p className="text-xs font-medium text-ink-muted">
              Notes
            </p>
            {currentItem.notes ? (
              <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-ink">
                {currentItem.notes}
              </p>
            ) : (
              <p className="mt-2 text-sm text-ink-muted">
                No notes added
              </p>
            )}
          </div>

          {/* Receipt Preview */}
          <div className="border-t border-border-hairline pt-6">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-ink-muted">
                Receipt
              </p>
              {receiptUrl && currentItem.receipt && (
                <div className="flex items-center gap-2">
                  {isImage && (
                    <button
                      type="button"
                      onClick={() => setZoomed((z) => !z)}
                      className="inline-flex h-8 items-center gap-2 rounded-full border border-transparent px-3 text-sm font-semibold text-accent-ink transition-colors hover:bg-accent-soft focus-visible:border-focus-ring focus-visible:outline-none focus-visible:shadow-none"
                    >
                      {zoomed ? (
                        <>
                          <Minimize2 className="h-3.5 w-3.5" />
                          Fit
                        </>
                      ) : (
                        <>
                          <Maximize2 className="h-3.5 w-3.5" />
                          Expand
                        </>
                      )}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleDownloadReceipt}
                    className="inline-flex h-8 items-center gap-2 rounded-full border border-border-hairline bg-surface px-3 text-sm font-semibold text-ink transition-colors hover:bg-surface-subtle focus-visible:border-focus-ring focus-visible:outline-none focus-visible:shadow-none"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download
                  </button>
                </div>
              )}
            </div>

            {!currentItem.receipt ? (
              <p className="mt-2 text-sm text-ink-muted">
                No receipt attached
              </p>
            ) : receiptLoading ? (
              <div className="mt-3 space-y-2" aria-label="Loading Receipt" aria-busy="true">
                <div className="h-52 w-full animate-pulse rounded-lg bg-surface-subtle" />
                <div className="h-3 w-40 animate-pulse rounded bg-surface-subtle" />
              </div>
            ) : receiptMissing || !receiptUrl ? (
              <div className="mt-3 rounded-lg border border-dashed border-border-hairline bg-pearl p-4 text-sm text-ink-muted">
                Receipt <span className="font-medium text-ink">{currentItem.receipt.name}</span> could not be loaded.
              </div>
            ) : isImage ? (
              <div className="mt-3 space-y-2">
                <div
                  className={`overflow-hidden rounded-lg border border-border-hairline bg-pearl ${
                    zoomed ? 'max-h-none' : 'max-h-96'
                  }`}
                >
                  <img
                    src={receiptUrl}
                    alt={`Receipt for ${currentItem.name}`}
                    className={`w-full cursor-pointer transition-transform ${
                      zoomed ? 'object-contain' : 'max-h-96 object-contain'
                    }`}
                    onClick={() => setZoomed((z) => !z)}
                  />
                </div>
                <p className="tabular-nums text-xs text-ink-muted">
                  {currentItem.receipt.name} · {formatFileSize(currentItem.receipt.size)}
                </p>
              </div>
            ) : isPdf ? (
              <div className="mt-3 space-y-2">
                <div className="overflow-hidden rounded-lg border border-border-hairline bg-pearl">
                  <iframe
                    src={receiptUrl}
                    title={`Receipt PDF for ${currentItem.name}`}
                    className="h-96 w-full"
                  />
                </div>
                <p className="tabular-nums text-xs text-ink-muted">
                  {currentItem.receipt.name} · {formatFileSize(currentItem.receipt.size)}
                </p>
              </div>
            ) : (
              <div className="mt-3 flex items-center gap-3 rounded-lg border border-border-hairline bg-pearl p-3.5">
                <FileText className="h-5 w-5 shrink-0 text-ink-muted" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-ink">
                    {currentItem.receipt.name}
                  </p>
                  <p className="tabular-nums text-xs text-ink-muted">
                    {formatFileSize(currentItem.receipt.size)}
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Subtle timestamps */}
          <div className="border-t border-border-hairline pt-6 text-xs text-ink-muted">
            <span className="tabular-nums">
              Added {new Date(currentItem.createdAt).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })}
            </span>
            {currentItem.updatedAt !== currentItem.createdAt && (
              <>
                <span aria-hidden="true"> · </span>
                <span className="tabular-nums">
                  Updated {new Date(currentItem.updatedAt).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })}
                </span>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
