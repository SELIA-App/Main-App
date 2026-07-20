import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type Props = { className?: string; children: ReactNode };

/** Hero / marketing headline. */
export function Display({ className, children }: Props) {
  return (
    <h1
      className={cn(
        "font-black leading-[1.02] tracking-[-0.025em] text-4xl sm:text-5xl",
        className,
      )}
    >
      {children}
    </h1>
  );
}

/** Standard page title. */
export function PageTitle({ className, children }: Props) {
  return (
    <h1
      className={cn(
        "font-extrabold leading-none tracking-[-0.02em] text-3xl",
        className,
      )}
    >
      {children}
    </h1>
  );
}

/** Uppercase kicker above a title. */
export function Eyebrow({ className, children }: Props) {
  return (
    <div
      className={cn(
        "font-extrabold uppercase tracking-[0.06em] text-xs text-muted-foreground",
        className,
      )}
    >
      {children}
    </div>
  );
}

/** Uppercase section heading. */
export function SectionLabel({ className, children }: Props) {
  return (
    <h2
      className={cn("font-bold uppercase tracking-[0.05em] text-sm", className)}
    >
      {children}
    </h2>
  );
}

/** Large intro paragraph. */
export function Lead({ className, children }: Props) {
  return (
    <p className={cn("text-lg leading-relaxed text-muted-foreground", className)}>
      {children}
    </p>
  );
}

/** Secondary/muted body text. */
export function Muted({ className, children }: Props) {
  return (
    <p className={cn("text-sm text-muted-foreground", className)}>{children}</p>
  );
}
