import type { ReactNode } from "react";
import { Eyebrow, PageTitle } from "@/ui/components/ui/typography";

export function PageHeader({
  title,
  badge,
  eyebrow,
  description,
  actions,
}: {
  title: string;
  /** Shown next to the title, e.g. a status badge. */
  badge?: ReactNode;
  eyebrow?: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
      {/* Shrinks to make room, so a long description wraps under the title
          instead of pushing the actions onto a line of their own. */}
      <div data-ph-unmask className="min-w-0 flex-[1_1_20rem]">
        {eyebrow ? <Eyebrow className="mb-2">{eyebrow}</Eyebrow> : null}
        {badge ? (
          <div className="flex flex-wrap items-center gap-3">
            <PageTitle>{title}</PageTitle>
            {badge}
          </div>
        ) : (
          <PageTitle>{title}</PageTitle>
        )}
        {description ? (
          <p className="mt-2 text-sm text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
    </div>
  );
}
