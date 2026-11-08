import { useEffect, useRef, useState, type ReactNode } from "react";
import type { CallStatus } from "@/core/entities/accommodation";
import {
  Popover,
  PopoverAnchor,
  PopoverContent,
} from "@/ui/components/ui/popover";
import { CALL_STATUS_SHORT_LABELS, busCallExplanation } from "./labels";

const HOLD_MS = 500;

/**
 * The phone card's call toggle (`children`) with its status in small print
 * under it and, on holding it, a longer explanation: a phone shows no hover
 * tooltip, and a tap to find out would change the status. A hold does not
 * change it, nor does the tap that closes the explanation.
 */
export function CallStatusExplained({
  status,
  canChange,
  children,
}: {
  status: CallStatus;
  canChange: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  // This press's click must not reach the toggle.
  const swallowClick = useRef(false);
  const stopHold = () => window.clearTimeout(timer.current);
  useEffect(() => stopHold, []);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverAnchor asChild>
        <span
          // A disabled button swallows pointer events; the hold must still work.
          className="inline-flex shrink-0 select-none flex-col items-center gap-0.5 [-webkit-touch-callout:none] [&_button:disabled]:pointer-events-none"
          onPointerDown={() => {
            swallowClick.current = open;
            stopHold();
            if (open) return;
            timer.current = window.setTimeout(() => {
              swallowClick.current = true;
              setOpen(true);
            }, HOLD_MS);
          }}
          onPointerUp={stopHold}
          onPointerCancel={stopHold}
          onPointerLeave={stopHold}
          onContextMenu={(event) => event.preventDefault()}
          onClickCapture={(event) => {
            if (!swallowClick.current) return;
            swallowClick.current = false;
            event.preventDefault();
            event.stopPropagation();
          }}
        >
          {children}
          <span className="text-[9px] leading-none text-muted-foreground">
            {CALL_STATUS_SHORT_LABELS[status]}
          </span>
        </span>
      </PopoverAnchor>
      <PopoverContent
        side="top"
        align="end"
        className="w-60 p-2.5 text-xs"
        onOpenAutoFocus={(event) => event.preventDefault()}
      >
        {busCallExplanation(status, canChange)}
      </PopoverContent>
    </Popover>
  );
}
