import { Archive, SearchX } from 'lucide-react';

interface EmptyStateProps {
  mode: 'empty' | 'filtered';
}

export function EmptyState({ mode }: EmptyStateProps) {
  if (mode === 'filtered') {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border-hairline bg-surface px-6 py-16 text-center">
        <div className="flex h-11 w-11 items-center justify-center rounded-full bg-pearl text-ink-muted">
          <SearchX className="h-5 w-5" />
        </div>
        <h3 className="font-display mt-3 text-lg font-semibold text-ink">
          No matching items
        </h3>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border-hairline bg-surface px-6 py-20 text-center">
      <div className="flex h-11 w-11 items-center justify-center rounded-full bg-pearl text-ink-muted">
        <Archive className="h-5 w-5" />
      </div>
      <h2 className="font-display mt-3 text-lg font-semibold text-ink">
        Your stash is empty
      </h2>
    </div>
  );
}
