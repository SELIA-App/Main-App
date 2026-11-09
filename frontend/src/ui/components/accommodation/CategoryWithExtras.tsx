import { useState, type ReactNode } from "react";
import type { AdditionalCategoryRef } from "@/core/entities";
import { Popover, PopoverContent, PopoverTrigger } from "@/ui/components/ui/popover";

/**
 * A desk's category cell: the main category (`main`, shown as the screen
 * wants) and, when the person has additional ones, a small „+n“ chip. The chip
 * lists all categories of the person, the main one first: on hover for a mouse,
 * on tap (or Enter) for touch and keyboard, closed by tapping elsewhere.
 * `mainName` is the main category's name for that list, null when there is none.
 */
export function CategoryWithExtras({
  main,
  mainName,
  additional,
}: {
  main: ReactNode;
  mainName: string | null;
  additional: readonly AdditionalCategoryRef[] | undefined;
}) {
  const [hovered, setHovered] = useState(false);
  const [pinned, setPinned] = useState(false);
  const extras = additional ?? [];
  if (extras.length === 0) return <>{main}</>;
  const names = [...(mainName ? [mainName] : []), ...extras.map((c) => c.name)];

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
          <button
            type="button"
            aria-label={`Всички категории (${names.length})`}
            className="inline-flex shrink-0 rounded-full border border-primary/30 bg-primary/15 px-1.5 text-[10px] font-bold leading-4 text-primary"
            // A mouse peeks on hover; touch has no hover, so a tap pins it.
            onPointerEnter={(e) => e.pointerType === "mouse" && setHovered(true)}
            onPointerLeave={(e) => e.pointerType === "mouse" && setHovered(false)}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setPinned((p) => !p);
            }}
          >
            +{extras.length}
          </button>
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
