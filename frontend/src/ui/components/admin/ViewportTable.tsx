import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { TABLE_MIN_HEIGHT, useFitToViewport } from "@/ui/hooks/useFitToViewport";

/**
 * The frame of a table that ends at the window's bottom (at least
 * `TABLE_MIN_HEIGHT`) and scrolls on its own, its header row kept on top, so
 * the page itself does not scroll. The table's own container stops clipping,
 * leaving the scrolling to this frame.
 */
export function ViewportTable({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  const box = useFitToViewport<HTMLDivElement>(TABLE_MIN_HEIGHT);
  return (
    <div
      ref={box.ref}
      style={{ maxHeight: box.height }}
      className={cn(
        "overflow-auto overscroll-contain rounded-lg border border-border bg-card",
        "[&>[data-slot=table-container]]:overflow-visible",
        "[&_thead_th]:sticky [&_thead_th]:top-0 [&_thead_th]:z-10 [&_thead_th]:bg-card [&_thead_th]:shadow-[0_1px_0_var(--border)]",
        className,
      )}
    >
      {children}
    </div>
  );
}
