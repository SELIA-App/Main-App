import { useParams } from "@tanstack/react-router";
import { useAdminEvents } from "@/application/events";
import type { EventDto } from "@/core/entities";

/**
 * The event the admin is currently scoped into (`/admin/events/$eventId/...`).
 * Resolved from the already-cached admin events list rather than a dedicated
 * fetch. `eventId` is always present under the scope routes.
 */
export function useScopedEvent(): {
  eventId: string;
  event: EventDto | undefined;
  isLoading: boolean;
} {
  const { eventId } = useParams({ strict: false }) as { eventId?: string };
  const events = useAdminEvents();
  const event = (events.data ?? []).find((e) => e.id === eventId);
  return { eventId: eventId ?? "", event, isLoading: events.isLoading };
}
