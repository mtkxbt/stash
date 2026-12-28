import { PanelLeft, Plus } from 'lucide-react';

interface TopBarProps {
  onGoHome: () => void;
  onAddItem: () => void;
  onOpenMobileNav: () => void;
}

export function TopBar({
  onGoHome,
  onAddItem,
  onOpenMobileNav,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 h-16 w-full shrink-0 border-b border-border-hairline bg-surface">
      <div className="flex h-full w-full items-center justify-between gap-3 px-4 md:px-6">
        {/* Left: app brand seamlessly across the full-width header */}
        <div className="flex min-w-0 items-center">
          <button
            type="button"
            onClick={onGoHome}
            className="rounded-[6px] border border-transparent font-brand whitespace-nowrap text-2xl font-semibold leading-none tracking-tight text-ink transition-opacity hover:opacity-80 focus-visible:border-focus-ring focus-visible:outline-none focus-visible:shadow-none"
          >
            Stash
          </button>
        </div>

        {/* Right: mobile panel sidebar toggle + primary pill + action */}
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={onOpenMobileNav}
            aria-label="Open Navigation Menu"
            title="Open Navigation Menu"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-transparent bg-transparent text-ink-muted transition-colors hover:bg-surface-subtle hover:text-ink focus-visible:border-focus-ring focus-visible:outline-none focus-visible:shadow-none md:hidden"
          >
            <PanelLeft className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onAddItem}
            aria-label="Add Item"
            title="Add Item"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-accent-border bg-accent text-on-accent transition-colors hover:bg-accent-hover focus-visible:border-focus-ring focus-visible:outline-none focus-visible:shadow-none"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>
      </div>
    </header>
  );
}
