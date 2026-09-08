import { cn } from "@/lib/utils";
import type { ReactNode } from "react";

export function SectionCard({
  title,
  actions,
  children,
  className,
}: {
  title?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("overflow-hidden rounded-xl border bg-card", className)}>
      {title || actions ? (
        <div className="flex items-center justify-between gap-4 border-b px-5 py-4">
          {title ? <div className="text-lg font-extrabold">{title}</div> : <span />}
          {actions ? (
            <div className="flex items-center gap-2">{actions}</div>
          ) : null}
        </div>
      ) : null}
      <div className="p-5">{children}</div>
    </div>
  );
}
