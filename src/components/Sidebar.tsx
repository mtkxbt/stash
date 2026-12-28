import { useMemo, useState } from 'react';
import { LogOut, Moon, Plus, Search, Sun, Tag, X } from 'lucide-react';
import { useAnimatedPresence } from '../hooks/useAnimatedPresence';
import type { CategoryRecord, ThemeMode } from '../types/stash';
import { SidebarCategoriesSkeleton } from './AppSkeleton';

interface SidebarProps {
  activeCategory: string | null;
  categories: CategoryRecord[];
  categoryCounts: Map<string, number>;
  totalItemCount: number;
  loading?: boolean;
  theme: ThemeMode;
  onSelectAllItems: () => void;
  onSelectCategory: (categoryName: string) => void;
  onOpenManageCategories: () => void;
  onToggleTheme: () => void;
  onSignOut: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

function CountPill({ count, active }: { count: number; active: boolean }) {
  return (
    <span
      className={`tabular-nums inline-flex min-w-[22px] shrink-0 items-center justify-center rounded-full px-2 py-0.5 text-xs font-medium leading-none transition-colors ${
        active
          ? 'bg-surface text-accent-ink'
          : 'bg-surface-subtle text-ink-muted'
      }`}
    >
      {count}
    </span>
  );
}

function SidebarContent({
  activeCategory,
  categories,
  categoryCounts,
  totalItemCount,
  loading = false,
  categoryQuery,
  onCategoryQueryChange,
  theme,
  onSelectAllItems,
  onSelectCategory,
  onOpenManageCategories,
  onToggleTheme,
  onSignOut,
}: {
  activeCategory: string | null;
  categories: CategoryRecord[];
  categoryCounts: Map<string, number>;
  totalItemCount: number;
  loading?: boolean;
  categoryQuery: string;
  onCategoryQueryChange: (value: string) => void;
  theme: ThemeMode;
  onSelectAllItems: () => void;
  onSelectCategory: (categoryName: string) => void;
  onOpenManageCategories: () => void;
  onToggleTheme: () => void;
  onSignOut: () => void;
}) {
  const isAllActive = activeCategory === null;

  return (
    <>
      <nav aria-label="Primary" className="flex shrink-0 flex-col gap-1 p-3">
        <button
          type="button"
          onClick={onSelectAllItems}
          aria-current={isAllActive ? 'page' : undefined}
          className={`flex h-9 w-full items-center justify-between gap-2 rounded-[8px] border border-transparent px-3 text-sm transition-colors focus-visible:border-focus-ring focus-visible:outline-none focus-visible:shadow-none ${
            isAllActive
              ? 'bg-accent-soft font-semibold text-accent-ink'
              : 'bg-transparent font-medium text-ink-muted hover:bg-surface-subtle hover:text-ink'
          }`}
        >
          <span className="truncate">Items</span>
          {loading ? (
            <span
              aria-hidden="true"
              className="h-5 w-7 shrink-0 animate-pulse rounded-full bg-surface-subtle"
            />
          ) : (
            <CountPill count={totalItemCount} active={isAllActive} />
          )}
        </button>
      </nav>

      {/* Categories section */}
      <div className="flex min-h-0 flex-1 flex-col border-t border-border-hairline p-3">
        <div className="flex shrink-0 items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted"
              aria-hidden="true"
            />
            <input
              type="text"
              autoComplete="off"
              value={categoryQuery}
              onChange={(e) => onCategoryQueryChange(e.target.value)}
              placeholder="Search Category"
              aria-label="Search Categories"
              className={`h-9 w-full rounded-full border border-border-hairline bg-surface pl-8 text-sm text-ink placeholder:text-ink-muted transition-colors outline-none shadow-none focus:border-focus-ring focus:outline-none focus:shadow-none ${
                categoryQuery ? 'pr-8' : 'pr-2.5'
              }`}
            />
            {categoryQuery && (
              <button
                type="button"
                onClick={() => onCategoryQueryChange('')}
                aria-label="Clear Category Search"
                title="Clear Category Search"
                className="absolute top-1/2 right-1 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full border border-transparent bg-transparent text-ink-muted transition-colors hover:bg-surface-subtle hover:text-ink focus-visible:border-focus-ring focus-visible:outline-none focus-visible:shadow-none"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={onOpenManageCategories}
            aria-label="Manage Categories"
            title="Manage Categories"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-dashed border-border-hairline bg-transparent text-ink-muted transition-colors hover:bg-surface-subtle hover:text-ink focus-visible:border-solid focus-visible:border-focus-ring focus-visible:outline-none focus-visible:shadow-none"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-2 min-h-0 flex-1 overflow-y-auto">
          {loading ? (
            <SidebarCategoriesSkeleton />
          ) : (
            <ul aria-label="Categories" className="flex flex-col gap-1">
              {categories.length === 0 ? (
                <li className="flex flex-col items-center justify-center px-3 py-8 text-center">
                  <div className="flex h-9 w-9 items-center justify-center rounded-full bg-pearl text-ink-muted">
                    <Tag className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <span className="mt-2 text-xs font-medium text-ink-muted">
                    {categoryQuery.trim() ? 'No matching categories' : 'No categories'}
                  </span>
                </li>
              ) : (
                categories.map((category) => {
                  const count = categoryCounts.get(category.name.toLowerCase()) ?? 0;
                  const isSelected =
                    activeCategory !== null &&
                    activeCategory.toLowerCase() === category.name.toLowerCase();

                  return (
                    <li key={category.id}>
                      <button
                        type="button"
                        onClick={() => onSelectCategory(category.name)}
                        aria-current={isSelected ? 'true' : undefined}
                        className={`flex h-9 w-full items-center justify-between gap-2 rounded-[8px] border border-transparent px-3 text-sm transition-colors focus-visible:border-focus-ring focus-visible:outline-none focus-visible:shadow-none ${
                          isSelected
                            ? 'bg-accent-soft font-semibold text-accent-ink'
                            : 'bg-transparent font-medium text-ink-muted hover:bg-surface-subtle hover:text-ink'
                        }`}
                      >
                        <span className="truncate">{category.name}</span>
                        <CountPill count={count} active={isSelected} />
                      </button>
                    </li>
                  );
                })
              )}
            </ul>
          )}
        </div>
      </div>

      {/* Compact utility footer */}
      <div className="flex shrink-0 items-center gap-2 border-t border-border-hairline px-3 py-2">
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-transparent bg-transparent text-ink-muted transition-colors hover:bg-surface-subtle hover:text-ink focus-visible:border-focus-ring focus-visible:outline-none focus-visible:shadow-none"
        >
          {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>

        <button
          type="button"
          onClick={onSignOut}
          aria-label="Sign Out"
          title="Sign Out"
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-transparent bg-transparent text-ink-muted transition-colors hover:bg-surface-subtle hover:text-ink focus-visible:border-focus-ring focus-visible:outline-none focus-visible:shadow-none"
        >
          <LogOut className="h-4 w-4" />
        </button>
      </div>
    </>
  );
}

export function Sidebar({
  activeCategory,
  categories,
  categoryCounts,
  totalItemCount,
  loading = false,
  theme,
  onSelectAllItems,
  onSelectCategory,
  onOpenManageCategories,
  onToggleTheme,
  onSignOut,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const [categoryQuery, setCategoryQuery] = useState('');
  const { mounted: mobileMounted, closing: mobileClosing } = useAnimatedPresence(mobileOpen, 180);

  const filteredCategories = useMemo(() => {
    const trimmed = categoryQuery.trim().toLowerCase();
    if (!trimmed) return categories;
    return categories.filter((c) => c.name.toLowerCase().includes(trimmed));
  }, [categories, categoryQuery]);

  return (
    <>
      {/* Desktop fixed left sidebar (starts strictly below the full-width top header) */}
      <aside className="hidden md:fixed md:top-16 md:bottom-0 md:left-0 md:z-20 md:flex md:w-[256px] md:flex-col md:border-r md:border-border-hairline md:bg-surface">
        <SidebarContent
          activeCategory={activeCategory}
          categories={filteredCategories}
          categoryCounts={categoryCounts}
          totalItemCount={totalItemCount}
          loading={loading}
          categoryQuery={categoryQuery}
          onCategoryQueryChange={setCategoryQuery}
          theme={theme}
          onSelectAllItems={onSelectAllItems}
          onSelectCategory={onSelectCategory}
          onOpenManageCategories={onOpenManageCategories}
          onToggleTheme={onToggleTheme}
          onSignOut={onSignOut}
        />
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileMounted && (
        <div
          className={`fixed inset-0 z-40 flex bg-backdrop md:hidden ${
            mobileClosing ? 'animate-stash-fade-out pointer-events-none' : 'animate-stash-fade'
          }`}
          role="dialog"
          aria-modal="true"
          aria-label="Navigation Menu"
          onClick={(e) => {
            if (e.target === e.currentTarget && !mobileClosing) onCloseMobile();
          }}
        >
          <aside
            className={`flex h-full w-[256px] max-w-[76vw] flex-col border-r border-border-hairline bg-surface shadow-md ${
              mobileClosing ? 'animate-stash-sidebar-out' : 'animate-stash-sidebar'
            }`}
          >
            <div className="flex h-16 shrink-0 items-center justify-between border-b border-border-hairline px-4">
              <button
                type="button"
                onClick={() => {
                  onSelectAllItems();
                  onCloseMobile();
                }}
                className="rounded-[6px] border border-transparent font-brand whitespace-nowrap text-2xl font-semibold leading-none tracking-tight text-ink transition-opacity hover:opacity-80 focus-visible:border-focus-ring focus-visible:outline-none focus-visible:shadow-none"
              >
                Stash
              </button>
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Close Navigation Menu"
                title="Close Navigation Menu"
                className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-transparent bg-transparent text-ink-muted transition-colors hover:bg-surface-subtle hover:text-ink focus-visible:border-focus-ring focus-visible:outline-none focus-visible:shadow-none"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <SidebarContent
              activeCategory={activeCategory}
              categories={filteredCategories}
              categoryCounts={categoryCounts}
              totalItemCount={totalItemCount}
              loading={loading}
              categoryQuery={categoryQuery}
              onCategoryQueryChange={setCategoryQuery}
              theme={theme}
              onSelectAllItems={() => {
                onSelectAllItems();
                onCloseMobile();
              }}
              onSelectCategory={(name) => {
                onSelectCategory(name);
                onCloseMobile();
              }}
              onOpenManageCategories={() => {
                onCloseMobile();
                onOpenManageCategories();
              }}
              onToggleTheme={onToggleTheme}
              onSignOut={() => {
                onCloseMobile();
                onSignOut();
              }}
            />
          </aside>
        </div>
      )}
    </>
  );
}
