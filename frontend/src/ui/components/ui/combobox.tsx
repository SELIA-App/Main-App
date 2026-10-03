import { useMemo, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Badge } from '@/ui/components/ui/badge';
import { Button } from '@/ui/components/ui/button';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList
} from '@/ui/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/ui/components/ui/popover';

export interface ComboboxOption {
  value: string;
  label: string;
  /** Short text shown as a chip next to the label (e.g. a school's short name). */
  badge?: string;
  /** Extra text the search also matches (e.g. a school's short name). */
  keywords?: string[];
}

/** Case-, quote- and whitespace-insensitive form used for searching. */
export function normalizeSearchText(text: string): string {
  return text
    .toLocaleLowerCase('bg')
    .replace(/["'„“”«»`]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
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
  searchPlaceholder = 'Търсене…',
  emptyText = 'Няма резултати.',
  disabled,
  className,
  popoverClassName,
  maxItems
}: {
  options: ComboboxOption[];
  value?: string;
  onChange: (value: string) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  disabled?: boolean;
  className?: string;
  popoverClassName?: string;
  maxItems?: number;
}) {
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(false);

  const selected = useMemo(() => options.find(o => o.value === value), [options, value]);

  const filteredOptions = useMemo(() => {
    const query = normalizeSearchText(search);
    return (
      query.length === 0
        ? options
        : options.filter(option =>
            [option.label, ...(option.keywords ?? [])].some(text =>
              normalizeSearchText(text).includes(query)
            )
          )
    ).slice(0, maxItems ?? 10);
  }, [search, options, maxItems]);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type='button'
          variant='outline'
          role='combobox'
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
        <Command shouldFilter={false} label={searchPlaceholder}>
          <CommandInput
            aria-label={searchPlaceholder}
            placeholder={searchPlaceholder}
            value={search}
            onValueChange={setSearch}
          />
          <CommandList>
            {filteredOptions.length === 0 ? (
              <CommandEmpty>{emptyText}</CommandEmpty>
            ) : (
              <CommandGroup>
                {filteredOptions.map(o => (
                  <CommandItem
                    key={o.value}
                    value={o.label}
                    onSelect={() => {
                      onChange(o.value);
                      setOpen(false);
                    }}>
                    <Check className={cn('mr-2 size-4', o.value === value ? 'opacity-100' : 'opacity-0')} />
                    <span className='min-w-0 flex-1 whitespace-normal break-words'>{o.label}</span>
                    {o.badge && <OptionBadge text={o.badge} />}
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
