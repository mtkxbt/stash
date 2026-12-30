import type { WarrantyInfo, WarrantyStatus, WarrantyUnit } from '../types/stash';

export const EXPIRING_SOON_DAYS = 30;

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function getTodayDateString(): string {
  const now = new Date();
  return formatDateParts(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

export function formatDateParts(year: number, month: number, day: number): string {
  const y = String(year).padStart(4, '0');
  const m = String(month).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseLocalDate(dateStr: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const [y, m, d] = dateStr.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  if (date.getFullYear() !== y || date.getMonth() !== m - 1 || date.getDate() !== d) {
    return null;
  }
  date.setHours(0, 0, 0, 0);
  return date;
}

function getDaysInMonth(year: number, monthIndexZeroBased: number): number {
  return new Date(year, monthIndexZeroBased + 1, 0).getDate();
}

export function addMonthsCalendarSafe(date: Date, months: number): Date {
  const year = date.getFullYear();
  const month = date.getMonth() + months;
  const targetYear = year + Math.floor(month / 12);
  const targetMonth = ((month % 12) + 12) % 12;
  const day = Math.min(date.getDate(), getDaysInMonth(targetYear, targetMonth));
  const result = new Date(targetYear, targetMonth, day);
  result.setHours(0, 0, 0, 0);
  return result;
}

export function addDaysCalendarSafe(date: Date, days: number): Date {
  const result = new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
  result.setHours(0, 0, 0, 0);
  return result;
}

export function formatReadableDate(dateStr: string | null): string {
  if (!dateStr) return '—';
  const parsed = parseLocalDate(dateStr);
  if (!parsed) return dateStr;
  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(parsed);
}

export function formatWarrantyDuration(value: number, unit: WarrantyUnit): string {
  if (unit === 'none' || !value || value <= 0) return 'No Warranty';
  if (unit === 'days') {
    return value === 1 ? '1 day' : `${value} days`;
  }
  if (unit === 'years') {
    return value === 1 ? '1 year' : `${value} years`;
  }
  return value === 1 ? '1 month' : `${value} months`;
}

export function getStatusLabel(status: WarrantyStatus): string {
  switch (status) {
    case 'active':
      return 'Active';
    case 'expiring':
      return 'Expiring Soon';
    case 'expired':
      return 'Expired';
    case 'none':
      return 'No Warranty';
  }
}

export function formatDaysDelta(days: number): string {
  if (days === 0) return 'Expires today';
  const abs = Math.abs(days);

  let span: string;
  if (abs < 30) {
    span = abs === 1 ? '1 day' : `${abs} days`;
  } else if (abs < 365) {
    const months = Math.floor(abs / 30);
    const remainderDays = abs % 30;
    if (days > 0 && abs < 60 && remainderDays > 0) {
      span = `${months} mo ${remainderDays}d`;
    } else {
      span = months === 1 ? '1 month' : `${months} months`;
    }
  } else {
    const years = Math.floor(abs / 365);
    const remainingMonths = Math.floor((abs % 365) / 30);
    if (remainingMonths > 0) {
      span = `${years} ${years === 1 ? 'yr' : 'yrs'} ${remainingMonths} mo`;
    } else {
      span = years === 1 ? '1 year' : `${years} years`;
    }
  }

  return days > 0 ? `${span} left` : `Expired ${span} ago`;
}

export function calculateWarrantyInfo(
  purchaseDateStr: string,
  warrantyValue: number,
  warrantyUnit: WarrantyUnit,
  referenceDateStr?: string
): WarrantyInfo {
  const durationLabel = formatWarrantyDuration(warrantyValue, warrantyUnit);

  if (warrantyUnit === 'none' || !warrantyValue || warrantyValue <= 0) {
    return {
      hasWarranty: false,
      expiryDate: null,
      status: 'none',
      statusLabel: getStatusLabel('none'),
      daysRemaining: null,
      totalDays: null,
      remainingLabel: 'No warranty logged',
      elapsedPercent: 0,
      remainingPercent: 0,
      durationLabel: 'No Warranty',
    };
  }

  const purchaseDate = parseLocalDate(purchaseDateStr);
  if (!purchaseDate) {
    return {
      hasWarranty: false,
      expiryDate: null,
      status: 'none',
      statusLabel: getStatusLabel('none'),
      daysRemaining: null,
      totalDays: null,
      remainingLabel: 'Could not read purchase date',
      elapsedPercent: 0,
      remainingPercent: 0,
      durationLabel,
    };
  }

  const expiry =
    warrantyUnit === 'days'
      ? addDaysCalendarSafe(purchaseDate, warrantyValue)
      : addMonthsCalendarSafe(
          purchaseDate,
          warrantyUnit === 'years' ? warrantyValue * 12 : warrantyValue
        );
  const expiryDateStr = formatDateParts(
    expiry.getFullYear(),
    expiry.getMonth() + 1,
    expiry.getDate()
  );

  const today = referenceDateStr
    ? parseLocalDate(referenceDateStr) ?? parseLocalDate(getTodayDateString())!
    : parseLocalDate(getTodayDateString())!;

  const toUtcCalendarDay = (date: Date) =>
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  const diffCalendarDays = (from: Date, to: Date) =>
    Math.round((toUtcCalendarDay(to) - toUtcCalendarDay(from)) / MS_PER_DAY);

  const totalDays = Math.max(1, diffCalendarDays(purchaseDate, expiry));
  const daysRemaining = diffCalendarDays(today, expiry);
  const elapsedDays = Math.max(0, Math.min(totalDays, diffCalendarDays(purchaseDate, today)));

  let status: WarrantyStatus;
  if (daysRemaining < 0) {
    status = 'expired';
  } else if (daysRemaining <= EXPIRING_SOON_DAYS) {
    status = 'expiring';
  } else {
    status = 'active';
  }

  const elapsedPercent =
    daysRemaining < 0 ? 100 : Math.max(0, Math.min(100, Math.round((elapsedDays / totalDays) * 100)));
  const remainingPercent = Math.max(0, 100 - elapsedPercent);

  return {
    hasWarranty: true,
    expiryDate: expiryDateStr,
    status,
    statusLabel: getStatusLabel(status),
    daysRemaining,
    totalDays,
    remainingLabel: formatDaysDelta(daysRemaining),
    elapsedPercent,
    remainingPercent,
    durationLabel,
  };
}

export function getStatusVisualClasses(status: WarrantyStatus): {
  text: string;
  bar: string;
  track: string;
  surface: string;
} {
  switch (status) {
    case 'active':
      return {
        text: 'text-active',
        bar: 'bg-active',
        track: 'bg-surface-subtle',
        surface: 'bg-active-soft border-border-hairline',
      };
    case 'expiring':
      return {
        text: 'text-expiring',
        bar: 'bg-expiring',
        track: 'bg-surface-subtle',
        surface: 'bg-expiring-soft border-border-hairline',
      };
    case 'expired':
      return {
        text: 'text-danger',
        bar: 'bg-danger',
        track: 'bg-surface-subtle',
        surface: 'bg-danger-soft border-danger/25',
      };
    case 'none':
      return {
        text: 'text-ink-muted',
        bar: 'bg-ink-muted',
        track: 'bg-surface-subtle',
        surface: 'bg-surface-subtle border-border-hairline',
      };
  }
}
