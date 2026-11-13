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
 * each field on its own (backend `PAYMENT_FIELD_PERMISSIONS`): accommodation is
 * the desks'; transport is the desks' (paid in advance) and logistics' (paid on
 * the bus). Gate each dropdown on its field, not on the page's own
 * nav-visibility check, so a bookmarked URL renders the control disabled
 * instead of live-and-403ing.
 */
export const canWritePayment = (
  p: Principal | undefined,
  field: PaymentField,
): boolean =>
  field === "transportStatus"
    ? isAccommodationDesk(p) || canManageBoarding(p)
    : isAccommodationDesk(p);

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

/** `PATCH …/travel-groups/:travelGroupId/note` — the same three desks. */
export const canWriteGroupNote = canWriteStaffNote;

/**
 * `GET /audit-log` — `system:admin`, or `events:admin` with an `eventId`
 * filter (backend/src/http/routes/audit-routes.ts). Gates the per-event
 * История page.
 */
export const canReadAudit = (p: Principal | undefined): boolean =>
  has(p, "system:admin") || has(p, "events:admin");

/**
 * `events:admin`: the events participant list's own controls (cancelled rows,
 * `attended`, the status via `PATCH /registrations/:id/status`).
 */
export const canManageRegistrations = (p: Principal | undefined): boolean =>
  has(p, "events:admin");

/**
 * `PATCH /registrations/:id` (form fields) and `PATCH /registrations/:id/profile`
 * — `events:admin` or any of the three accommodation desks. Gates the
 * Детайли/Редактирай buttons and the parent-details dialog on the desk screens.
 */
export const canEditRegistrations = (p: Principal | undefined): boolean =>
  canManageRegistrations(p) || isAccommodationDesk(p);

/**
 * The participant list's Accommodation field group — `events:admin` or any of
 * the three desks (backend `GROUP_PERMISSIONS`). Without it a row carries no
 * accommodation fields (e.g. the desks' call status), only their defaults.
 */
export const canReadAccommodationFields = (p: Principal | undefined): boolean =>
  canManageRegistrations(p) || isAccommodationDesk(p);

/**
 * `PATCH …/participants/:registrationId/logistics-call-status` and
 * `POST …/not-coming` — `logistics:admin`, or `logistics:boarding` for the
 * coach one escorts (the server checks the coach).
 */
export const canWriteLogisticsCallStatus = canManageBoarding;

/**
 * `POST /events/:eventId/participants` (and its account lookup) —
 * `events:admin`, `accommodation:admin` or reception, not the Registry desk,
 * which only substitutes: the "Добави участник" button.
 */
export const canAddParticipant = (p: Principal | undefined): boolean =>
  canManageRegistrations(p) || canManageRooms(p);

/** The Registry's CSV export: the accommodation admin only. */
export const canExportRegistry = canManageAccommodation;

/**
 * Marking a new participant arrived at once is only for
 * `accommodation:arrivals|admin` (403 otherwise); of those, only the admin
 * may add a participant at all.
 */
export const canMarkNewParticipantArrived = canManageArrivals;

/**
 * The `Хотели и групи` board's changes — moving a travel group to another hotel
 * (`PATCH …/accommodation/placements/:travelGroupId`), taking it out of its
 * hotel (`DELETE` there), splitting it (`POST …/travel-groups/:id/split`) and
 * moving one participant (`PATCH …/participants/:registrationId/travel-group`)
 * — are all `accommodation:rooms|admin`.
 */
export const canMoveTravelGroup = canManageRooms;

/**
 * `POST …/participants/:registrationId/substitute` and the completion
 * (`GET|PUT …/participants/:registrationId/completion`) — requireAnyScope(
 *   "logistics:boarding",
 *   "logistics:admin",
 *   "accommodation:arrivals",
 *   "accommodation:admin",
 *   "events:admin",
 * ).
 * Escorts (on their coach), logistics admin, registry arrivals desk, accommodation admin,
 * and events admin. Reception (`accommodation:rooms`) cannot substitute.
 */
export const canSubstituteParticipant = (p: Principal | undefined): boolean =>
  canManageBoarding(p) || canManageArrivals(p) || canManageRegistrations(p);

/**
 * A Substitution at the Registry (`at: "registry"`, ADR 0011): only those who
 * mark arrivals — `accommodation:arrivals|admin` or `events:admin`.
 */
export const canSubstituteAtRegistry = (p: Principal | undefined): boolean =>
  canManageArrivals(p) || canManageRegistrations(p);
