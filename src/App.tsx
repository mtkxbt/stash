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
import { VaultModal, type VaultModalMode } from './components/VaultModal';
import {
  clearBytes,
  createVault,
  decodeDek,
  encodeDek,
  rewrapDekForPassword,
  unlockVaultWithPassword,
  unlockVaultWithRecoveryOrPassword,
  type VaultRecord,
} from './crypto/vault';
import { groupTotalsByCurrency } from './domain/currency';
import {
  computeOverviewCounts,
  enrichItems,
  filterAndSortItems,
  INITIAL_FILTERS,
} from './domain/filter';
import { getAuthErrorMessage, getUserErrorMessage } from './lib/errors';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import {
  createCategory,
  createVaultRecord,
  deleteCategory,
  deleteItem,
  getReceiptBlob,
  loadLocalPreferences,
  loadUserData,
  loadVault,
  migrateLegacyData,
  saveItem,
  saveLocalPreferences,
  updateCategory,
  updateVaultRecord,
} from './storage/supabaseRepo';
import {
  generateId,
  type AppPreferences,
  type CategoryRecord,
  type FilterState,
  type ReceiptMeta,
  type StashItem,
  type ToastMessage,
} from './types/stash';

type VaultPhase =
  | 'idle'
  | 'loading'
  | 'locked'
  | 'recover'
  | 'recovery-key'
  | 'unlocked'
  | 'error';

const VAULT_DEK_STORAGE_KEY = 'stash-vault-dek';

interface StoredVaultDek {
  userId: string;
  key: string;
}

function persistVaultDek(userId: string, dek: Uint8Array): void {
  if (typeof window === 'undefined') return;
  try {
    const payload: StoredVaultDek = {
      userId,
      key: encodeDek(dek),
    };
    window.localStorage.setItem(
      VAULT_DEK_STORAGE_KEY,
      JSON.stringify(payload)
    );
  } catch {
    // ignore storage errors
  }
}

