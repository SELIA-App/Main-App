import { useParams } from "@tanstack/react-router";
import type { EventDto } from "@/core/entities";
import { useAuth } from "@/ui/hooks/useAuth";
import { useAdminEvents } from "./events";

/**
 * The event the operational console is scoped into
 * (`/accommodation/$eventSlug/...`).
 *
 * Resolves the slug against the staff event list (`GET /admin/events`, any
 * staff permission) — the same list the shared event picker offers, so a
 * picked event of any status resolves.
 */
export function useOperationalEvent(enabled = true): {
  eventSlug: string;
  eventId: string;
  event: EventDto | undefined;
  isLoading: boolean;
} {
  const { isAuthenticated } = useAuth();
  const { eventSlug } = useParams({ strict: false }) as { eventSlug?: string };
  const events = useAdminEvents(isAuthenticated && enabled);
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
