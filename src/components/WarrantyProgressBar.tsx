import { getStatusVisualClasses } from '../domain/warranty';
import type { WarrantyInfo } from '../types/stash';

interface WarrantyProgressBarProps {
  warranty: WarrantyInfo;
}

export function WarrantyProgressBar({ warranty }: WarrantyProgressBarProps) {
  const styles = getStatusVisualClasses(warranty.status);

  const badgeBg =
    warranty.status === 'active'
      ? 'bg-active-soft'
      : warranty.status === 'expiring'
        ? 'bg-expiring-soft'
        : warranty.status === 'expired'
          ? 'bg-danger-soft'
          : 'bg-surface-subtle';

  if (!warranty.hasWarranty) {
    return (
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span
            className={`inline-flex items-center rounded-md px-2 py-0.5 font-medium ${badgeBg} ${styles.text}`}
          >
            No Warranty
          </span>
        </div>
        <div className={`h-1.5 w-full overflow-hidden rounded-full ${styles.track}`} />
      </div>
    );
  }

  // Fill bar represents remaining coverage time so active items look reassuringly full
  const barWidth = warranty.status === 'expired' ? 100 : Math.max(4, warranty.remainingPercent);

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span
          className={`inline-flex items-center whitespace-nowrap rounded-md px-2 py-0.5 font-medium ${badgeBg} ${styles.text}`}
        >
          {warranty.statusLabel}
        </span>
        <span className="tabular-nums truncate text-ink-muted">
          {warranty.remainingLabel}
        </span>
      </div>
      <div
        className={`h-1.5 w-full overflow-hidden rounded-full ${styles.track}`}
        role="progressbar"
        aria-valuenow={warranty.status === 'expired' ? 0 : warranty.remainingPercent}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`Warranty status: ${warranty.statusLabel}, ${warranty.remainingLabel}`}
      >
        <div
          className={`h-full rounded-full transition-all duration-300 ${styles.bar}`}
          style={{ width: `${barWidth}%` }}
        />
      </div>
    </div>
  );
}
