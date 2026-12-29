import { useEffect, useState } from 'react';
import { useAnimatedPresence } from '../hooks/useAnimatedPresence';
import { Spinner } from './Spinner';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description?: string;
  confirmLabel: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel = 'Cancel',
  destructive = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const [submitting, setSubmitting] = useState(false);
  const { mounted, closing } = useAnimatedPresence(open, 160);

  useEffect(() => {
    if (open) {
      setSubmitting(false);
    }
  }, [open]);

  if (!mounted) return null;

  const handleConfirm = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      await onConfirm();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center bg-backdrop p-4 ${
        closing ? 'animate-stash-fade-out pointer-events-none' : 'animate-stash-fade'
      }`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting && !closing) onCancel();
      }}
    >
      <div
        className={`w-full rounded-xl border border-border-hairline bg-surface p-5 shadow-sm ${
          closing ? 'animate-stash-sheet-out' : 'animate-stash-sheet'
        } ${description ? 'max-w-[320px]' : 'max-w-[280px]'}`}
      >
        <h3
          id="confirm-dialog-title"
          className="font-display text-center text-lg font-semibold text-ink"
        >
          {title}
        </h3>
        {description && (
          <p className="mt-2 text-center text-sm text-ink-muted">{description}</p>
        )}

        <div className="mt-4 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={submitting}
            className="inline-flex h-9 w-full items-center justify-center rounded-full border border-border-hairline bg-surface px-4 text-sm font-semibold text-ink transition-colors hover:bg-surface-subtle focus-visible:border-focus-ring focus-visible:outline-none focus-visible:shadow-none"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={submitting}
            aria-busy={submitting}
            className={`relative inline-flex h-9 w-full items-center justify-center rounded-full border px-4 text-sm font-semibold transition-colors focus-visible:border-focus-ring focus-visible:outline-none focus-visible:shadow-none disabled:cursor-not-allowed disabled:opacity-50 ${
              destructive
                ? 'border-transparent bg-danger-fill text-on-danger hover:opacity-90'
                : 'border-accent-border bg-accent text-on-accent hover:bg-accent-hover'
            }`}
          >
            <span className={submitting ? 'invisible' : ''}>{confirmLabel}</span>
            {submitting && (
              <span className="absolute inset-0 flex items-center justify-center">
                <Spinner />
              </span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
