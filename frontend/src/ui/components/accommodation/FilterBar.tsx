import type { ReactNode } from "react";
import { Button } from "@/ui/components/ui/button";
import { Input } from "@/ui/components/ui/input";

interface FilterBarProps {
  search: string;
  onSearchChange: (value: string) => void;
  searchPlaceholder?: string;
  /** Rendered between the search box and the buttons — usually selects. */
  children?: ReactNode;
  onClear: () => void;
}

/**
 * The legacy filter bar: a full-width search field, then the screen's selects,
 * then ФИЛТРИРАЙ / ИЗЧИСТИ. Filtering is live (no submit needed), so ФИЛТРИРАЙ
 * is retained for muscle memory and simply blurs — ИЗЧИСТИ does the real work.
 */
export function FilterBar({
  search,
  onSearchChange,
  searchPlaceholder = "Търсене по всички полета...",
  children,
  onClear,
}: FilterBarProps) {
  return (
    <div className="mb-4 space-y-3 rounded-lg border border-border bg-card p-4">
      <Input
        value={search}
        onChange={(e) => onSearchChange(e.target.value)}
        placeholder={searchPlaceholder}
      />
      {children ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{children}</div>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <Button
          type="button"
          onClick={(e) => (e.currentTarget as HTMLButtonElement).blur()}
        >
          ФИЛТРИРАЙ
        </Button>
        <Button type="button" variant="secondary" onClick={onClear}>
          ИЗЧИСТИ
        </Button>
      </div>
    </div>
  );
}
