import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

/** Step progress indicator — horizontal (default) or vertical rail. */
export function Stepper({
  steps,
  current,
  orientation = "horizontal",
  descriptions,
}: {
  steps: string[];
  current: number;
  orientation?: "horizontal" | "vertical";
  descriptions?: string[];
}) {
  if (orientation === "vertical") {
    return (
      <ol className="flex flex-col">
        {steps.map((label, i) => {
          const state = i < current ? "done" : i === current ? "active" : "todo";
          const last = i === steps.length - 1;
          return (
            <li key={label} className="flex gap-3.5">
              <div className="flex flex-col items-center">
                <span
                  className={cn(
                    "flex size-7 shrink-0 items-center justify-center rounded-full text-sm font-semibold",
                    state === "active" && "bg-primary text-primary-foreground",
                    state === "done" && "bg-primary/15 text-primary",
                    state === "todo" && "bg-muted text-muted-foreground",
                  )}
                >
                  {state === "done" ? <Check className="size-4" /> : i + 1}
                </span>
                {!last && (
                  <span
                    className={cn(
                      "my-1 w-px flex-1",
                      i < current ? "bg-primary/40" : "bg-border",
                    )}
                  />
                )}
              </div>
              <div className={cn("pb-6", last && "pb-0")}>
                <div
                  className={cn(
                    "text-sm font-bold",
                    state === "active"
                      ? "text-foreground"
                      : "text-muted-foreground",
                  )}
                >
                  {label}
                </div>
                {descriptions?.[i] ? (
                  <div className="mt-0.5 text-[13px] leading-snug text-muted-foreground">
                    {descriptions[i]}
                  </div>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>
    );
  }

  return (
    <ol className="flex items-center">
      {steps.map((label, i) => {
        const state = i < current ? "done" : i === current ? "active" : "todo";
        return (
          <li key={label} className="flex flex-1 items-center last:flex-none">
            <div className="flex items-center gap-2">
              <span
                className={cn(
                  "flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold",
                  state === "active" && "bg-primary text-primary-foreground",
                  state === "done" && "bg-primary/15 text-primary",
                  state === "todo" && "bg-muted text-muted-foreground",
                )}
              >
                {state === "done" ? <Check className="size-4" /> : i + 1}
              </span>
              <span
                className={cn(
                  "hidden text-sm font-medium sm:inline",
                  state === "active"
                    ? "text-foreground"
                    : "text-muted-foreground",
                )}
              >
                {label}
              </span>
            </div>
            {i < steps.length - 1 && (
              <span
                className={cn(
                  "mx-3 h-px flex-1",
                  i < current ? "bg-primary/40" : "bg-border",
                )}
              />
            )}
          </li>
        );
      })}
    </ol>
  );
}
