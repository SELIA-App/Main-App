import type { ReplacementInfo } from "@/ui/lib/participantReplacement";

export function ReplacementBadge({
  replacement,
  className = "",
}: {
  replacement: ReplacementInfo;
  className?: string;
}) {
  return (
    <div className={`flex flex-col gap-0.5 text-xs text-left ${className}`}>
      <div className="flex items-center gap-1.5 flex-wrap">
        <span className="inline-flex items-center gap-1 rounded bg-amber-100 dark:bg-amber-950/80 px-1.5 py-0.2 text-[10px] font-bold text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-700 shrink-0">
          <span>⇄</span>
          <span>Заместник:</span>
        </span>
        <span className="text-foreground font-bold text-sm">
          {replacement.replacementName}
        </span>
      </div>
      {replacement.replacementPhone && (
        <div className="flex items-center gap-1 text-xs text-muted-foreground font-normal">
          <span>Тел. на нов:</span>
          <a
            href={`tel:${replacement.replacementPhone}`}
            onClick={(e) => e.stopPropagation()}
            className="text-primary hover:underline font-semibold"
          >
            {replacement.replacementPhone}
          </a>
        </div>
      )}
      {replacement.extraNote && (
        <div className="text-[11px] text-muted-foreground italic">
          {replacement.extraNote}
        </div>
      )}
    </div>
  );
}
