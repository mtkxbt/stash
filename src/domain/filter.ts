import type { FilterState, StashItem, WarrantyInfo } from '../types/stash';
import { calculateWarrantyInfo } from './warranty';

export interface EnrichedStashItem {
  item: StashItem;
  warranty: WarrantyInfo;
}

export interface OverviewCounts {
  total: number;
  active: number;
  expiring: number;
  expired: number;
  none: number;
}

export function enrichItems(items: StashItem[], referenceDate?: string): EnrichedStashItem[] {
  return items.map((item) => ({
    item,
    warranty: calculateWarrantyInfo(
      item.purchaseDate,
      item.warrantyValue,
      item.warrantyUnit,
      referenceDate
    ),
  }));
}

export function computeOverviewCounts(enriched: EnrichedStashItem[]): OverviewCounts {
  const counts: OverviewCounts = {
    total: enriched.length,
    active: 0,
    expiring: 0,
    expired: 0,
    none: 0,
  };

  for (const entry of enriched) {
    counts[entry.warranty.status] += 1;
  }

  return counts;
}

export function filterAndSortItems(
  enriched: EnrichedStashItem[],
  filters: FilterState
): EnrichedStashItem[] {
  const q = filters.query.trim().toLowerCase();

  const filtered = enriched.filter(({ item, warranty }) => {
    if (filters.currency !== 'ALL' && item.currency !== filters.currency) {
      return false;
    }
    if (filters.status !== 'ALL' && warranty.status !== filters.status) {
      return false;
    }
    if (
      filters.category !== null &&
      item.category.toLowerCase() !== filters.category.toLowerCase()
    ) {
      return false;
    }
    if (q) {
      const haystack = [
        item.name,
        item.category,
        item.store,
        item.serialNumber,
        item.notes,
        item.currency,
        warranty.statusLabel,
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(q)) {
        return false;
      }
    }
    return true;
  });

  const direction = filters.sortDirection === 'asc' ? 1 : -1;

  return filtered.sort((a, b) => {
    switch (filters.sortField) {
      case 'name': {
        return a.item.name.localeCompare(b.item.name, undefined, { sensitivity: 'base' }) * direction;
      }
      case 'price': {
        // Group same currency sensibly when comparing different currencies if unsorted
        if (a.item.currency !== b.item.currency && filters.currency === 'ALL') {
          return a.item.currency.localeCompare(b.item.currency);
        }
        return (a.item.price - b.item.price) * direction;
      }
      case 'expiryDate': {
        const aExp = a.warranty.expiryDate;
        const bExp = b.warranty.expiryDate;
        if (!aExp && !bExp) return a.item.name.localeCompare(b.item.name);
        if (!aExp) return 1; // Always push "no warranty" to the end
        if (!bExp) return -1;
        return aExp.localeCompare(bExp) * direction;
      }
      case 'purchaseDate':
      default: {
        const cmp = a.item.purchaseDate.localeCompare(b.item.purchaseDate);
        if (cmp !== 0) return cmp * direction;
        return a.item.createdAt.localeCompare(b.item.createdAt) * direction;
      }
    }
  });
}

export const INITIAL_FILTERS: FilterState = {
  query: '',
  currency: 'ALL',
  status: 'ALL',
  category: null,
  sortField: 'purchaseDate',
  sortDirection: 'desc',
};
