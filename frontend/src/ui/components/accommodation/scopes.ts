import type { Principal } from "@/core/entities";

const has = (p: Principal | undefined, scope: string): boolean =>
  p?.scopes.includes(scope) ?? false;

/** Admin: inventory, placement runs, moving groups between hotels. */
export const canManageAccommodation = (p: Principal | undefined): boolean =>
  has(p, "manage:accommodation");

/** Hotel desk: rooms, occupancy, accommodation payment. */
export const canManageRooms = (p: Principal | undefined): boolean =>
  has(p, "manage:accommodation:rooms");

/** Bus: boarding stamps and transport payment. */
export const canManageBoarding = (p: Principal | undefined): boolean =>
  has(p, "manage:boarding");

/** Admissioner desk: arrivals and badges. */
export const canManageArrivals = (p: Principal | undefined): boolean =>
  has(p, "manage:arrivals");

/** Any operational role may enter the module. */
export const canSeeAccommodation = (p: Principal | undefined): boolean =>
  canManageAccommodation(p) ||
  canManageRooms(p) ||
  canManageBoarding(p) ||
  canManageArrivals(p);

/**
 * `PATCH …/participants/:registrationId/payment` — requireAnyScope(
 * "manage:accommodation", "manage:accommodation:rooms", "manage:boarding")
 * (backend/src/http/routes/accommodation-ops-routes.ts). Both payment
 * controls (accommodation fee, transport fee) share this one endpoint, so
 * they share this one predicate — gate each dropdown on it, not on the page's
 * own nav-visibility scope, so a bookmarked URL held by a principal without
 * any of these three scopes renders the control disabled instead of live-and-403ing.
 */
export const canWritePayment = (p: Principal | undefined): boolean =>
  canManageAccommodation(p) || canManageRooms(p) || canManageBoarding(p);

/**
 * `PATCH …/participants/:registrationId/attendance-intent` — requireAnyScope(
 * "manage:accommodation", "manage:accommodation:rooms", "manage:arrivals")
 * (backend/src/http/routes/accommodation-ops-routes.ts). Note this is a
 * different set than {@link canWritePayment} (arrivals instead of boarding) —
 * the two controls must not share one predicate.
 */
export const canWriteAttendanceIntent = (p: Principal | undefined): boolean =>
  canManageAccommodation(p) || canManageRooms(p) || canManageArrivals(p);

/**
 * `PATCH …/participants/:registrationId/call-status` — requireAnyScope(
 * "manage:accommodation", "manage:accommodation:rooms", "manage:arrivals")
 * (backend/src/http/routes/accommodation-ops-routes.ts). Same set as
 * {@link canWriteAttendanceIntent}, but kept as its own predicate so the two
 * controls can diverge if either endpoint's scope set ever does.
 */
export const canWriteCallStatus = (p: Principal | undefined): boolean =>
  canManageAccommodation(p) || canManageRooms(p) || canManageArrivals(p);

/**
 * `PATCH …/participants/:registrationId/note` — requireAnyScope(
 * "manage:accommodation", "manage:accommodation:rooms", "manage:arrivals")
 * (backend/src/http/routes/accommodation-ops-routes.ts). The note is
 * staff-only; reading it needs no extra scope beyond the operational
 * projection that carries it.
 */
export const canWriteStaffNote = (p: Principal | undefined): boolean =>
  canManageAccommodation(p) || canManageRooms(p) || canManageArrivals(p);

/**
 * `GET /audit-log` — requireScopes("read:audit")
 * (backend/src/http/routes/audit-routes.ts). Gates the admin console's
 * Дневник на действията page.
 */
export const canReadAudit = (p: Principal | undefined): boolean =>
  has(p, "read:audit");

/**
 * `GET /events/:eventId/participants` and `PATCH /registrations/:id` —
 * requireScopes("manage:registrations") (backend/src/http/routes/
 * registration-routes.ts). Gates the ДЕЙСТВИЯ column's Детайли/Редактирай
 * buttons on the four row screens. Only the Organizer / Admin role holds this
 * scope (backend/docs/logto-setup.md) — the hotel, bus and arrivals desk roles
 * do NOT — so gate on the endpoint's own scope rather than
 * `canSeeAccommodation` (the module's nav-visibility scope): for those desks
 * the buttons render disabled instead of live-and-403ing.
 */
export const canManageRegistrations = (p: Principal | undefined): boolean =>
  has(p, "manage:registrations");
