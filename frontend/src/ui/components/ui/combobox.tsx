import { useMemo, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';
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

  const filteredOptions = useMemo(
    () =>
      (search.trim().length === 0
        ? options
        : options.filter(option => option.label.toLowerCase().includes(search.toLowerCase()))
      ).slice(0, maxItems ?? 10),
    [search, options, maxItems]
  );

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
                    <span className='min-w-0 whitespace-normal break-words'>{o.label}</span>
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
