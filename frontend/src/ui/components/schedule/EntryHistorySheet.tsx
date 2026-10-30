import { History } from "lucide-react";
import { useEntryHistory } from "@/application/schedule";
import type { ScheduleEntryView } from "@/core/entities";
import { formatSofiaRelativeDateTime } from "@/lib/datetime";
import { cn } from "@/lib/utils";
import {
  historyValue,
  SCHEDULE_CHANGE_ACTION_LABELS,
  SCHEDULE_CHANGE_FIELD_LABELS,
} from "@/lib/scheduleHistory";
import { EmptyState } from "@/ui/components/ui/empty-state";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/ui/components/ui/sheet";
import { Skeleton } from "@/ui/components/ui/skeleton";
import { UNKNOWN_OWNER } from "@/ui/components/schedule/OwnersSheet";
import { RelativeTime } from "@/ui/components/RelativeTime";

/**
 * Who wrote the entry last and when: „Последна промяна: Иван Иванов · 14:32“,
 * or with `relative` „… · преди 5 мин“ and the exact time on hover.
 */
export function LastChange({
  entry,
  relative = false,
  className,
}: {
  entry: ScheduleEntryView;
  relative?: boolean;
  className?: string;
}) {
  if (entry.updatedBy === undefined) return null;
  const who = entry.updatedBy ? (entry.updatedBy.name ?? UNKNOWN_OWNER) : null;
  return (
    <p className={cn("text-xs text-muted-foreground", className)}>
      Последна промяна: {who ? `${who} · ` : ""}
      {relative ? (
        <RelativeTime value={entry.updatedAt} withPrefix />
      ) : (
        formatSofiaRelativeDateTime(entry.updatedAt)
      )}
    </p>
  );
}

/** Every write to an entry, newest first, with the fields each one changed. */
export function EntryHistorySheet({
  eventId,
  entry,
  onOpenChange,
}: {
  eventId: string;
  /** The entry to show; null closes the sheet. */
  entry: ScheduleEntryView | null;
  onOpenChange: (open: boolean) => void;
}) {
  const history = useEntryHistory(eventId, entry?.id ?? null);

  return (
    <Sheet open={entry !== null} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>История</SheetTitle>
          <SheetDescription className="break-words">{entry?.title}</SheetDescription>
        </SheetHeader>
        <div className="px-4 pb-6">
          {history.isLoading ? (
            <Skeleton className="h-32 w-full" />
          ) : history.isError ? (
            <EmptyState title="Историята не може да се зареди" />
          ) : !history.data || history.data.length === 0 ? (
            <EmptyState
              icon={History}
              title="Няма записана история"
              description="Промените се записват от момента, в който историята е въведена."
            />
          ) : (
            <ol className="space-y-4">
              {history.data.map((item) => (
                <li key={item.id} className="space-y-1.5 border-l-2 border-primary/40 pl-3">
                  <p className="text-sm">
                    <span className="font-bold">
                      {SCHEDULE_CHANGE_ACTION_LABELS[item.action]}
                    </span>
                    <span className="text-muted-foreground">
                      {" · "}
                      {item.actorName ?? UNKNOWN_OWNER}
                      {" · "}
                      {formatSofiaRelativeDateTime(item.at)}
                    </span>
                  </p>
                  {item.changes.length > 0 ? (
                    <dl className="space-y-1 text-sm">
                      {item.changes.map((change) => (
                        <div key={change.field} className="break-words">
                          <dt className="inline font-medium">
                            {SCHEDULE_CHANGE_FIELD_LABELS[change.field]}:{" "}
                          </dt>
                          <dd className="inline whitespace-pre-line">
                            <span className="text-muted-foreground line-through">
                              {historyValue(change.field, change.from)}
                            </span>
                            {" → "}
                            {historyValue(change.field, change.to)}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  ) : null}
                </li>
              ))}
            </ol>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
