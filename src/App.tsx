import type { User } from '@supabase/supabase-js';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FullShellSkeleton,
  ItemGridSkeleton,
  OverviewStripSkeleton,
  ToolbarSkeleton,
} from './components/AppSkeleton';
import { AuthScreen, type AuthViewMode } from './components/AuthScreen';
import { ConfirmDialog } from './components/ConfirmDialog';
import { EmptyState } from './components/EmptyState';
import { FilterToolbar } from './components/FilterToolbar';
import { ItemCollection } from './components/ItemCollection';
import { ItemDetailDrawer } from './components/ItemDetailDrawer';
import { ItemFormDrawer } from './components/ItemFormDrawer';
import { ManageCategoriesModal } from './components/ManageCategoriesModal';
import { OverviewStrip } from './components/OverviewStrip';
import { Sidebar } from './components/Sidebar';
import { ToastContainer } from './components/ToastContainer';
import { TopBar } from './components/TopBar';
import { groupTotalsByCurrency } from './domain/currency';
import {
  computeOverviewCounts,
  enrichItems,
  filterAndSortItems,
  INITIAL_FILTERS,
} from './domain/filter';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import {
  createCategory,
  deleteCategory,
  deleteItem,
  getReceiptSignedUrl,
  loadLocalPreferences,
  loadUserData,
  renameCategory,
  saveItem,
  saveLocalPreferences,
} from './storage/supabaseRepo';
import {
  generateId,
  type AppPreferences,
  type CategoryRecord,
  type FilterState,
  type StashItem,
  type ToastMessage,
} from './types/stash';

function sortCategories(list: CategoryRecord[]): CategoryRecord[] {
  return [...list].sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
  );
}

