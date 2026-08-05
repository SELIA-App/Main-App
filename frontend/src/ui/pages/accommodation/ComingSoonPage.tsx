/**
 * Shared placeholder for the eight operational screens Tasks 5–10 implement.
 *
 * AccommodationLayout's nav (Task 4) already links to every one of those
 * screens' paths, matching the legacy IA verbatim — so each needs a registered
 * route for `Link`'s `to=` to typecheck against. Each such route points here
 * until its own task swaps in the real page; nothing about the route
 * registration in `router.tsx` needs to change when that happens.
 */
export function ComingSoonPage() {
  return (
    <p className="text-sm text-muted-foreground">Все още не е реализирано.</p>
  );
}
