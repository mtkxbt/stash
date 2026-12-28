import { ArrowDown, ArrowUp, Search, X } from 'lucide-react';
import type { RefObject } from 'react';
import type { FilterState, SortField } from '../types/stash';
import { CustomSelect } from './CustomSelect';

interface FilterToolbarProps {
  filters: FilterState;
  searchInputRef: RefObject<HTMLInputElement | null>;
  onChangeFilters: (next: Partial<FilterState>) => void;
}

const SORT_OPTIONS: Array<{ value: SortField; label: string }> = [
  { value: 'purchaseDate', label: 'Purchase Date' },
  { value: 'expiryDate', label: 'Expiry Date' },
  { value: 'price', label: 'Price' },
  { value: 'name', label: 'Name' },
];

export function FilterToolbar({
  filters,
  searchInputRef,
  onChangeFilters,
}: FilterToolbarProps) {
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
      {/* Search */}
      <div className="relative min-w-0 flex-1">
        <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink-muted" />
        <input
          ref={searchInputRef}
          type="text"
          autoComplete="off"
          value={filters.query}
          onChange={(e) => onChangeFilters({ query: e.target.value })}
          placeholder="Search"
          aria-label="Search Logged Items"
          className="h-9 w-full rounded-full border border-border-hairline bg-surface pr-10 pl-10 text-sm text-ink placeholder:text-ink-muted transition-colors outline-none shadow-none focus:border-focus-ring focus:outline-none focus:shadow-none sm:pr-14"
        />
        {filters.query ? (
          <button
            type="button"
            onClick={() => onChangeFilters({ query: '' })}
            aria-label="Clear Search"
            title="Clear Search"
            className="absolute top-1/2 right-1.5 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full border border-transparent bg-transparent text-ink-muted transition-colors hover:bg-surface-subtle hover:text-ink focus-visible:border-focus-ring focus-visible:outline-none focus-visible:shadow-none"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        ) : (
          <kbd className="pointer-events-none absolute top-1/2 right-3 hidden -translate-y-1/2 rounded border border-border-hairline bg-pearl px-1.5 py-0.5 text-xs text-ink-muted sm:inline-block">
            /
          </kbd>
        )}
      </div>

      {/* Sort */}
      <div className="flex shrink-0 items-center gap-2">
        <CustomSelect
          value={filters.sortField}
          prefix="Sort: "
          ariaLabel="Sort Items By"
          align="right"
          onChange={(sortField) =>
            onChangeFilters({ sortField: sortField as SortField })
          }
          options={SORT_OPTIONS.map((opt) => ({
            value: opt.value,
            label: opt.label,
          }))}
          className="min-w-0 flex-1 sm:flex-none sm:min-w-[186px]"
          buttonClassName="h-9 rounded-full px-3.5"
          menuClassName="min-w-[180px]"
        />
        <button
          type="button"
          onClick={() =>
            onChangeFilters({
              sortDirection: filters.sortDirection === 'asc' ? 'desc' : 'asc',
            })
          }
          aria-label={
            filters.sortDirection === 'asc'
              ? 'Sort Descending'
              : 'Sort Ascending'
          }
          title={
            filters.sortDirection === 'asc'
              ? 'Ascending — click for descending'
              : 'Descending — click for ascending'
          }
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border-hairline bg-surface text-ink-muted transition-colors hover:bg-surface-subtle hover:text-ink focus-visible:border-focus-ring focus-visible:outline-none focus-visible:shadow-none"
        >
          {filters.sortDirection === 'asc' ? (
            <ArrowUp className="h-4 w-4" />
          ) : (
            <ArrowDown className="h-4 w-4" />
          )}
        </button>
      </div>
    </div>
  );
}