function buildFaviconDataUrl(isDark: boolean): string {
  const badgeColor = isDark ? '#FFFFFF' : '#111111';
  const glyphColor = isDark ? '#111111' : '#FFFFFF';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" fill="none"><circle cx="16" cy="16" r="16" fill="${badgeColor}"/><rect x="6" y="8" width="20" height="4" rx="1.5" fill="${glyphColor}"/><rect x="8" y="14" width="16" height="10" rx="2" fill="${glyphColor}"/><rect x="12" y="18" width="8" height="2" rx="1" fill="${badgeColor}"/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

function applyFavicon(isDark: boolean): void {
  const href = buildFaviconDataUrl(isDark);
  document.querySelectorAll<HTMLLinkElement>('link[rel~="icon"]').forEach((link) => {
    link.remove();
  });
  const link = document.createElement('link');
  link.rel = 'icon';
  link.type = 'image/svg+xml';
  link.href = href;
  document.head.appendChild(link);
}

export default function App() {
  const [authLoading, setAuthLoading] = useState(isSupabaseConfigured);
  const [user, setUser] = useState<User | null>(null);
  const [authMode, setAuthMode] = useState<AuthViewMode>('login');

  const [dataLoading, setDataLoading] = useState(false);
  const [storageError, setStorageError] = useState<string | null>(null);

  const [items, setItems] = useState<StashItem[]>([]);
  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [preferences, setPreferences] = useState<AppPreferences>(loadLocalPreferences);

  const [filters, setFilters] = useState<FilterState>(INITIAL_FILTERS);

  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<StashItem | null>(null);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [pendingDeleteItem, setPendingDeleteItem] = useState<StashItem | null>(null);
  const [categoriesModalOpen, setCategoriesModalOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const addToast = useCallback(
    (type: ToastMessage['type'], message: string) => {
      const id = generateId();
      setToasts((prev) => [...prev.slice(-2), { id, type, message }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3600);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Sync theme class and persist locally
  useEffect(() => {
    const root = document.documentElement;
    if (preferences.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    saveLocalPreferences({ theme: preferences.theme });
  }, [preferences.theme]);

  // Keep the favicon synced to the browser/system color scheme, independent of the app theme
  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const syncFavicon = () => applyFavicon(mediaQuery.matches);
    syncFavicon();
    mediaQuery.addEventListener('change', syncFavicon);
    return () => mediaQuery.removeEventListener('change', syncFavicon);
  }, []);

  // Listen for auth state changes
  useEffect(() => {
    if (!supabase) {
      setAuthLoading(false);
      return;
    }

    let active = true;

    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setUser(data.session?.user ?? null);
      setAuthLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === 'PASSWORD_RECOVERY') {
        setAuthMode('reset');
      }
      setUser(session?.user ?? null);
      setAuthLoading(false);
      if (event === 'SIGNED_OUT') {
        setItems([]);
        setCategories([]);
        setFilters(INITIAL_FILTERS);
        setSelectedItemId(null);
        setFormOpen(false);
        setEditingItem(null);
        setPendingDeleteItem(null);
        setCategoriesModalOpen(false);
        setMobileNavOpen(false);
        setStorageError(null);
        setAuthMode('login');
      }
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  // Hydrate the user's items and categories
  useEffect(() => {
    if (!user || authMode === 'reset') return;

    let active = true;
    const boot = async () => {
      setDataLoading(true);
      setStorageError(null);
      try {
        const data = await loadUserData(user.id);
        if (!active) return;
        setItems(data.items);
        setCategories(sortCategories(data.categories));
      } catch (err) {
        if (!active) return;
        setStorageError(
          err instanceof Error ? err.message : 'Could not load your data from Supabase.'
        );
      } finally {
        if (active) setDataLoading(false);
      }
    };

    void boot();
    return () => {
      active = false;
    };
  }, [user, authMode]);

  // Keyboard shortcuts: / or Cmd/Ctrl+K -> search, N -> Add item, Esc -> close overlays
  useEffect(() => {
    if (!user || authMode === 'reset') return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (e.key === 'Escape') {
        if (e.defaultPrevented) return;
        if (pendingDeleteItem) {
          setPendingDeleteItem(null);
        } else if (categoriesModalOpen) {
          setCategoriesModalOpen(false);
        } else if (formOpen) {
          setFormOpen(false);
          setEditingItem(null);
        } else if (selectedItemId) {
          setSelectedItemId(null);
        } else if (mobileNavOpen) {
          setMobileNavOpen(false);
        }
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setTimeout(() => searchInputRef.current?.focus(), 0);
        return;
      }

      if (
        isTyping ||
        formOpen ||
        selectedItemId ||
        pendingDeleteItem ||
        categoriesModalOpen ||
        mobileNavOpen
      )
        return;

      if (e.key === '/') {
        e.preventDefault();
        setTimeout(() => searchInputRef.current?.focus(), 0);
      } else if (e.key.toLowerCase() === 'n' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        setEditingItem(null);
        setFormOpen(true);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [user, authMode, formOpen, selectedItemId, pendingDeleteItem, categoriesModalOpen, mobileNavOpen]);

  const enrichedItems = useMemo(() => enrichItems(items), [items]);
  const overviewCounts = useMemo(
    () => computeOverviewCounts(enrichedItems),
    [enrichedItems]
  );
  const currencySummaries = useMemo(
    () => groupTotalsByCurrency(items),
    [items]
  );
  const visibleEntries = useMemo(
    () => filterAndSortItems(enrichedItems, filters),
    [enrichedItems, filters]
  );
  const categoryCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of items) {
      if (!item.category) continue;
      const key = item.category.toLowerCase();
      map.set(key, (map.get(key) ?? 0) + 1);
    }
    return map;
  }, [items]);

  const selectedItem = useMemo(
    () => items.find((i) => i.id === selectedItemId) ?? null,
    [items, selectedItemId]
  );

  const handleToggleTheme = useCallback(() => {
    const nextTheme = preferences.theme === 'dark' ? 'light' : 'dark';
    setPreferences((prev) => ({ ...prev, theme: nextTheme }));
  }, [preferences.theme]);

  const handleSignOut = useCallback(async () => {
    if (!supabase) return;
    const { error } = await supabase.auth.signOut();
    if (error) {
      addToast('error', error.message);
    }
  }, [addToast]);

  const handleOpenAdd = useCallback(() => {
    setEditingItem(null);
    setFormOpen(true);
  }, []);

  const handleOpenEdit = useCallback((item: StashItem) => {
    setSelectedItemId(null);
    setEditingItem(item);
    setFormOpen(true);
  }, []);

  const handleSaveItem = useCallback(
    async (
      item: StashItem,
      receiptFile?: File | null,
      removeReceiptPath?: string | null
    ) => {
      if (!user) return;
      const saved = await saveItem(user.id, item, receiptFile, removeReceiptPath);
      const isEdit = items.some((i) => i.id === saved.id);
      setItems((prev) =>
        isEdit ? prev.map((i) => (i.id === saved.id ? saved : i)) : [saved, ...prev]
      );

      if (preferences.lastCurrency !== saved.currency) {
        setPreferences((prev) => ({ ...prev, lastCurrency: saved.currency }));
        saveLocalPreferences({ lastCurrency: saved.currency });
      }

      addToast('success', isEdit ? `Updated "${saved.name}".` : `Added "${saved.name}".`);
    },
    [user, items, preferences.lastCurrency, addToast]
  );

  const handleConfirmDeleteItem = useCallback(async () => {
    if (!pendingDeleteItem || !user) return;
    try {
      await deleteItem(user.id, pendingDeleteItem.id, pendingDeleteItem.receipt?.path);
      setItems((prev) => prev.filter((i) => i.id !== pendingDeleteItem.id));
      if (selectedItemId === pendingDeleteItem.id) {
        setSelectedItemId(null);
      }
      addToast('info', `Deleted "${pendingDeleteItem.name}".`);
    } catch {
      addToast('error', 'Failed to delete item.');
    } finally {
      setPendingDeleteItem(null);
    }
  }, [user, pendingDeleteItem, selectedItemId, addToast]);

  const handleCreateCategory = useCallback(
    async (rawName: string): Promise<CategoryRecord | null> => {
      if (!user) return null;
      const trimmed = rawName.trim();
      if (!trimmed) return null;
      const exists = categories.some(
        (c) => c.name.toLowerCase() === trimmed.toLowerCase()
      );
      if (exists) return null;

      const record: CategoryRecord = {
        id: generateId(),
        name: trimmed,
        isDefault: false,
        createdAt: new Date().toISOString(),
      };

      try {
        const saved = await createCategory(user.id, record);
        setCategories((prev) => sortCategories([...prev, saved]));
        addToast('success', `Category "${trimmed}" added.`);
        return saved;
      } catch {
        addToast('error', 'Could not save category.');
        return null;
      }
    },
    [user, categories, addToast]
  );

  const handleRenameCategory = useCallback(
    async (category: CategoryRecord, newName: string): Promise<boolean> => {
      if (!user) return false;
      const trimmed = newName.trim();
      const collision = categories.some(
        (c) =>
          c.id !== category.id &&
          c.name.toLowerCase() === trimmed.toLowerCase()
      );
      if (collision) return false;

      const previousName = category.name;

      try {
        const updatedCategory = await renameCategory(category.id, trimmed);
        setCategories((prev) =>
          sortCategories(prev.map((c) => (c.id === category.id ? updatedCategory : c)))
        );
        setItems((prev) =>
          prev.map((i) =>
            i.category.toLowerCase() === previousName.toLowerCase()
              ? { ...i, category: trimmed, updatedAt: new Date().toISOString() }
              : i
          )
        );
        if (
          filters.category !== null &&
          filters.category.toLowerCase() === previousName.toLowerCase()
        ) {
          setFilters((prev) => ({ ...prev, category: trimmed }));
        }
        addToast('success', `Renamed "${previousName}" to "${trimmed}".`);
        return true;
      } catch {
        addToast('error', 'Failed to rename category.');
        return false;
      }
    },
    [user, categories, filters.category, addToast]
  );

  const handleDeleteCategory = useCallback(
    async (category: CategoryRecord) => {
      if (!user) return;
      try {
        await deleteCategory(category.id);
        setCategories((prev) => prev.filter((c) => c.id !== category.id));
        setItems((prev) =>
          prev.map((i) =>
            i.category.toLowerCase() === category.name.toLowerCase()
              ? { ...i, category: '', updatedAt: new Date().toISOString() }
              : i
          )
        );
        if (
          filters.category !== null &&
          filters.category.toLowerCase() === category.name.toLowerCase()
        ) {
          setFilters((prev) => ({ ...prev, category: null }));
        }
        addToast('info', `Removed category "${category.name}".`);
      } catch {
        addToast('error', 'Failed to remove category.');
      }
    },
    [user, filters.category, addToast]
  );

  const getReceiptUrl = useCallback(
    (receiptPath: string) => {
      if (!user) return Promise.resolve(null);
      return getReceiptSignedUrl(user.id, receiptPath);
    },
    [user]
  );

  if (authLoading) {
    return <FullShellSkeleton />;
  }

  if (!isSupabaseConfigured || !user || authMode === 'reset') {
    return (
      <AuthScreen
        mode={authMode}
        onChangeMode={setAuthMode}
        onPasswordResetComplete={() => {
          setAuthMode('login');
          addToast('success', 'Password updated.');
        }}
        theme={preferences.theme}
        onToggleTheme={handleToggleTheme}
      />
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink transition-colors">
      <TopBar
        onGoHome={() => setFilters((prev) => ({ ...prev, category: null }))}
        onAddItem={handleOpenAdd}
        onOpenMobileNav={() => setMobileNavOpen(true)}
      />

      <Sidebar
        activeCategory={filters.category}
        categories={categories}
        categoryCounts={categoryCounts}
        totalItemCount={items.length}
        loading={dataLoading}
        theme={preferences.theme}
        onSelectAllItems={() => setFilters((prev) => ({ ...prev, category: null }))}
        onSelectCategory={(categoryName) => {
          setFilters((prev) => ({
            ...prev,
            category:
              prev.category !== null &&
              prev.category.toLowerCase() === categoryName.toLowerCase()
                ? null
                : categoryName,
          }));
        }}
        onOpenManageCategories={() => setCategoriesModalOpen(true)}
        onToggleTheme={handleToggleTheme}
        onSignOut={() => void handleSignOut()}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
      />

      <div className="flex flex-1 flex-col md:pl-[256px]">
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {storageError && (
            <div
              role="alert"
              className="mb-6 rounded-xl border border-danger/25 bg-danger-soft px-4 py-3 text-sm text-danger"
            >
              {storageError}
            </div>
          )}

          {dataLoading ? (
            <div className="space-y-6" aria-label="Loading Items" aria-busy="true">
              <OverviewStripSkeleton />
              <ToolbarSkeleton />
              <ItemGridSkeleton />
            </div>
          ) : (
            <div className="space-y-6">
              <OverviewStrip
                counts={overviewCounts}
                currencySummaries={currencySummaries}
                activeStatusFilter={filters.status}
                activeCurrencyFilter={filters.currency}
                onSelectStatus={(status) =>
                  setFilters((prev) => ({ ...prev, status }))
                }
                onSelectCurrency={(currency) =>
                  setFilters((prev) => ({ ...prev, currency }))
                }
              />

              <FilterToolbar
                filters={filters}
                searchInputRef={searchInputRef}
                onChangeFilters={(next) =>
                  setFilters((prev) => ({ ...prev, ...next }))
                }
              />

              {items.length === 0 ? (
                <EmptyState mode="empty" />
              ) : visibleEntries.length === 0 ? (
                <EmptyState mode="filtered" />
              ) : (
                <ItemCollection
                  entries={visibleEntries}
                  onSelectItem={setSelectedItemId}
                />
              )}
            </div>
          )}
        </main>
      </div>

      <ItemFormDrawer
        open={formOpen}
        editingItem={editingItem}
        categories={categories}
        defaultCurrency={preferences.lastCurrency}
        onClose={() => {
          setFormOpen(false);
          setEditingItem(null);
        }}
        onSaveItem={handleSaveItem}
      />

      <ItemDetailDrawer
        item={selectedItem}
        onClose={() => setSelectedItemId(null)}
        onEdit={handleOpenEdit}
        onRequestDelete={(item) => setPendingDeleteItem(item)}
        getReceiptUrl={getReceiptUrl}
        onCopySuccess={(msg) => addToast('success', msg)}
        onCopyError={(msg) => addToast('error', msg)}
      />

      <ConfirmDialog
        open={pendingDeleteItem !== null}
        title="Delete?"
        confirmLabel="Delete"
        destructive
        onCancel={() => setPendingDeleteItem(null)}
        onConfirm={handleConfirmDeleteItem}
      />

      <ManageCategoriesModal
        open={categoriesModalOpen}
        categories={categories}
        usageCounts={categoryCounts}
        onClose={() => setCategoriesModalOpen(false)}
        onCreateCategory={handleCreateCategory}
        onRenameCategory={handleRenameCategory}
        onDeleteCategory={handleDeleteCategory}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
