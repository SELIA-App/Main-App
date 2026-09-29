import { AlertTriangle } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * A loud, unmissable notice that this is a flow prototype, not final design.
 * Rendered at the top of every flow shell (registration + admin).
 */
export function DemoBanner({ className }: { className?: string }) {
  return (
    <div
      role="alert"
      className={cn(
        "w-full border-y-2 border-amber-500 bg-amber-100 text-amber-950",
        className,
      )}
      style={{
        backgroundImage:
          "repeating-linear-gradient(135deg, rgba(180,120,0,0.10) 0 12px, transparent 12px 24px)",
      }}
    >
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-2.5">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-amber-500 text-amber-950">
          <AlertTriangle className="h-5 w-5" strokeWidth={2.5} />
        </span>
        <div className="min-w-0 text-sm leading-snug">
          <p className="font-extrabold uppercase tracking-wide">
            Демо · само за преглед на потока
          </p>
          <p className="text-amber-900">
            Това е прототип. Дизайнът{" "}
            <span className="font-semibold">не е финален</span> и служи
            единствено за демонстрация на процеса. ·{" "}
            <span className="italic">
              Само демонстрация на процеса; дизайнът не е финален.
            </span>
          </p>
        </div>
      </div>
    </div>
  );
}
