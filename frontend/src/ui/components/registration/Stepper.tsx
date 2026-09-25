import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

/** Step progress indicator — horizontal (default) or vertical rail. */
export function Stepper({
  steps,
  current,
  orientation = "horizontal",
  descriptions,
  completedCheck = false,
  onStepClick,
}: {
  steps: string[];
  current: number;
  orientation?: "horizontal" | "vertical";
  descriptions?: string[];
  completedCheck?: boolean;
  onStepClick?: (index: number) => void;
}) {
  if (orientation === "vertical") {
    return (
      <ol className="flex flex-col gap-1">
        {steps.map((label, i) => {
          const state = i < current ? "done" : i === current ? "active" : "todo";
          const last = i === steps.length - 1;
          return (
            <li key={label} className="relative min-h-[3.25rem]">
              <button
                type="button"
                disabled={i >= current || !onStepClick}
                onClick={() => onStepClick?.(i)}
                aria-label={i < current && onStepClick ? `Към стъпка ${i + 1}: ${label}` : undefined}
                aria-current={state === "active" ? "step" : undefined}
                className="flex w-full items-start gap-3 rounded-lg text-left enabled:cursor-pointer enabled:focus-visible:outline-2 enabled:focus-visible:outline-offset-2 enabled:focus-visible:outline-[#0e1a2a] disabled:cursor-default"
              >
                <span
                  data-step-state={state}
                  className={cn(
                    "relative flex size-9 shrink-0 items-center justify-center rounded-full text-base font-semibold",
                    state === "active" && "bg-primary text-primary-foreground",
                    state === "done" && "bg-primary/15 text-primary",
                    state === "todo" && "bg-muted text-muted-foreground",
                  )}
                >
                  {state === "done" && completedCheck ? (
                    <Check aria-hidden="true" className="size-5" strokeWidth={2.6} />
                  ) : i + 1}
                  {state === "done" && !completedCheck && (
                    <Check
                      aria-hidden="true"
                      className="absolute -right-2 -top-1 size-4 rounded-full bg-white p-0.5 text-[#339c48]"
                      strokeWidth={3}
                    />
                  )}
                </span>
                <div className="flex min-h-9 flex-col justify-center">
                  <span
                    data-step-label-state={state}
                    className={cn(
                      "text-base font-semibold leading-snug",
                      state === "active" ? "text-foreground" : "text-muted-foreground",
                    )}
                  >
                    {label}
                  </span>
                  {descriptions?.[i] ? (
                    <span className="mt-0.5 text-[13px] leading-snug text-muted-foreground">
                      {descriptions[i]}
                    </span>
                  ) : null}
                </div>
              </button>
              {!last && (
                <span
                  aria-hidden="true"
                  className={cn(
                    "absolute left-[1.1rem] top-10 h-3 w-px",
                    i < current ? "bg-primary/35" : "bg-border",
                  )}
                />
              )}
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
          <li key={label} aria-current={state === "active" ? "step" : undefined} className="flex min-w-0 flex-1 items-center last:flex-none">
            <button
              type="button"
              disabled={i >= current || !onStepClick}
              onClick={() => onStepClick?.(i)}
              aria-label={i < current && onStepClick ? `Към стъпка ${i + 1}: ${label}` : undefined}
              className="flex items-center gap-2 rounded-lg text-left enabled:cursor-pointer enabled:focus-visible:outline-2 enabled:focus-visible:outline-offset-2 enabled:focus-visible:outline-[#0e1a2a] disabled:cursor-default"
            >
              <span
                data-step-state={state}
                className={cn(
                  "relative flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold",
                  state === "active" && "bg-primary text-primary-foreground",
                  state === "done" && "bg-primary/15 text-primary",
                  state === "todo" && "bg-muted text-muted-foreground",
                )}
              >
                {state === "done" && completedCheck ? (
                  <Check aria-hidden="true" className="size-4" strokeWidth={2.6} />
                ) : i + 1}
                {state === "done" && !completedCheck && (
                  <Check
                    aria-hidden="true"
                    className="absolute -right-2 -top-1 size-4 rounded-full bg-white p-0.5 text-[#339c48]"
                    strokeWidth={3}
                  />
                )}
              </span>
              <span
                data-step-label-state={state}
                className={cn(
                  "sr-only text-sm font-medium sm:not-sr-only sm:inline",
                  state === "active"
                    ? "text-foreground"
                    : "text-muted-foreground",
                )}
              >
                {label}
              </span>
            </button>
            {i < steps.length - 1 && (
              <span
                className={cn(
                "mx-2 h-px flex-1",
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
