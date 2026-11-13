import type { ReactNode } from "react";
import { Info } from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/ui/components/ui/popover";
import { Eyebrow, PageTitle } from "@/ui/components/ui/typography";

export function PageHeader({
  title,
  badge,
  eyebrow,
  description,
  descriptionAsInfo = false,
  actions,
}: {
  title: string;
  /** Shown next to the title, e.g. a status badge. */
  badge?: ReactNode;
  eyebrow?: string;
  description?: string;
  /** The description behind an ⓘ beside the title, opened by a tap or click. */
  descriptionAsInfo?: boolean;
  actions?: ReactNode;
}) {
  const info =
    description && descriptionAsInfo ? (
      <Popover>
        <PopoverTrigger asChild>
          <button
            type="button"
            className="inline-flex shrink-0 text-muted-foreground hover:text-foreground"
            aria-label="Описание"
          >
            <Info className="size-5" />
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-80 max-w-[calc(100vw-2rem)] text-sm">
          {description}
        </PopoverContent>
      </Popover>
    ) : null;
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
      {/* Shrinks to make room, so a long description wraps under the title
          instead of pushing the actions onto a line of their own. */}
      <div data-ph-unmask className="min-w-0 flex-[1_1_20rem]">
        {eyebrow ? <Eyebrow className="mb-2">{eyebrow}</Eyebrow> : null}
        {badge || info ? (
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-2">
              <PageTitle>{title}</PageTitle>
              {info}
            </span>
            {badge}
          </div>
        ) : (
          <PageTitle>{title}</PageTitle>
        )}
        {description && !descriptionAsInfo ? (
          <p className="mt-2 text-sm text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
    </div>
  );
}