function clearStoredVaultDek(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(VAULT_DEK_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

function readStoredVaultDek(userId: string): Uint8Array | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(VAULT_DEK_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredVaultDek>;
    if (parsed.userId !== userId || typeof parsed.key !== 'string') {
      clearStoredVaultDek();
      return null;
    }
    return decodeDek(parsed.key);
  } catch {
    clearStoredVaultDek();
    return null;
  }
}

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
  const [vaultPhase, setVaultPhase] = useState<VaultPhase>('idle');
  const [vaultRecord, setVaultRecord] = useState<VaultRecord | null>(null);
  const [vaultRecoveryKey, setVaultRecoveryKey] = useState<string | null>(null);
  const [vaultError, setVaultError] = useState<string | null>(null);
  const [legacyItemIds, setLegacyItemIds] = useState<string[]>([]);
  const [legacyCategoryIds, setLegacyCategoryIds] = useState<string[]>([]);
  const [migrationPromptOpen, setMigrationPromptOpen] = useState(false);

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
  const vaultDekRef = useRef<Uint8Array | null>(null);
  const pendingPasswordRef = useRef<string | null>(null);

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

  const clearVaultKey = useCallback(() => {
    clearBytes(vaultDekRef.current);
    vaultDekRef.current = null;
  }, []);

  const clearVaultSession = useCallback(() => {
    clearVaultKey();
    clearStoredVaultDek();
  }, [clearVaultKey]);

  const resetLocalAuthState = useCallback(() => {
    pendingPasswordRef.current = null;
    clearVaultSession();
    setUser(null);
    setAuthMode('login');
    setAuthLoading(false);
    setVaultRecord(null);
    setVaultRecoveryKey(null);
    setVaultError(null);
    setVaultPhase('idle');
    setLegacyItemIds([]);
    setLegacyCategoryIds([]);
    setMigrationPromptOpen(false);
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
    setDataLoading(false);
  }, [clearVaultSession]);

  const handleAuthPasswordProvided = useCallback((password: string) => {
    pendingPasswordRef.current = password;
  }, []);

  const handleAuthPasswordCleared = useCallback(() => {
    pendingPasswordRef.current = null;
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
    const syncUser = (nextUser: User | null) => {
      setUser((previous) => {
        if (previous === nextUser) return previous;
        if (previous && nextUser && previous.id === nextUser.id) return previous;
        return nextUser;
      });
    };

    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      syncUser(data.session?.user ?? null);
      setAuthLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === 'PASSWORD_RECOVERY') {
        pendingPasswordRef.current = null;
        setAuthMode('reset');
      }
      syncUser(session?.user ?? null);
      setAuthLoading(false);
      if (event === 'SIGNED_OUT') {
        resetLocalAuthState();
      }
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [resetLocalAuthState]);

  // Load the vault metadata and unlock it automatically using the login password
  useEffect(() => {
    if (authLoading) return;
    clearVaultKey();
    setVaultRecord(null);
    setVaultRecoveryKey(null);
    setVaultError(null);
    setLegacyItemIds([]);
    setLegacyCategoryIds([]);
    setMigrationPromptOpen(false);
    setItems([]);
    setCategories([]);
    setStorageError(null);

    if (!user || authMode === 'reset') {
      clearStoredVaultDek();
      setVaultPhase('idle');
      setDataLoading(false);
      return;
    }

    let active = true;
    let storedDek = readStoredVaultDek(user.id);
    const loginPassword = pendingPasswordRef.current;

    if (loginPassword) {
      clearStoredVaultDek();
      if (storedDek) {
        clearBytes(storedDek);
        storedDek = null;
      }
    }

    setVaultPhase('loading');

    const boot = async () => {
      try {
        const record = await loadVault(user.id);
        if (!active) return;
        setVaultRecord(record);

        if (record && loginPassword) {
          try {
            const dek = await unlockVaultWithPassword(record, loginPassword);
            if (!active) {
              clearBytes(dek);
              return;
            }
            pendingPasswordRef.current = null;
            clearVaultKey();
            vaultDekRef.current = dek;
            persistVaultDek(user.id, dek);
            setVaultError(null);
            setVaultPhase('unlocked');
          } catch {
            if (!active) return;
            setVaultError(null);
            setVaultPhase('recover');
          }
          return;
        }

        if (record && !loginPassword) {
          if (storedDek) {
            const dek = storedDek;
            storedDek = null;
            clearVaultKey();
            vaultDekRef.current = dek;
            setVaultError(null);
            setVaultPhase('unlocked');
          } else {
            setVaultPhase('locked');
          }
          return;
        }

        if (!record && loginPassword) {
          try {
            const created = await createVault(loginPassword);
            if (!active) {
              clearBytes(created.dek);
              return;
            }
            try {
              await createVaultRecord(user.id, created.record);
            } catch (err) {
              clearBytes(created.dek);
              throw err;
            }
            if (!active) {
              clearBytes(created.dek);
              return;
            }
            pendingPasswordRef.current = null;
            clearVaultKey();
            vaultDekRef.current = created.dek;
            persistVaultDek(user.id, created.dek);
            setVaultRecord(created.record);
            setVaultRecoveryKey(created.recoveryKey);
            setVaultError(null);
            setVaultPhase('recovery-key');
          } catch (err) {
            if (!active) return;
            pendingPasswordRef.current = null;
            setVaultError(
              getUserErrorMessage(
                err,
                'Could not create your vault. Please try again.'
              )
            );
            setVaultPhase('error');
          }
          return;
        }

        if (storedDek) {
          clearBytes(storedDek);
          storedDek = null;
        }
        clearStoredVaultDek();
        setVaultPhase('locked');
      } catch (err) {
        if (!active) return;
        pendingPasswordRef.current = null;
        setVaultError(
          getUserErrorMessage(
            err,
            'Could not load your vault. Please try again.'
          )
        );
        setVaultPhase('error');
      } finally {
        if (storedDek) {
          clearBytes(storedDek);
          storedDek = null;
        }
      }
    };

    void boot();

    return () => {
      active = false;
      if (storedDek) {
        clearBytes(storedDek);
        storedDek = null;
      }
    };
  }, [user, authMode, authLoading, clearVaultKey]);

  // Hydrate the user's decrypted items and categories after the vault is unlocked
  useEffect(() => {
    if (!user || authMode === 'reset' || vaultPhase !== 'unlocked' || !vaultDekRef.current) {
      return;
    }

    let active = true;
    const dek = vaultDekRef.current;
    const boot = async () => {
      setDataLoading(true);
      setStorageError(null);
      try {
        const data = await loadUserData(user.id, dek);
        if (!active) return;
        setItems(data.items);
        setCategories(sortCategories(data.categories));
        setLegacyItemIds(data.legacyItemIds);
        setLegacyCategoryIds(data.legacyCategoryIds);
        setMigrationPromptOpen(
          data.legacyItemIds.length > 0 || data.legacyCategoryIds.length > 0
        );
        if (data.skippedCount > 0) {
          setStorageError(
            `${data.skippedCount} saved record${data.skippedCount === 1 ? '' : 's'} could not be read and ${data.skippedCount === 1 ? 'was' : 'were'} skipped.`
          );
        }
      } catch (err) {
        if (!active) return;
        setStorageError(
          getUserErrorMessage(
            err,
            'Could not load your items. Please try again.'
          )
        );
      } finally {
        if (active) setDataLoading(false);
      }
    };

    void boot();
    return () => {
      active = false;
    };
  }, [user, authMode, vaultPhase]);

  // Keyboard shortcuts: / or Cmd/Ctrl+K -> search, N -> Add item, Esc -> close overlays
  useEffect(() => {
    if (!user || authMode === 'reset' || vaultPhase !== 'unlocked') return;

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
        } else if (migrationPromptOpen) {
          setMigrationPromptOpen(false);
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
        migrationPromptOpen ||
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
  }, [user, authMode, vaultPhase, formOpen, selectedItemId, pendingDeleteItem, migrationPromptOpen, categoriesModalOpen, mobileNavOpen]);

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

  const handleVaultPasswordSubmit = useCallback(
    async (password: string) => {
      if (!user || !supabase) {
        throw new Error('Could not access your vault. Please try again.');
      }
      if (!user.email) {
        throw new Error('Could not verify your account. Please sign in again.');
      }

      const { error: verifyError } = await supabase.auth.signInWithPassword({
        email: user.email,
        password,
      });
      if (verifyError) {
        if (
          verifyError.code === 'invalid_credentials' ||
          /invalid login credentials/i.test(verifyError.message)
        ) {
          throw new Error('Incorrect account password.');
        }
        throw new Error(
          getAuthErrorMessage(verifyError, 'Something went wrong. Please try again.')
        );
      }

      if (vaultRecord) {
        try {
          const dek = await unlockVaultWithPassword(vaultRecord, password);
          pendingPasswordRef.current = null;
          clearVaultKey();
          vaultDekRef.current = dek;
          persistVaultDek(user.id, dek);
          setVaultError(null);
          setVaultPhase('unlocked');
        } catch {
          pendingPasswordRef.current = password;
          setVaultError(null);
          setVaultPhase('recover');
        }
        return;
      }

      let createdDek: Uint8Array | null = null;
      try {
        const created = await createVault(password);
        createdDek = created.dek;
        await createVaultRecord(user.id, created.record);
        pendingPasswordRef.current = null;
        clearVaultKey();
        vaultDekRef.current = created.dek;
        persistVaultDek(user.id, created.dek);
        createdDek = null;
        setVaultRecord(created.record);
        setVaultRecoveryKey(created.recoveryKey);
        setVaultError(null);
        setVaultPhase('recovery-key');
      } catch (err) {
        if (createdDek) clearBytes(createdDek);
        throw new Error(
          getUserErrorMessage(
            err,
            'Could not create your vault. Please try again.'
          )
        );
      }
    },
    [user, vaultRecord, clearVaultKey]
  );

  const handleVaultRecovery = useCallback(
    async (secret: string) => {
      if (!user || !vaultRecord) {
        throw new Error('Could not access your vault. Please try again.');
      }
      const newPassword = pendingPasswordRef.current;
      if (!newPassword) {
        throw new Error('Sign in again to continue.');
      }

      const dek = await unlockVaultWithRecoveryOrPassword(vaultRecord, secret);
      let updatedRecord: VaultRecord;
      try {
        const wrapped = await rewrapDekForPassword(dek, newPassword);
        updatedRecord = {
          ...vaultRecord,
          kdfIterations: wrapped.iterations,
          passphraseSalt: wrapped.salt,
          passphraseIv: wrapped.iv,
          passphraseWrappedDek: wrapped.wrappedDek,
        };
        await updateVaultRecord(user.id, updatedRecord);
      } catch (err) {
        clearBytes(dek);
        throw new Error(
          getUserErrorMessage(
            err,
            'Could not update your vault. Please try again.'
          )
        );
      }

      pendingPasswordRef.current = null;
      clearVaultKey();
      vaultDekRef.current = dek;
      persistVaultDek(user.id, dek);
      setVaultRecord(updatedRecord);
      setVaultError(null);
      setVaultPhase('unlocked');
      addToast('success', 'Vault unlocked.');
    },
    [user, vaultRecord, clearVaultKey, addToast]
  );

  const handleConfirmRecoveryKey = useCallback(() => {
    if (user && vaultDekRef.current) {
      persistVaultDek(user.id, vaultDekRef.current);
    }
    setVaultRecoveryKey(null);
    setVaultPhase('unlocked');
  }, [user]);

  const handleSignOut = useCallback(() => {
    resetLocalAuthState();
    if (!supabase) return;
    void supabase.auth.signOut().catch(() => undefined);
  }, [resetLocalAuthState]);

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
      if (!user) throw new Error('Sign in again to save this item.');
      const dek = vaultDekRef.current;
      if (!dek) throw new Error('Unlock your vault to save this item.');
      const result = await saveItem(
        user.id,
        item,
        dek,
        receiptFile,
        removeReceiptPath,
        legacyItemIds.includes(item.id)
      );
      const saved = result.item;
      const isEdit = items.some((i) => i.id === saved.id);
      setItems((prev) =>
        isEdit ? prev.map((i) => (i.id === saved.id ? saved : i)) : [saved, ...prev]
      );
      if (!result.legacyReceiptPending) {
        setLegacyItemIds((prev) => prev.filter((id) => id !== saved.id));
      }

      if (preferences.lastCurrency !== saved.currency) {
        setPreferences((prev) => ({ ...prev, lastCurrency: saved.currency }));
        saveLocalPreferences({ lastCurrency: saved.currency });
      }

      addToast('success', isEdit ? `Updated "${saved.name}".` : `Added "${saved.name}".`);
    },
    [user, items, legacyItemIds, preferences.lastCurrency, addToast]
  );

  const handleConfirmDeleteItem = useCallback(async () => {
    if (!pendingDeleteItem || !user) return;
    try {
      await deleteItem(user.id, pendingDeleteItem.id, pendingDeleteItem.receipt?.path);
      setItems((prev) => prev.filter((i) => i.id !== pendingDeleteItem.id));
      setLegacyItemIds((prev) => prev.filter((id) => id !== pendingDeleteItem.id));
      if (selectedItemId === pendingDeleteItem.id) {
        setSelectedItemId(null);
      }
      addToast('info', `Deleted "${pendingDeleteItem.name}".`);
    } catch {
      addToast('error', 'Could not delete this item. Please try again.');
    } finally {
      setPendingDeleteItem(null);
    }
  }, [user, pendingDeleteItem, selectedItemId, addToast]);

  const handleConfirmMigration = useCallback(async () => {
    if (!user) return;
    const dek = vaultDekRef.current;
    if (!dek) {
      setMigrationPromptOpen(false);
      return;
    }
    try {
      const result = await migrateLegacyData(
        user.id,
        items,
        categories,
        legacyItemIds,
        legacyCategoryIds,
        dek
      );
      const data = await loadUserData(user.id, dek);
      setItems(data.items);
      setCategories(sortCategories(data.categories));
      setLegacyItemIds(data.legacyItemIds);
      setLegacyCategoryIds(data.legacyCategoryIds);
      if (
        result.failures > 0 ||
        data.legacyItemIds.length > 0 ||
        data.legacyCategoryIds.length > 0
      ) {
        addToast('error', 'Some existing records could not be encrypted.');
      } else if (data.skippedCount > 0) {
        addToast('info', 'Existing data encrypted, but some records could not be read.');
      } else {
        addToast('success', 'Existing data encrypted.');
      }
    } catch (err) {
      addToast(
        'error',
        getUserErrorMessage(
          err,
          'Could not encrypt existing data. Please try again.'
        )
      );
    } finally {
      setMigrationPromptOpen(false);
    }
  }, [user, items, categories, legacyItemIds, legacyCategoryIds, addToast]);

  const handleCreateCategory = useCallback(
    async (rawName: string): Promise<CategoryRecord | null> => {
      if (!user) return null;
      const dek = vaultDekRef.current;
      if (!dek) return null;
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
        const saved = await createCategory(user.id, record, dek);
        setCategories((prev) => sortCategories([...prev, saved]));
        addToast('success', `Category "${trimmed}" added.`);
        return saved;
      } catch {
        addToast('error', 'Could not save the category. Please try again.');
        return null;
      }
    },
    [user, categories, addToast]
  );

  const handleRenameCategory = useCallback(
    async (category: CategoryRecord, newName: string): Promise<boolean> => {
      if (!user) return false;
      const dek = vaultDekRef.current;
      if (!dek) return false;
      const trimmed = newName.trim();
      const collision = categories.some(
        (c) =>
          c.id !== category.id &&
          c.name.toLowerCase() === trimmed.toLowerCase()
      );
      if (collision) return false;

      const previousName = category.name;

      try {
        const updatedCategory = await updateCategory(
          user.id,
          { ...category, name: trimmed },
          dek
        );
        const now = new Date().toISOString();
        const affected = items.filter(
          (i) => i.category.toLowerCase() === previousName.toLowerCase()
        );
        const results = await Promise.all(
          affected.map((item) =>
            saveItem(
              user.id,
              { ...item, category: trimmed, updatedAt: now },
              dek,
              null,
              null,
              legacyItemIds.includes(item.id)
            )
          )
        );
        const updatedById = new Map(results.map((result) => [result.item.id, result.item]));
        const migratedIds = new Set(
          results
            .filter((result) => !result.legacyReceiptPending)
            .map((result) => result.item.id)
        );

        setCategories((prev) =>
          sortCategories(prev.map((c) => (c.id === category.id ? updatedCategory : c)))
        );
        setItems((prev) =>
          prev.map((i) => updatedById.get(i.id) ?? i)
        );
        setLegacyCategoryIds((prev) => prev.filter((id) => id !== category.id));
        setLegacyItemIds((prev) => prev.filter((id) => !migratedIds.has(id)));
        if (
          filters.category !== null &&
          filters.category.toLowerCase() === previousName.toLowerCase()
        ) {
          setFilters((prev) => ({ ...prev, category: trimmed }));
        }
        addToast('success', `Renamed "${previousName}" to "${trimmed}".`);
        return true;
      } catch {
        addToast('error', 'Could not rename the category. Please try again.');
        return false;
      }
    },
    [user, categories, items, legacyItemIds, filters.category, addToast]
  );

  const handleDeleteCategory = useCallback(
    async (category: CategoryRecord) => {
      if (!user) return;
      const dek = vaultDekRef.current;
      if (!dek) return;
      try {
        const now = new Date().toISOString();
        const affected = items.filter(
          (i) => i.category.toLowerCase() === category.name.toLowerCase()
        );
        const results = await Promise.all(
          affected.map((item) =>
            saveItem(
              user.id,
              { ...item, category: '', updatedAt: now },
              dek,
              null,
              null,
              legacyItemIds.includes(item.id)
            )
          )
        );
        await deleteCategory(user.id, category.id);
        const updatedById = new Map(results.map((result) => [result.item.id, result.item]));
        const migratedIds = new Set(
          results
            .filter((result) => !result.legacyReceiptPending)
            .map((result) => result.item.id)
        );

        setCategories((prev) => prev.filter((c) => c.id !== category.id));
        setItems((prev) => prev.map((i) => updatedById.get(i.id) ?? i));
        setLegacyCategoryIds((prev) => prev.filter((id) => id !== category.id));
        setLegacyItemIds((prev) => prev.filter((id) => !migratedIds.has(id)));
        if (
          filters.category !== null &&
          filters.category.toLowerCase() === category.name.toLowerCase()
        ) {
          setFilters((prev) => ({ ...prev, category: null }));
        }
        addToast('info', `Removed category "${category.name}".`);
      } catch {
        addToast('error', 'Could not delete the category. Please try again.');
      }
    },
    [user, items, legacyItemIds, filters.category, addToast]
  );

  const getReceiptBlobForUser = useCallback(
    (receipt: ReceiptMeta) => {
      const dek = vaultDekRef.current;
      if (!user || !dek) return Promise.resolve(null);
      return getReceiptBlob(user.id, receipt, dek);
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
        onPasswordProvided={handleAuthPasswordProvided}
        onPasswordCleared={handleAuthPasswordCleared}
        onPasswordResetComplete={() => {
          setAuthMode('login');
          addToast('success', 'Password updated.');
        }}
        theme={preferences.theme}
        onToggleTheme={handleToggleTheme}
      />
    );
  }

  if (vaultPhase === 'idle' || vaultPhase === 'loading') {
    return <FullShellSkeleton />;
  }

  if (vaultPhase !== 'unlocked') {
    const vaultModalMode: VaultModalMode =
      vaultPhase === 'recovery-key'
        ? 'recovery-key'
        : vaultPhase === 'error'
          ? 'error'
          : vaultPhase === 'recover'
            ? 'recover'
            : vaultRecord
              ? 'unlock'
              : 'create';

    return (
      <div className="min-h-screen bg-canvas">
        <VaultModal
          mode={vaultModalMode}
          recoveryKey={vaultRecoveryKey}
          errorMessage={vaultError}
          onPasswordSubmit={handleVaultPasswordSubmit}
          onRecover={handleVaultRecovery}
          onConfirmRecoveryKey={handleConfirmRecoveryKey}
          onSignOut={() => void handleSignOut()}
        />
      </div>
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

          {(legacyItemIds.length > 0 || legacyCategoryIds.length > 0) &&
            !migrationPromptOpen && (
              <div className="mb-6 flex flex-col gap-2 rounded-xl border border-border-hairline bg-surface px-4 py-3 text-sm text-ink-muted sm:flex-row sm:items-center sm:justify-between">
                <span>Some existing records are not encrypted yet.</span>
                <button
                  type="button"
                  onClick={() => setMigrationPromptOpen(true)}
                  className="inline-flex h-8 shrink-0 items-center justify-center rounded-full border border-border-hairline bg-surface px-3 text-sm font-semibold text-ink transition-colors hover:bg-surface-subtle focus-visible:border-focus-ring focus-visible:outline-none focus-visible:shadow-none"
                >
                  Encrypt
                </button>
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
        getReceiptBlob={getReceiptBlobForUser}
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

      <ConfirmDialog
        open={migrationPromptOpen}
        title="Encrypt Existing Data?"
        description="Encrypt existing items, categories, and receipts with this vault. Plaintext copies will be replaced."
        confirmLabel="Encrypt"
        cancelLabel="Later"
        onCancel={() => setMigrationPromptOpen(false)}
        onConfirm={handleConfirmMigration}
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
