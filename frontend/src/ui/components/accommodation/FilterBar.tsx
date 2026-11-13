import { useState, type ReactNode } from "react";
import { ChevronDown, SlidersHorizontal } from "lucide-react";
import { Button } from "@/ui/components/ui/button";
import { Input } from "@/ui/components/ui/input";
import { useIsMobile } from "@/ui/hooks/use-mobile";

interface FilterBarProps {
  search: string;
  onSearchChange: (value: string) => void;
  searchPlaceholder?: string;
  /** Rendered between the search box and the buttons — usually selects. */
  children?: ReactNode;
  onClear: () => void;
  /**
   * How many of `children`'s filters currently hold a value.
   *
   * Only used to label the phone disclosure. Collapsing the selects out of
   * sight is what makes the bar affordable on a phone, but it also hides the
   * fact that a filter is narrowing the list — the count on the toggle is
   * what keeps that honest, so a screen showing 12 of 600 rows never looks
   * like the whole set.
   */
  activeFilterCount?: number;
  /**
   * How many rows the filters leave and how many there are in all. While the
   * search or a filter narrows the list, the bar says „Показани 12 от 600
   * участници“ — also on a phone with the filters folded away.
   */
  resultCount?: { shown: number; total: number };
}

/**
 * The legacy filter bar: a full-width search field, then the screen's selects,
 * then ФИЛТРИРАЙ / ИЗЧИСТИ. Filtering is live (no submit needed), so ФИЛТРИРАЙ
 * is retained for muscle memory and simply blurs — ИЗЧИСТИ does the real work.
 *
 * On a phone the selects and buttons collapse behind a `Филтри` toggle. Laid
 * out flat they run to roughly 400px — half a phone screen of controls sitting
 * between the title and the first row of data — while search alone covers the
 * common case. The bar is never collapsed on wider screens, where it fits on
 * one or two lines and hiding it would only add a click.
 */
export function FilterBar({
  search,
  onSearchChange,
  searchPlaceholder = "Търсене по всички полета...",
  children,
  onClear,
  activeFilterCount = 0,
  resultCount,
}: FilterBarProps) {
  const isMobile = useIsMobile();
  const [expanded, setExpanded] = useState(false);
  const showControls = !isMobile || expanded;

  return (
    <div className="mb-4 space-y-3 rounded-lg border border-border bg-card p-4">
      <Input
        value={search}
        onChange={(e) => onSearchChange(e.target.value)}
        placeholder={searchPlaceholder}
      />

      {isMobile && children ? (
        <Button
          type="button"
          variant="outline"
          className="min-h-11 w-full justify-between"
          aria-expanded={expanded}
          onClick={() => setExpanded((v) => !v)}
        >
          <span className="flex items-center gap-2">
            <SlidersHorizontal className="size-4" />
            Филтри
            {activeFilterCount > 0 ? (
              <span className="rounded-full bg-primary px-2 py-0.5 text-xs text-primary-foreground">
                {activeFilterCount}
              </span>
            ) : null}
          </span>
          <ChevronDown
            className={`size-4 transition-transform ${expanded ? "rotate-180" : ""}`}
          />
        </Button>
      ) : null}

      {children && showControls ? (
        // `[&>*]:min-w-0` is what keeps this bar inside the phone. Every
        // screen passes native `<select>`s whose intrinsic width comes from
        // their longest option — a full school name like `26 Средно училище
        // "Йордан Йовков" - София`. A grid item defaults to `min-width:
        // auto`, so the select refused to shrink below that, the track grew
        // to fit it, and the whole page picked up ~105px of horizontal
        // scroll on a 390px screen. Constraining the children here rather
        // than on each of the ten call sites keeps the invariant with the
        // container that owns the layout, so a select added later cannot
        // reintroduce the bug.
        //
        // `[&>*]:min-h-11` gives the same treatment to height: the selects
        // are native and default to roughly 34px, under the 44px a finger
        // needs.
        <div className="grid gap-3 [&>*]:min-h-11 [&>*]:w-full [&>*]:min-w-0 sm:grid-cols-2 lg:grid-cols-4">
          {children}
        </div>
      ) : null}

      {showControls ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <Button
            type="button"
            className="min-h-11"
            onClick={(e) => e.currentTarget.blur()}
          >
            ФИЛТРИРАЙ
          </Button>
          <Button
            type="button"
            variant="secondary"
            className="min-h-11"
            onClick={onClear}
          >
            ИЗЧИСТИ
          </Button>
        </div>
      ) : null}

      {resultCount && (activeFilterCount > 0 || search.trim() !== "") ? (
        <p className="text-sm text-muted-foreground" aria-live="polite">
          Показани{" "}
          <span className="font-semibold text-foreground">{resultCount.shown}</span>{" "}
          от {resultCount.total} участници
        </p>
      ) : null}
    </div>
  );
}
