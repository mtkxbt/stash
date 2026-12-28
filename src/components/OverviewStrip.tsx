import type { CurrencySummary } from '../domain/currency';
import type { OverviewCounts } from '../domain/filter';
import type { CurrencyCode, WarrantyStatus } from '../types/stash';

interface OverviewStripProps {
  counts: OverviewCounts;
  currencySummaries: CurrencySummary[];
  activeStatusFilter: 'ALL' | WarrantyStatus;
  activeCurrencyFilter: 'ALL' | CurrencyCode;
  onSelectStatus: (status: 'ALL' | WarrantyStatus) => void;
  onSelectCurrency: (currency: 'ALL' | CurrencyCode) => void;
}

export function OverviewStrip({
  counts,
  currencySummaries,
  activeStatusFilter,
  activeCurrencyFilter,
  onSelectStatus,
  onSelectCurrency,
}: OverviewStripProps) {
  const statusItems: Array<{
    key: 'ALL' | WarrantyStatus;
    label: string;
    count: number;
    tone: string;
    activeBg: string;
  }> = [
    {
      key: 'ALL',
      label: 'Total',
      count: counts.total,
      tone: 'text-ink',
      activeBg: 'bg-accent-soft',
    },
    {
      key: 'active',
      label: 'Active',
      count: counts.active,
      tone: 'text-active',
      activeBg: 'bg-active-soft',
    },
    {
      key: 'expiring',
      label: 'Expiring Soon',
      count: counts.expiring,
      tone: 'text-expiring',
      activeBg: 'bg-expiring-soft',
    },
    {
      key: 'expired',
      label: 'Expired',
      count: counts.expired,
      tone: 'text-danger',
      activeBg: 'bg-danger-soft',
    },
  ];

  return (
    <section
      aria-label="Portfolio Overview"
      className="rounded-xl border border-border-hairline bg-surface"
    >
      <div className="grid grid-cols-1 divide-y divide-border-hairline lg:grid-cols-12 lg:divide-x lg:divide-y-0">
        {/* Warranty counts */}
        <div className="grid grid-cols-2 gap-2 p-2 sm:grid-cols-4 lg:col-span-5">
          {statusItems.map((entry) => {
            const isSelected = activeStatusFilter === entry.key;
            return (
              <button
                key={entry.key}
                type="button"
                onClick={() =>
                  onSelectStatus(
                    entry.key === 'ALL' || isSelected ? 'ALL' : entry.key
                  )
                }
                className={`flex flex-col items-start justify-center rounded-lg border border-transparent px-2.5 py-1.5 text-left transition-colors focus-visible:border-focus-ring focus-visible:outline-none focus-visible:shadow-none ${
                  isSelected
                    ? entry.activeBg
                    : 'hover:bg-surface-subtle'
                }`}
              >
                <span className="whitespace-nowrap text-xs font-medium text-ink-muted">
                  {entry.label}
                </span>
                <span
                  className={`tabular-nums mt-0.5 text-lg font-semibold leading-tight ${entry.tone}`}
                >
                  {entry.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Grouped currency spending totals (never mixed or converted) */}
        <div className="grid grid-cols-1 gap-2 p-2 sm:grid-cols-3 lg:col-span-7">
          {currencySummaries.map((summary) => {
            const isSelected = activeCurrencyFilter === summary.currency;
            return (
              <button
                key={summary.currency}
                type="button"
                onClick={() =>
                  onSelectCurrency(isSelected ? 'ALL' : summary.currency)
                }
                className={`flex flex-col items-start justify-center rounded-lg border border-transparent px-2.5 py-1.5 text-left transition-colors focus-visible:border-focus-ring focus-visible:outline-none focus-visible:shadow-none ${
                  isSelected
                    ? 'bg-accent-soft'
                    : 'hover:bg-surface-subtle'
                }`}
              >
                <span className="tabular-nums whitespace-nowrap text-xs font-medium text-ink-muted">
                  {summary.count} {summary.count === 1 ? 'item' : 'items'}
                </span>
                <span className="tabular-nums mt-0.5 max-w-full truncate text-lg font-semibold leading-tight text-ink">
                  {summary.formattedTotal}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
