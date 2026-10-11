import { useParams } from "@tanstack/react-router";
import type { EventDto } from "@/core/entities";
import { useAuth } from "@/ui/hooks/useAuth";
import { useEvents } from "./events";

/**
 * The event the operational console is scoped into
 * (`/accommodation/$eventSlug/...`).
 *
 * Uses the authenticated event list (`useEvents` → `GET /events`) rather
 * than `useScopedEvent`, which reads the admin-only list and would fail for the
 * hotel/bus/admissioner roles this module exists to serve.
 */
export function useOperationalEvent(enabled = true): {
  eventSlug: string;
  eventId: string;
  event: EventDto | undefined;
  isLoading: boolean;
} {
  const { isAuthenticated } = useAuth();
  const { eventSlug } = useParams({ strict: false }) as { eventSlug?: string };
  const events = useEvents(isAuthenticated && enabled);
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
