import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import type { ToastMessage } from '../types/stash';

interface ToastContainerProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-atomic="false"
      className="pointer-events-none fixed right-4 bottom-20 z-50 flex w-[calc(100%-2rem)] max-w-sm flex-col gap-3 sm:right-6 sm:bottom-6"
    >
      {toasts.map((toast) => {
        const icon =
          toast.type === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-active" />
          ) : toast.type === 'error' ? (
            <AlertCircle className="h-4 w-4 shrink-0 text-danger" />
          ) : (
            <Info className="h-4 w-4 shrink-0 text-accent-ink" />
          );

        return (
          <div
            key={toast.id}
            role="status"
            className="animate-stash-toast pointer-events-auto flex items-center gap-2 rounded-lg border border-border-hairline bg-surface px-3.5 py-3 text-sm text-ink shadow-sm"
          >
            <div className="shrink-0">{icon}</div>
            <p className="flex-1 leading-snug">{toast.message}</p>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="Dismiss Notification"
              title="Dismiss Notification"
              className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-transparent bg-transparent text-ink-muted transition-colors hover:bg-surface-subtle hover:text-ink focus-visible:border-focus-ring focus-visible:outline-none focus-visible:shadow-none"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
