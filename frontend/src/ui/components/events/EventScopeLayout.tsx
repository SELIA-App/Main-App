import { Outlet } from "@tanstack/react-router";
import {
  EVENT_STATUS_LABELS,
  EVENT_STATUS_STYLES,
} from "@/core/entities";
import { Badge } from "@/ui/components/ui/badge";
import { Skeleton } from "@/ui/components/ui/skeleton";
import { PageTitle } from "@/ui/components/ui/typography";
import { useScopedEvent } from "@/ui/hooks/useScopedEvent";

/**
 * Scoped workspace for a single event. Everything under
 * `/events/$eventSlug` runs in this event's context — the child pages read
 * the event from the route (via `useScopedEvent`), so none of them ask the
 * admin to pick an event again. The pages themselves are the side menu's
 * entries (see `EventsLayout`).
 */
export function EventScopeLayout() {
  const { event, isLoading } = useScopedEvent();

  return (
    <div className="w-full min-w-0">
      <div className="mb-6 flex flex-wrap items-center gap-3">
        {isLoading ? (
          <Skeleton className="h-8 w-48" />
        ) : (
          <PageTitle>{event?.name ?? "Неизвестно събитие"}</PageTitle>
        )}
        {event ? (
          <Badge className={EVENT_STATUS_STYLES[event.status]}>
            {EVENT_STATUS_LABELS[event.status]}
          </Badge>
        ) : null}
      </div>

      <Outlet />
    </div>
  );
}
