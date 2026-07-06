import { useParams } from "@tanstack/react-router";
import { useAdminEvents } from "@/application/events";
import type { EventDto } from "@/core/entities";

/**
 * The event the admin is currently scoped into (`/admin/events/$eventSlug/...`).
 * The URL carries the human-readable slug; we resolve it against the cached
 * admin events list to the event's `id`, which the API hooks use. `eventSlug`
 * is always present under the scope routes; `eventId` is empty until the list
 * resolves.
 */
export function useScopedEvent(): {
  eventSlug: string;
  eventId: string;
  event: EventDto | undefined;
  isLoading: boolean;
} {
  const { eventSlug } = useParams({ strict: false }) as { eventSlug?: string };
  const events = useAdminEvents();
  // Match by slug; also accept an id so older id-based links keep resolving.
  const event = (events.data ?? []).find(
    (e) => e.slug === eventSlug || e.id === eventSlug,
  );
  return {
    eventSlug: eventSlug ?? "",
    eventId: event?.id ?? "",
    event,
    isLoading: events.isLoading,
  };
}
