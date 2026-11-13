import { useEffect } from "react";
import { useLocation, useNavigate, useParams } from "@tanstack/react-router";
import { useEvent } from "@/application/events";

/**
 * The event of a portal page under `/me/$eventSlug`. The segment is the
 * event's slug; an older link that still carries the event's UUID resolves
 * too and is replaced by the slug address once the event has loaded.
 * `event.data` is `null` when no event has that slug or id.
 */
export function usePortalEvent(enabled: boolean) {
  const { eventSlug = "" } = useParams({ strict: false }) as { eventSlug?: string };
  const event = useEvent(eventSlug, enabled);
  const navigate = useNavigate();
  const { pathname, searchStr } = useLocation();
  const slug = event.data?.slug;

  useEffect(() => {
    if (!slug || slug === eventSlug) return;
    const prefix = `/me/${eventSlug}`;
    if (!pathname.startsWith(prefix)) return;
    navigate({
      href: `/me/${slug}${pathname.slice(prefix.length)}${searchStr}`,
      replace: true,
    });
  }, [slug, eventSlug, pathname, searchStr, navigate]);

  return { eventSlug, event };
}
