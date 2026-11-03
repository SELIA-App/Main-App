import type { ReactNode } from "react";
import { ChevronDownIcon } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/ui/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/ui/components/ui/select";
import { cn } from "@/lib/utils";

/** Radix Select can't hold an empty value, so "no filter" gets a sentinel. */
const ALL = "__all__";

export function FilterSelect({
  label,
  allLabel,
  value,
  onChange,
  options,
}: {
  label: string;
  allLabel: string;
  value: string | undefined;
  onChange: (value: string | undefined) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <Select
      value={value ?? ALL}
      onValueChange={(v) => onChange(v === ALL ? undefined : v)}
      disabled={options.length === 0}
    >
      <SelectTrigger className="w-full" aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>{allLabel}</SelectItem>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/**
 * Like {@link FilterSelect}, but any number of options can be ticked; none
 * ticked means no filter. The menu stays open while ticking. `values` keep
 * the order of `options`.
 */
export function FilterMultiSelect<T extends string>({
  label,
  allLabel,
  values,
  onChange,
  options,
}: {
  label: string;
  allLabel: string;
  values: readonly T[];
  onChange: (values: T[]) => void;
  options: readonly { value: T; label: string }[];
}) {
  const ticked = new Set<T>(values);
  const toggle = (value: T) =>
    onChange(
      options
        .map((o) => o.value)
        .filter((v) => (v === value ? !ticked.has(v) : ticked.has(v))),
    );
  const summary =
    values.length === 0
      ? allLabel
      : options
          .filter((o) => ticked.has(o.value))
          .map((o) => o.label)
          .join(", ");

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={label}
        disabled={options.length === 0}
        // Looks like the Select trigger of FilterSelect next to it.
        className="flex h-9 w-full min-w-0 items-center justify-between gap-2 rounded-md border border-input bg-transparent px-3 py-2 text-sm whitespace-nowrap shadow-xs transition-[color,box-shadow] outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-input/30 dark:hover:bg-input/50"
      >
        <span className="min-w-0 flex-1 truncate text-left" title={summary}>
          {summary}
        </span>
        <ChevronDownIcon className="size-4 shrink-0 text-muted-foreground opacity-50" />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        className="w-(--radix-dropdown-menu-trigger-width)"
      >
        <DropdownMenuItem
          className="pl-8"
          disabled={values.length === 0}
          onSelect={() => onChange([])}
        >
          {allLabel}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {options.map((o) => (
          <DropdownMenuCheckboxItem
            key={o.value}
            checked={ticked.has(o.value)}
            onCheckedChange={() => toggle(o.value)}
            onSelect={(e) => e.preventDefault()}
          >
            {o.label}
          </DropdownMenuCheckboxItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Same chip look as the admin participants roster's status filter. */
export function FilterChip({
  active,
  count,
  onClick,
  children,
}: {
  active: boolean;
  count: number;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors",
        active
          ? "border-primary bg-primary/10 text-primary shadow-xs ring-1 ring-primary/30"
          : "border-border/60 bg-card text-muted-foreground hover:border-border hover:bg-accent/50 hover:text-foreground",
      )}
    >
      {children}
      <span
        className={cn(
          "rounded-full px-1.5 py-0.5 text-[10px] font-semibold",
          active ? "bg-primary/20 text-primary" : "bg-muted text-muted-foreground",
        )}
      >
        {count}
      </span>
    </button>
  );
}
