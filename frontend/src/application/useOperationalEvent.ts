import { useParams } from "@tanstack/react-router";
import type { EventDto } from "@/core/entities";
import { useEvents } from "./events";

/**
 * The event the operational console is scoped into
 * (`/accommodation/$eventSlug/...`).
 *
 * Deliberately uses the PUBLIC event list (`useEvents` → `GET /events`) rather
 * than `useScopedEvent`, which reads the admin-only list and would fail for the
 * hotel/bus/admissioner roles this module exists to serve.
 */
export function useOperationalEvent(): {
  eventSlug: string;
  eventId: string;
  event: EventDto | undefined;
  isLoading: boolean;
} {
  const { eventSlug } = useParams({ strict: false }) as { eventSlug?: string };
  const events = useEvents();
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
