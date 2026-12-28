import { Paperclip } from 'lucide-react';
import { formatMoney } from '../domain/currency';
import type { EnrichedStashItem } from '../domain/filter';
import { formatReadableDate } from '../domain/warranty';
import { WarrantyProgressBar } from './WarrantyProgressBar';

interface ItemCollectionProps {
  entries: EnrichedStashItem[];
  onSelectItem: (itemId: string) => void;
}

export function ItemCollection({
  entries,
  onSelectItem,
}: ItemCollectionProps) {
  return (
    <div className="grid grid-cols-1 items-start gap-3 md:grid-cols-2 lg:grid-cols-3">
      {entries.map(({ item, warranty }) => (
        <button
          key={item.id}
          type="button"
          onClick={() => onSelectItem(item.id)}
          className="group flex flex-col justify-between rounded-xl border border-border-hairline bg-surface p-3.5 text-left transition-colors hover:bg-surface-subtle/40 focus-visible:border-focus-ring focus-visible:outline-none focus-visible:shadow-none"
        >
          <div>
            <div className="flex items-start justify-between gap-2">
              <h3 className="font-display line-clamp-2 text-sm font-semibold leading-snug text-ink">
                {item.name}
              </h3>
              {item.receipt && (
                <Paperclip
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-muted"
                  aria-label="Receipt Attached"
                />
              )}
            </div>

            {/* Primary price figure */}
            <p className="tabular-nums mt-2 text-lg font-semibold leading-tight tracking-tight text-ink">
              {formatMoney(item.price, item.currency)}
            </p>
          </div>

          <div className="mt-2.5 border-t border-border-hairline pt-2.5">
            <WarrantyProgressBar warranty={warranty} />
            <div className="mt-1.5 flex items-center justify-between gap-2 text-xs text-ink-muted">
              <span className="tabular-nums">
                {warranty.hasWarranty ? warranty.durationLabel : 'No Coverage'}
              </span>
              <span className="tabular-nums">
                {warranty.expiryDate
                  ? `Until ${formatReadableDate(warranty.expiryDate)}`
                  : '—'}
              </span>
            </div>
          </div>
        </button>
      ))}
    </div>
  );
}
