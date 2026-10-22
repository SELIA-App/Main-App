import type { Principal } from "@/core/entities";
import type { PaymentField } from "@/core/entities/accommodation";

const has = (p: Principal | undefined, permission: string): boolean =>
  p?.scopes.includes(permission) ?? false;

/** `accommodation:admin`: inventory, travel groups, placement runs. */
export const canManageAccommodation = (p: Principal | undefined): boolean =>
  has(p, "accommodation:admin");

/**
 * Reception: rooms and who sleeps in them. Room writes
 * (`POST …/rooms`, `PATCH/DELETE /rooms/:id`, `PUT /rooms/:id/occupants`) are
 * `accommodation:rooms` or `accommodation:admin`.
 */
export const canManageRooms = (p: Principal | undefined): boolean =>
  has(p, "accommodation:rooms") || canManageAccommodation(p);

/** `logistics:admin`: coaches and who sits in which. */
export const canManageBuses = (p: Principal | undefined): boolean =>
  has(p, "logistics:admin");

/** Bus escorts and the logistics admin mark who boarded (`POST …/boarding`). */
export const canManageBoarding = (p: Principal | undefined): boolean =>
  has(p, "logistics:boarding") || canManageBuses(p);

/** The Registry and the accommodation admin record arrivals and badges. */
export const canManageArrivals = (p: Principal | undefined): boolean =>
  has(p, "accommodation:arrivals") || canManageAccommodation(p);

/** The three accommodation desks: `accommodation:admin|rooms|arrivals`. */
const isAccommodationDesk = (p: Principal | undefined): boolean =>
  canManageRooms(p) || canManageArrivals(p);

/** Any accommodation or logistics permission may enter the module. */
export const canSeeAccommodation = (p: Principal | undefined): boolean =>
  isAccommodationDesk(p) || canManageBoarding(p);

/**
 * One field of `PATCH …/participants/:registrationId/payment`, which checks
 * each field on its own (backend `PAYMENT_FIELD_PERMISSIONS`): accommodation
 * and transport paid in advance are the desks', transport paid on the bus is
 * logistics'. Gate each dropdown on its field, not on the page's own
 * nav-visibility check, so a bookmarked URL renders the control disabled
 * instead of live-and-403ing.
 */
export const canWritePayment = (
  p: Principal | undefined,
  field: PaymentField,
): boolean =>
  field === "transportOnBusStatus" ? canManageBoarding(p) : isAccommodationDesk(p);

/**
 * `PATCH …/participants/:registrationId/attendance-intent` — requireAnyScope(
 * "accommodation:admin", "accommodation:rooms", "accommodation:arrivals")
 * (backend/src/http/routes/accommodation-ops-routes.ts). A different set than
 * {@link canWritePayment} (no escorts) — the two controls must not share one
 * predicate.
 */
export const canWriteAttendanceIntent = (p: Principal | undefined): boolean =>
  isAccommodationDesk(p);

/**
 * `PATCH …/participants/:registrationId/call-status` — the same three desks
 * as {@link canWriteAttendanceIntent}, but kept as its own predicate so the two
 * controls can diverge if either endpoint's permission set ever does.
 */
export const canWriteCallStatus = (p: Principal | undefined): boolean =>
  isAccommodationDesk(p);

/**
 * `PATCH …/participants/:registrationId/note` — the three accommodation desks.
 * The note is staff-only; reading it needs no extra permission beyond the
 * operational projection that carries it.
 */
export const canWriteStaffNote = (p: Principal | undefined): boolean =>
  isAccommodationDesk(p);

/**
 * `GET /audit-log` — `system:admin`, or `events:admin` with an `eventId`
 * filter (backend/src/http/routes/audit-routes.ts). Gates the per-event
 * История page.
 */
export const canReadAudit = (p: Principal | undefined): boolean =>
  has(p, "system:admin") || has(p, "events:admin");

/**
 * `GET /events/:eventId/participants` and `PATCH /registrations/:id` —
 * requireScopes("events:admin") (backend/src/http/routes/
 * registration-routes.ts). Gates the ДЕЙСТВИЯ column's Детайли/Редактирай
 * buttons on the four row screens. The desks do not hold it, so gate on the
 * endpoint's own permission rather than `canSeeAccommodation` (the module's
 * nav-visibility check): for the desks the buttons render disabled instead of
 * live-and-403ing.
 */
export const canManageRegistrations = (p: Principal | undefined): boolean =>
  has(p, "events:admin");
