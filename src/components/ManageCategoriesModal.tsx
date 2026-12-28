import { Check, Pencil, Tag, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useAnimatedPresence } from '../hooks/useAnimatedPresence';
import type { CategoryRecord } from '../types/stash';
import { ConfirmDialog } from './ConfirmDialog';
import { Spinner } from './Spinner';

interface ManageCategoriesModalProps {
  open: boolean;
  categories: CategoryRecord[];
  usageCounts: Map<string, number>;
  onClose: () => void;
  onCreateCategory: (name: string) => Promise<CategoryRecord | null>;
  onRenameCategory: (category: CategoryRecord, newName: string) => Promise<boolean>;
  onDeleteCategory: (category: CategoryRecord) => Promise<void>;
}

export function ManageCategoriesModal({
  open,
  categories,
  usageCounts,
  onClose,
  onCreateCategory,
  onRenameCategory,
  onDeleteCategory,
}: ManageCategoriesModalProps) {
  const [newName, setNewName] = useState('');
  const [createError, setCreateError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const [renaming, setRenaming] = useState(false);

  const [pendingDelete, setPendingDelete] = useState<CategoryRecord | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const { mounted, closing } = useAnimatedPresence(open, 160);

  useEffect(() => {
    if (!open) return;
    setNewName('');
    setCreateError(null);
    setCreating(false);
    setEditingId(null);
    setEditingName('');
    setEditError(null);
    setRenaming(false);
    setPendingDelete(null);

    const timer = setTimeout(() => inputRef.current?.focus(), 60);
    return () => clearTimeout(timer);
  }, [open]);

  // Handle Escape cleanly: close confirm dialog first, then inline edit, then modal
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (pendingDelete) {
        e.preventDefault();
        e.stopPropagation();
        setPendingDelete(null);
      } else if (editingId) {
        e.preventDefault();
        e.stopPropagation();
        setEditingId(null);
        setEditError(null);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, pendingDelete, editingId]);

  if (!mounted) return null;

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (creating) return;
    const trimmed = newName.trim();
    if (!trimmed) {
      setCreateError('Enter a category name.');
      return;
    }
    setCreateError(null);
    setCreating(true);
    try {
      const created = await onCreateCategory(trimmed);
      if (!created) {
        setCreateError('A category with that name already exists.');
        return;
      }
      setNewName('');
    } finally {
      setCreating(false);
    }
  };

  const startEditing = (category: CategoryRecord) => {
    setEditingId(category.id);
    setEditingName(category.name);
    setEditError(null);
  };

  const submitRename = async (category: CategoryRecord) => {
    if (renaming) return;
    const trimmed = editingName.trim();
    if (!trimmed) {
      setEditError('Name cannot be empty.');
      return;
    }
    if (trimmed === category.name) {
      setEditingId(null);
      setEditError(null);
      return;
    }
    setRenaming(true);
    try {
      const ok = await onRenameCategory(category, trimmed);
      if (!ok) {
        setEditError('That name is already used.');
        return;
      }
      setEditingId(null);
      setEditError(null);
    } finally {
      setRenaming(false);
    }
  };

  return (
    <>
      <div
        className={`fixed inset-0 z-40 flex items-center justify-center bg-backdrop p-4 ${
          closing ? 'animate-stash-fade-out pointer-events-none' : 'animate-stash-fade'
        }`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="manage-categories-title"
        onClick={(e) => {
          if (e.target === e.currentTarget && !pendingDelete && !closing) onClose();
        }}
      >
        <div
          className={`flex max-h-[80vh] w-full max-w-md flex-col rounded-xl border border-border-hairline bg-surface shadow-md ${
            closing ? 'animate-stash-sheet-out' : 'animate-stash-sheet'
          }`}
        >
          {/* Header */}
          <div className="flex h-14 shrink-0 items-center justify-between border-b border-border-hairline px-5">
            <h2
              id="manage-categories-title"
              className="font-display text-lg font-semibold text-ink"
            >
              Manage Categories
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Categories Modal"
              title="Close Categories Modal"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-transparent bg-transparent text-ink-muted transition-colors hover:bg-surface-subtle hover:text-ink focus-visible:border-focus-ring focus-visible:outline-none focus-visible:shadow-none"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Add category form */}
          <form
            onSubmit={handleCreate}
            className="shrink-0 border-b border-border-hairline px-5 py-4"
          >
            <div className="flex items-center gap-2">
              <input
                ref={inputRef}
                id="modal-new-category-input"
                type="text"
                autoComplete="off"
                value={newName}
                onChange={(e) => {
                  setNewName(e.target.value);
                  if (createError) setCreateError(null);
                }}
                placeholder="New Category"
                aria-label="New Category"
                className="h-9 min-w-0 flex-1 rounded-[10px] border border-border-hairline bg-surface px-3 text-sm text-ink placeholder:text-ink-muted focus:border-focus-ring focus:outline-none focus:shadow-none"
              />
              <button
                type="submit"
                disabled={creating}
                aria-busy={creating}
                className="relative inline-flex h-9 shrink-0 items-center justify-center rounded-full border border-accent-border bg-accent px-4 text-sm font-semibold text-on-accent transition-colors hover:bg-accent-hover focus-visible:border-focus-ring focus-visible:outline-none focus-visible:shadow-none disabled:cursor-not-allowed disabled:opacity-60"
              >
                <span className={creating ? 'invisible' : ''}>Add</span>
                {creating && (
                  <span className="absolute inset-0 flex items-center justify-center">
                    <Spinner />
                  </span>
                )}
              </button>
            </div>
            {createError && (
              <p className="mt-2 text-xs text-danger">{createError}</p>
            )}
          </form>

          {/* Existing categories list */}
          <div className="min-h-0 flex-1 overflow-y-auto p-1.5">
            {categories.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-4 py-10 text-center">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-pearl text-ink-muted">
                  <Tag className="h-4 w-4" aria-hidden="true" />
                </div>
                <p className="mt-2.5 text-sm font-medium text-ink">No categories</p>
              </div>
            ) : (
            <ul className="flex flex-col gap-1">
              {categories.map((category) => {
                const count = usageCounts.get(category.name.toLowerCase()) ?? 0;
                const isEditing = editingId === category.id;

                return (
                  <li
                    key={category.id}
                    className="rounded-[8px] px-3 py-1.5 transition-colors hover:bg-surface-subtle/60"
                  >
                    {isEditing ? (
                      <div className="flex flex-col gap-1.5 py-0.5">
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            autoComplete="off"
                            value={editingName}
                            onChange={(e) => {
                              setEditingName(e.target.value);
                              if (editError) setEditError(null);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                void submitRename(category);
                              }
                            }}
                            placeholder="Category"
                            aria-label="Category Name"
                            autoFocus
                            className="h-9 min-w-0 flex-1 rounded-[10px] border border-border-hairline bg-surface px-3 text-sm text-ink placeholder:text-ink-muted focus:border-focus-ring focus:outline-none focus:shadow-none"
                          />
                          <button
                            type="button"
                            onClick={() => void submitRename(category)}
                            disabled={renaming}
                            aria-busy={renaming}
                            aria-label="Save Category Name"
                            title="Save Category Name"
                            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-accent-border bg-accent text-on-accent transition-colors hover:bg-accent-hover focus-visible:border-focus-ring focus-visible:outline-none focus-visible:shadow-none disabled:cursor-not-allowed disabled:opacity-60"
                          >
                            {renaming ? <Spinner className="h-3.5 w-3.5" /> : <Check className="h-4 w-4" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(null);
                              setEditError(null);
                            }}
                            aria-label="Cancel Rename"
                            title="Cancel Rename"
                            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-transparent bg-transparent text-ink-muted transition-colors hover:bg-surface-subtle hover:text-ink focus-visible:border-focus-ring focus-visible:outline-none focus-visible:shadow-none"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                        {editError && (
                          <p className="text-xs text-danger">{editError}</p>
                        )}
                      </div>
                    ) : (
                      <div className="flex min-h-[36px] items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="truncate text-sm font-medium text-ink">
                            {category.name}
                          </span>
                          <span className="tabular-nums shrink-0 rounded-full bg-surface-subtle px-2 py-0.5 text-xs text-ink-muted">
                            {count}
                          </span>
                        </div>

                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => startEditing(category)}
                            aria-label={`Edit ${category.name}`}
                            title={`Edit ${category.name}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-transparent bg-transparent text-ink-muted transition-colors hover:bg-surface-subtle hover:text-ink focus-visible:border-focus-ring focus-visible:outline-none focus-visible:shadow-none"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setPendingDelete(category)}
                            aria-label={`Delete ${category.name}`}
                            title={`Delete ${category.name}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-transparent bg-transparent text-ink-muted transition-colors hover:bg-danger-soft hover:text-danger focus-visible:border-focus-ring focus-visible:outline-none focus-visible:shadow-none"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
            )}
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={pendingDelete !== null}
        title="Delete?"
        confirmLabel="Delete"
        destructive
        onCancel={() => setPendingDelete(null)}
        onConfirm={async () => {
          if (!pendingDelete) return;
          await onDeleteCategory(pendingDelete);
          setPendingDelete(null);
        }}
      />
    </>
  );
}
