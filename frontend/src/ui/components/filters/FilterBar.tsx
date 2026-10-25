import type { ReactNode } from "react";
import { Search, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/ui/components/ui/button";
import { Input } from "@/ui/components/ui/input";

/** A search field with a clear button. */
export function SearchInput({
  value,
  onChange,
  placeholder = "Търсене…",
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
}) {
  return (
    <div className={cn("relative", className)}>
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        className="pl-9 pr-8"
        placeholder={placeholder}
        aria-label="Търсене"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      {value ? (
        <button
          type="button"
          onClick={() => onChange("")}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground transition-colors hover:text-foreground"
          title="Изчистване на търсенето"
        >
          <X className="size-4" />
          <span className="sr-only">Изчистване на търсенето</span>
        </button>
      ) : null}
    </div>
  );
}

/**
 * A list page's filters: free-text search on top (with `aside` on the same
 * row, e.g. a period), the other filters in a grid below. Filtering itself
 * stays with the page.
 */
export function FilterBar({
  search,
  aside,
  onClear,
  filtersClassName,
  children,
}: {
  search: { value: string; onChange: (value: string) => void; placeholder?: string };
  aside?: ReactNode;
  /** Shows "Изчисти филтрите" when given — pass it only while a filter is set. */
  onClear?: () => void;
  /** Overrides the filter grid's columns. */
  filtersClassName?: string;
  children?: ReactNode;
}) {
  return (
    <div className="space-y-3 rounded-lg border border-border bg-card p-4">
      <div className="flex flex-wrap items-end gap-3">
        <SearchInput {...search} className="min-w-64 flex-1" />
        {aside}
        {onClear ? (
          <Button variant="ghost" size="sm" onClick={onClear}>
            <X className="size-4" />
            Изчисти филтрите
          </Button>
        ) : null}
      </div>
      {children ? (
        <div
          className={cn(
            "grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-[repeat(auto-fill,minmax(12rem,1fr))]",
            filtersClassName,
          )}
        >
          {children}
        </div>
      ) : null}
    </div>
  );
}

/** A filter with its name above it, for one whose value doesn't name itself (a period). */
export function FilterField({
  label,
  className,
  children,
}: {
  label: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <label className={cn("grid min-w-0 gap-1.5", className)}>
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}

/** A from–to pair of calendar days (`yyyy-MM-dd`, "" for open), both ends inclusive. */
export function PeriodFilter({
  from,
  to,
  onFromChange,
  onToChange,
}: {
  from: string;
  to: string;
  onFromChange: (day: string) => void;
  onToChange: (day: string) => void;
}) {
  return (
    <FilterField label="Период" className="w-full sm:w-80">
      <div className="flex items-center gap-1.5">
        <Input
          type="date"
          aria-label="От дата"
          className="min-w-0 flex-1 px-2"
          value={from}
          max={to || undefined}
          onChange={(e) => onFromChange(e.target.value)}
        />
        <span className="text-muted-foreground">–</span>
        <Input
          type="date"
          aria-label="До дата"
          className="min-w-0 flex-1 px-2"
          value={to}
          min={from || undefined}
          onChange={(e) => onToChange(e.target.value)}
        />
      </div>
    </FilterField>
  );
}
