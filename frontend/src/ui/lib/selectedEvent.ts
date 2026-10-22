/** Browser key under which the Selected event's slug is remembered. */
export const SELECTED_EVENT_KEY = "selia.selectedEvent";

/**
 * The remembered slug, but only while the caller may still open that event;
 * otherwise `undefined` so the picker is shown instead.
 */
export function resolveSelectedSlug(
  remembered: string | null,
  allowed: readonly { slug: string }[],
): string | undefined {
  if (!remembered) return undefined;
  return allowed.some((event) => event.slug === remembered)
    ? remembered
    : undefined;
}

/**
 * The same page under another event: `/scoring/a/turn-in` + `a` → `b` gives
 * `/scoring/b/turn-in`. `null` when `from` is not a segment of the path.
 */
export function swapEventSlug(
  pathname: string,
  from: string,
  to: string,
): string | null {
  const segments = pathname.split("/");
  const at = segments.indexOf(from, 1);
  if (at === -1) return null;
  segments[at] = to;
  return segments.join("/");
}
