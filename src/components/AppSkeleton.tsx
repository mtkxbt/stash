export function OverviewStripSkeleton() {
  return (
    <section
      aria-hidden="true"
      className="rounded-xl border border-border-hairline bg-surface"
    >
      <div className="grid grid-cols-1 divide-y divide-border-hairline lg:grid-cols-12 lg:divide-x lg:divide-y-0">
        {/* Warranty counts skeleton */}
        <div className="grid grid-cols-2 gap-2 p-2 sm:grid-cols-4 lg:col-span-5">
          {[0, 1, 2, 3].map((idx) => (
            <div key={idx} className="flex flex-col gap-1.5 rounded-lg px-2.5 py-1.5">
              <div className="h-3 w-12 animate-pulse rounded bg-surface-subtle" />
              <div className="h-5 w-8 animate-pulse rounded bg-surface-subtle" />
            </div>
          ))}
        </div>

        {/* Currency totals skeleton */}
        <div className="grid grid-cols-1 gap-2 p-2 sm:grid-cols-3 lg:col-span-7">
          {[0, 1, 2].map((idx) => (
            <div key={idx} className="flex flex-col gap-1.5 rounded-lg px-2.5 py-1.5">
              <div className="h-3 w-16 animate-pulse rounded bg-surface-subtle" />
              <div className="h-5 w-24 animate-pulse rounded bg-surface-subtle" />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export function ToolbarSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-2 sm:flex-row sm:items-center">
      <div className="h-9 min-w-0 flex-1 animate-pulse rounded-full bg-surface-subtle" />
      <div className="flex shrink-0 items-center gap-2">
        <div className="h-9 flex-1 animate-pulse rounded-full bg-surface-subtle sm:w-[186px] sm:flex-none" />
        <div className="h-9 w-9 shrink-0 animate-pulse rounded-full bg-surface-subtle" />
      </div>
    </div>
  );
}

export function ItemGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div
      aria-hidden="true"
      className="grid grid-cols-1 items-start gap-3 md:grid-cols-2 lg:grid-cols-3"
    >
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="flex flex-col justify-between rounded-xl border border-border-hairline bg-surface p-3.5"
        >
          <div>
            <div className="flex items-start justify-between gap-2">
              <div className="h-[18px] w-2/3 animate-pulse rounded bg-surface-subtle" />
              <div className="h-3.5 w-3.5 shrink-0 animate-pulse rounded bg-surface-subtle" />
            </div>
            <div className="mt-2 h-3 w-1/2 animate-pulse rounded bg-surface-subtle" />
            <div className="mt-3 h-5 w-24 animate-pulse rounded bg-surface-subtle" />
          </div>

          <div className="mt-3 border-t border-border-hairline pt-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="h-3 w-14 animate-pulse rounded bg-surface-subtle" />
              <div className="h-3 w-16 animate-pulse rounded bg-surface-subtle" />
            </div>
            <div className="mt-2 h-1.5 w-full animate-pulse rounded-full bg-surface-subtle" />
            <div className="mt-2 flex items-center justify-between gap-2">
              <div className="h-3 w-12 animate-pulse rounded bg-surface-subtle" />
              <div className="h-3 w-20 animate-pulse rounded bg-surface-subtle" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function SidebarCategoriesSkeleton() {
  const widths = ['w-24', 'w-20', 'w-28', 'w-16', 'w-24'];
  return (
    <div aria-hidden="true" className="flex flex-col gap-1">
      {widths.map((w, idx) => (
        <div
          key={idx}
          className="flex h-9 w-full items-center justify-between gap-2 rounded-[8px] px-3"
        >
          <div className={`h-3.5 ${w} animate-pulse rounded bg-surface-subtle`} />
          <div className="h-5 w-7 shrink-0 animate-pulse rounded-full bg-surface-subtle" />
        </div>
      ))}
    </div>
  );
}

export function FullShellSkeleton() {
  return (
    <div
      className="flex min-h-screen flex-col bg-canvas text-ink"
      aria-label="Loading"
      aria-busy="true"
    >
      {/* Top bar skeleton */}
      <header className="sticky top-0 z-30 h-16 w-full shrink-0 border-b border-border-hairline bg-surface">
        <div className="flex h-full w-full items-center justify-between gap-3 px-4 md:px-6">
          <div className="h-5 w-14 animate-pulse rounded bg-surface-subtle" />
          <div className="flex items-center gap-2">
            <div className="h-9 w-9 animate-pulse rounded-full bg-surface-subtle md:hidden" />
            <div className="h-9 w-9 animate-pulse rounded-full bg-surface-subtle" />
          </div>
        </div>
      </header>

      {/* Desktop sidebar skeleton */}
      <aside className="hidden md:fixed md:top-16 md:bottom-0 md:left-0 md:z-20 md:flex md:w-[256px] md:flex-col md:border-r md:border-border-hairline md:bg-surface">
        <div className="p-3">
          <div className="flex h-9 items-center justify-between rounded-[8px] px-3">
            <div className="h-3.5 w-12 animate-pulse rounded bg-surface-subtle" />
            <div className="h-5 w-7 animate-pulse rounded-full bg-surface-subtle" />
          </div>
        </div>
        <div className="flex flex-1 flex-col border-t border-border-hairline p-3">
          <div className="flex items-center gap-2">
            <div className="h-9 flex-1 animate-pulse rounded-full bg-surface-subtle" />
            <div className="h-9 w-9 shrink-0 animate-pulse rounded-full bg-surface-subtle" />
          </div>
          <div className="mt-2">
            <SidebarCategoriesSkeleton />
          </div>
        </div>
        <div className="flex items-center gap-2 border-t border-border-hairline px-3 py-2">
          <div className="h-9 w-9 animate-pulse rounded-full bg-surface-subtle" />
          <div className="h-9 w-9 animate-pulse rounded-full bg-surface-subtle" />
        </div>
      </aside>

      {/* Main area skeleton */}
      <div className="flex flex-1 flex-col md:pl-[256px]">
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <div className="space-y-6">
            <OverviewStripSkeleton />
            <ToolbarSkeleton />
            <ItemGridSkeleton />
          </div>
        </main>
      </div>
    </div>
  );
}
