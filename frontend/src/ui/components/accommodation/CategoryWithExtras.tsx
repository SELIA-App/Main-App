import { useState, type MouseEvent, type PointerEvent, type ReactNode } from "react";
import type { AdditionalCategoryRef } from "@/core/entities";
import { Popover, PopoverContent, PopoverTrigger } from "@/ui/components/ui/popover";

const CHIP_CLASS =
  "inline-flex shrink-0 rounded-full border border-primary/30 bg-primary/15 px-1.5 text-[10px] font-bold leading-4 text-primary";

/**
 * A desk's category cell: the main category (`main`, shown as the screen
 * wants) and, when the person has additional ones, a small „+n“ chip. The chip
 * lists all categories of the person, the main one first: on hover for a mouse,
 * on tap (or Enter) for touch and keyboard, closed by tapping elsewhere.
 * `mainName` is the main category's name for that list, null when there is none.
 * `inInteractive` is for a cell that sits inside another button (a clickable
 * row): the chip then renders as a non-focusable span, since a button can't
 * nest a button — the row's own label and details must name the categories.
 */
export function CategoryWithExtras({
  main,
  mainName,
  additional,
  inInteractive = false,
}: {
  main: ReactNode;
  mainName: string | null;
  additional: readonly AdditionalCategoryRef[] | undefined;
  inInteractive?: boolean;
}) {
  const [hovered, setHovered] = useState(false);
  const [pinned, setPinned] = useState(false);
  const extras = additional ?? [];
  if (extras.length === 0) return <>{main}</>;
  const names = [...(mainName ? [mainName] : []), ...extras.map((c) => c.name)];
  const chipProps = {
    className: CHIP_CLASS,
    // A mouse peeks on hover; touch has no hover, so a tap pins it.
    onPointerEnter: (e: PointerEvent) => e.pointerType === "mouse" && setHovered(true),
    onPointerLeave: (e: PointerEvent) => e.pointerType === "mouse" && setHovered(false),
    onClick: (e: MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setPinned((p) => !p);
    },
  };

  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      {main}
      <Popover
        open={hovered || pinned}
        onOpenChange={(next) => {
          // Only a dismissal arrives here; the chip's own click is handled below.
          if (!next) {
            setPinned(false);
            setHovered(false);
          }
        }}
      >
        <PopoverTrigger asChild>
          {inInteractive ? (
            <span aria-hidden {...chipProps}>
              +{extras.length}
            </span>
          ) : (
            <button type="button" aria-label={`Всички категории (${names.length})`} {...chipProps}>
              +{extras.length}
            </button>
          )}
        </PopoverTrigger>
        <PopoverContent
          align="start"
          className="w-auto max-w-xs p-3 text-sm"
          onOpenAutoFocus={(e) => e.preventDefault()}
        >
          <p className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Категории
          </p>
          <ul className="space-y-0.5">
            {names.map((name, i) => (
              <li key={`${i}-${name}`}>{name}</li>
            ))}
          </ul>
        </PopoverContent>
      </Popover>
    </span>
  );
}
