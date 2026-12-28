import { Check, ChevronDown } from 'lucide-react';
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';

export interface SelectOption<T extends string = string> {
  value: T;
  label: string;
}

interface CustomSelectProps<T extends string = string> {
  id?: string;
  value: T;
  options: Array<SelectOption<T>>;
  onChange: (value: T) => void;
  ariaLabel?: string;
  placeholder?: string;
  prefix?: string;
  className?: string;
  buttonClassName?: string;
  menuClassName?: string;
  align?: 'left' | 'right';
}

export function CustomSelect<T extends string = string>({
  id,
  value,
  options,
  onChange,
  ariaLabel,
  placeholder,
  prefix,
  className = '',
  buttonClassName = '',
  menuClassName = '',
  align = 'left',
}: CustomSelectProps<T>) {
  const [open, setOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const [openUpward, setOpenUpward] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const listRef = useRef<HTMLUListElement | null>(null);
  const listboxId = useId();

  const foundIndex = options.findIndex((opt) => opt.value === value);
  const selectedIndex = foundIndex >= 0 ? foundIndex : 0;
  const selectedOption = foundIndex >= 0 ? options[foundIndex] : undefined;
  const displayPlaceholder = placeholder ?? '';
  const resolvedAriaLabel = ariaLabel ?? placeholder;

  // Close when clicking outside
  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node | null;
      if (containerRef.current && target && !containerRef.current.contains(target)) {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
    };
  }, [open]);

  // Decide upward vs downward placement before paint so menu never clips off-screen
  useLayoutEffect(() => {
    if (!open || !triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const estimatedHeight = Math.min(options.length * 36 + 16, 260);
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    setOpenUpward(spaceBelow < estimatedHeight && spaceAbove > spaceBelow);
  }, [open, options.length]);

  // Scroll highlighted option into view when navigating with keyboard
  useEffect(() => {
    if (!open || highlightedIndex < 0 || !listRef.current) return;
    const optionEl = listRef.current.children[highlightedIndex] as HTMLElement | undefined;
    optionEl?.scrollIntoView({ block: 'nearest' });
  }, [open, highlightedIndex]);

  const openMenu = (initialIndex?: number) => {
    setOpen(true);
    setHighlightedIndex(initialIndex ?? selectedIndex);
  };

  const closeMenu = (restoreFocus = false) => {
    setOpen(false);
    if (restoreFocus) {
      triggerRef.current?.focus();
    }
  };

  const commitSelection = (nextIndex: number) => {
    const chosen = options[nextIndex];
    if (chosen) {
      onChange(chosen.value);
    }
    closeMenu(true);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (options.length === 0) return;

    if (!open) {
      if (
        event.key === 'ArrowDown' ||
        event.key === 'ArrowUp' ||
        event.key === 'Enter' ||
        event.key === ' '
      ) {
        event.preventDefault();
        openMenu(selectedIndex);
      }
      return;
    }

    switch (event.key) {
      case 'ArrowDown': {
        event.preventDefault();
        setHighlightedIndex((prev) => (prev + 1) % options.length);
        break;
      }
      case 'ArrowUp': {
        event.preventDefault();
        setHighlightedIndex((prev) => (prev - 1 + options.length) % options.length);
        break;
      }
      case 'Home': {
        event.preventDefault();
        setHighlightedIndex(0);
        break;
      }
      case 'End': {
        event.preventDefault();
        setHighlightedIndex(options.length - 1);
        break;
      }
      case 'Enter':
      case ' ': {
        event.preventDefault();
        if (highlightedIndex >= 0 && highlightedIndex < options.length) {
          commitSelection(highlightedIndex);
        } else {
          closeMenu(true);
        }
        break;
      }
      case 'Escape': {
        event.preventDefault();
        event.stopPropagation();
        closeMenu(true);
        break;
      }
      case 'Tab': {
        closeMenu(false);
        break;
      }
    }
  };

  const activeDescendantId =
    open && highlightedIndex >= 0 ? `${listboxId}-opt-${highlightedIndex}` : undefined;

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-label={resolvedAriaLabel}
        aria-activedescendant={activeDescendantId}
        onClick={() => (open ? closeMenu(false) : openMenu(selectedIndex))}
        onKeyDown={handleKeyDown}
        className={`flex w-full items-center justify-between gap-2 border bg-surface text-left text-sm transition-colors outline-none shadow-none focus-visible:outline-none focus-visible:shadow-none ${
          open
            ? 'z-20 border-focus-ring'
            : 'border-border-hairline hover:bg-surface-subtle/50 focus-visible:z-20 focus-visible:border-focus-ring'
        } ${selectedOption ? 'text-ink' : 'text-ink-muted'} ${buttonClassName || 'h-9 rounded-[10px] px-3'}`}
      >
        <span className="min-w-0 truncate">
          {prefix && <span className="text-ink-muted">{prefix}</span>}
          {selectedOption ? selectedOption.label : displayPlaceholder}
        </span>
        <ChevronDown
          aria-hidden="true"
          className={`h-4 w-4 shrink-0 text-ink-muted transition-transform duration-200 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <ul
          ref={listRef}
          id={listboxId}
          role="listbox"
          aria-label={resolvedAriaLabel}
          className={`absolute z-40 flex max-h-64 min-w-full flex-col gap-1 overflow-y-auto rounded-[12px] border border-border-hairline bg-surface p-1.5 shadow-sm ${
            openUpward ? 'animate-stash-menu-up bottom-full mb-1.5' : 'animate-stash-menu top-full mt-1.5'
          } ${align === 'right' ? 'right-0' : 'left-0'} ${menuClassName}`}
        >
          {options.length === 0 ? (
            <li
              aria-disabled="true"
              className="px-2.5 py-2 text-center text-xs text-ink-muted"
            >
              No options
            </li>
          ) : (
            options.map((option, idx) => {
              const isSelected = option.value === value;
              const isHighlighted = idx === highlightedIndex;

              return (
                <li
                  key={option.value}
                  id={`${listboxId}-opt-${idx}`}
                  role="option"
                  aria-selected={isSelected}
                  onMouseEnter={() => setHighlightedIndex(idx)}
                  onMouseDown={(event) => {
                    // Prevent blur on trigger before selection commits
                    event.preventDefault();
                  }}
                  onClick={() => commitSelection(idx)}
                  className={`flex cursor-pointer items-center justify-between gap-3 rounded-[8px] px-2.5 py-1.5 text-sm transition-colors ${
                    isSelected
                      ? 'bg-accent-soft font-medium text-accent-ink'
                      : isHighlighted
                        ? 'bg-surface-subtle text-ink'
                        : 'bg-transparent text-ink hover:bg-surface-subtle'
                  }`}
                >
                  <span className="truncate">{option.label}</span>
                  {isSelected && (
                    <Check
                      aria-hidden="true"
                      className="h-4 w-4 shrink-0 text-accent-ink"
                    />
                  )}
                </li>
              );
            })
          )}
        </ul>
      )}
    </div>
  );
}
