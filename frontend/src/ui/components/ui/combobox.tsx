import { useDeferredValue, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { Check, ChevronDown, SearchIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { createSearchIndex } from '@/ui/lib/searchText';
import { Badge } from '@/ui/components/ui/badge';
import { Button } from '@/ui/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/ui/components/ui/popover';

export interface ComboboxOption {
  value: string;
  label: string;
  /** Short text shown as a chip next to the label (e.g. a school's short name). */
  badge?: string;
  /** Extra text the search also matches (e.g. a school's short name). */
  keywords?: string[];
}

function OptionBadge({ text }: { text: string }) {
  return (
    <Badge variant='outline' title={text} className='ml-2 max-w-[45%] shrink-0 truncate font-semibold'>
      {text}
    </Badge>
  );
}

export function Combobox({
  options,
  value,
  onChange,
  placeholder = 'Изберете…',
  ariaLabel,
  searchPlaceholder = 'Търсене…',
  emptyText = 'Няма резултати.',
  disabled,
  className,
  popoverClassName,
  id,
  footer
}: {
  options: ComboboxOption[];
  value?: string;
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  disabled?: boolean;
  className?: string;
  popoverClassName?: string;
  /** Put on the trigger, so a `<Label htmlFor>` can point at it. */
  id?: string;
  /** Under the list, e.g. an action for when the search finds nobody; gets the search text. */
  footer?: (search: string, close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);

  const selected = useMemo(() => options.find(o => o.value === value), [options, value]);

  return (
    // Modal, so inside a dialog or sheet the list still scrolls and keeps focus.
    <Popover modal open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type='button'
          variant='outline'
          role='combobox'
          aria-label={ariaLabel}
          aria-expanded={open}
          disabled={disabled}
          title={selected?.label}
          className={cn(
            'w-full min-w-0 justify-between font-normal',
            !selected && 'text-muted-foreground',
            className
          )}>
          <span className='min-w-0 flex-1 truncate text-left'>
            {selected ? selected.label : placeholder}
          </span>
          {selected?.badge && <OptionBadge text={selected.badge} />}
          <ChevronDown className='ml-2 size-4 shrink-0 opacity-50' />
        </Button>
      </PopoverTrigger>
      <PopoverContent align='start' className={cn('w-[var(--radix-popover-trigger-width)] p-0', popoverClassName)}>
        <ComboboxPanel
          options={options}
          value={value}
          searchPlaceholder={searchPlaceholder}
          emptyText={emptyText}
          onSelect={v => {
            onChange(v);
            setOpen(false);
          }}
          footer={footer && (search => footer(search, () => setOpen(false)))}
        />
      </PopoverContent>
    </Popover>
  );
}

/**
 * The search box and the virtualized option list. Mounted only while the
 * popover is open, so each opening starts with an empty search and the list
 * scrolled to the current value.
 */
function ComboboxPanel({
  options,
  value,
  searchPlaceholder,
  emptyText,
  onSelect,
  footer
}: {
  options: ComboboxOption[];
  value?: string;
  searchPlaceholder: string;
  emptyText: string;
  onSelect: (value: string) => void;
  footer?: (search: string) => ReactNode;
}) {
  const listId = useId();
  const listRef = useRef<HTMLDivElement>(null);
  const [search, setSearch] = useState('');
  // Typing stays responsive; the list catches up when React has time.
  const query = useDeferredValue(search);

  const searchOptions = useMemo(
    () => createSearchIndex(options, o => [o.label, ...(o.keywords ?? [])]),
    [options]
  );
  const matches = useMemo(() => searchOptions(query), [searchOptions, query]);

  const [active, setActive] = useState(() => Math.max(0, options.findIndex(o => o.value === value)));

  const virtualizer = useVirtualizer({
    count: matches.length,
    getScrollElement: () => listRef.current,
    // Labels may wrap, so rows are measured; this is a one-line row.
    estimateSize: () => 32,
    overscan: 8,
    paddingStart: 4,
    paddingEnd: 4,
    scrollPaddingStart: 4,
    scrollPaddingEnd: 4,
    // Measuring rows from inside React's commit otherwise warns under React 19.
    useFlushSync: false
  });

  useLayoutEffect(() => {
    if (active > 0) virtualizer.scrollToIndex(active, { align: 'center' });
    // Only on opening; later moves scroll from the key handler.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A new search starts from the first match, at the top of the list.
  const lastQuery = useRef(query);
  useEffect(() => {
    if (lastQuery.current === query) return;
    lastQuery.current = query;
    setActive(0);
    virtualizer.scrollToOffset(0);
  }, [query, virtualizer]);

  const moveTo = (index: number) => {
    if (matches.length === 0) return;
    const next = Math.min(Math.max(index, 0), matches.length - 1);
    setActive(next);
    virtualizer.scrollToIndex(next);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    switch (event.key) {
      case 'ArrowDown':
        moveTo(active + 1);
        break;
      case 'ArrowUp':
        moveTo(active - 1);
        break;
      case 'Home':
        moveTo(0);
        break;
      case 'End':
        moveTo(matches.length - 1);
        break;
      case 'Enter':
        // Never let Enter submit the surrounding form.
        if (matches[active]) onSelect(matches[active].value);
        break;
      default:
        return;
    }
    event.preventDefault();
  };

  const activeOption = matches[active];

  return (
    <div
      data-slot='command'
      className='flex h-full w-full flex-col overflow-hidden rounded-md bg-popover text-popover-foreground'>
      <div className='flex h-9 items-center gap-2 border-b px-3'>
        <SearchIcon className='size-4 shrink-0 opacity-50' />
        <input
          data-slot='command-input'
          role='combobox'
          aria-expanded
          aria-controls={listId}
          aria-autocomplete='list'
          aria-activedescendant={activeOption ? `${listId}-${active}` : undefined}
          aria-label={searchPlaceholder}
          placeholder={searchPlaceholder}
          autoComplete='off'
          value={search}
          onChange={e => setSearch(e.target.value)}
          onKeyDown={onKeyDown}
          className='flex h-10 w-full rounded-md bg-transparent py-3 text-sm outline-hidden placeholder:text-muted-foreground'
        />
      </div>
      <div
        ref={listRef}
        id={listId}
        role='listbox'
        aria-label={searchPlaceholder}
        className='max-h-[300px] overflow-x-hidden overflow-y-auto'>
        {matches.length === 0 ? (
          <p className='py-6 text-center text-sm'>{emptyText}</p>
        ) : (
          <div className='relative w-full' style={{ height: virtualizer.getTotalSize() }}>
            {virtualizer.getVirtualItems().map(row => {
              const o = matches[row.index];
              const isActive = row.index === active;
              return (
                <div
                  key={o.value}
                  ref={virtualizer.measureElement}
                  data-index={row.index}
                  id={`${listId}-${row.index}`}
                  role='option'
                  aria-selected={isActive}
                  aria-setsize={matches.length}
                  aria-posinset={row.index + 1}
                  data-slot='command-item'
                  data-selected={isActive}
                  // Keep focus in the search box.
                  onMouseDown={e => e.preventDefault()}
                  onMouseMove={() => !isActive && setActive(row.index)}
                  onClick={() => onSelect(o.value)}
                  style={{ transform: `translateY(${row.start}px)` }}
                  className="absolute inset-x-1 top-0 flex cursor-default items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-hidden select-none data-[selected=true]:bg-accent data-[selected=true]:text-accent-foreground [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='text-'])]:text-muted-foreground">
                  <Check className={cn('mr-2 size-4', o.value === value ? 'opacity-100' : 'opacity-0')} />
                  <span className='min-w-0 flex-1 whitespace-normal break-words'>{o.label}</span>
                  {o.badge && <OptionBadge text={o.badge} />}
                </div>
              );
            })}
          </div>
        )}
      </div>
      {footer && <div className='border-t p-1'>{footer(search)}</div>}
    </div>
  );
}
