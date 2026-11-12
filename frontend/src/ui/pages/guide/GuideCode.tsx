import { useEffect, useState, type ComponentProps } from "react";
import { Check, Copy } from "lucide-react";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/ui/components/ui/tooltip";

/** A protocol template marker, as articles write it: `{{категория}}`. */
const MARKER = /^\{\{[^{}]+\}\}$/;

/** How long „Копирано“ stays after a copy. */
const COPIED_MS = 1_500;

/** Inline code in an article; a marker gets a button that copies it. */
export function GuideCode({ children, ...props }: ComponentProps<"code">) {
  const text = typeof children === "string" ? children : null;
  if (text === null || !MARKER.test(text)) {
    return <code {...props}>{children}</code>;
  }
  return (
    <span className="inline-flex items-center gap-0.5 whitespace-nowrap">
      <code {...props}>{text}</code>
      <CopyMarkerButton text={text} />
    </span>
  );
}

function CopyMarkerButton({ text }: { text: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const [hovered, setHovered] = useState(false);

  useEffect(() => {
    if (state === "idle") return;
    const timer = window.setTimeout(() => setState("idle"), COPIED_MS);
    return () => window.clearTimeout(timer);
  }, [state]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setState("copied");
    } catch {
      setState("failed");
    }
  }

  return (
    <Tooltip open={hovered || state !== "idle"} onOpenChange={setHovered}>
      <TooltipTrigger asChild>
        <button
          type="button"
          onClick={() => void copy()}
          aria-label={`Копирай ${text}`}
          className="inline-flex size-6 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          {state === "copied" ? (
            <Check className="size-3.5 text-primary" />
          ) : (
            <Copy className="size-3.5" />
          )}
        </button>
      </TooltipTrigger>
      <TooltipContent>
        {state === "copied"
          ? "Копирано"
          : state === "failed"
            ? "Не можах да копирам"
            : "Копирай"}
      </TooltipContent>
    </Tooltip>
  );
}
