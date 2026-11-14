import type { AuditModule } from "../../core";

/**
 * The catalog of audited writes: for every `METHOD route` the audit
 * middleware can record, the backoffice module it belongs to and what the
 * entry changed. The one place both are decided — the history's Module filter
 * and column, and its Object column, are derived from it. A test checks that
 * every mutating route is listed, so a new route can't be forgotten.
 */

/** What kind of row an entry's object is (decides how it is looked up and named). */
export type AuditObjectKind =
  | "participant"
  | "school"
  | "hotel"
  | "eventHotel"
  | "room"
  | "bus"
  | "travelGroup"
  | "placementRun"
  | "category"
  | "subcategory"
  | "eventType"
  | "event"
  | "phase"
  | "criterion"
  | "jury"
  | "participantGroup"
  | "transportOption"
  /** A Logto account, shown by its display name. */
  | "account"
  /** A Schedule entry, shown by its day, start time and title. */
  | "scheduleEntry"
  /** A day of the Schedule (`YYYY-MM-DD`), shown as a date; nothing to look up. */
  | "scheduleDay"
  | "workDeclaration"
  /** A signing of a Work declaration, shown by the person and the declaration. */
  | "workDeclarationSignature";

/**
 * Where an entry's object is named: by a path parameter, by an id in the
 * request body (a create that names an existing row; a list of ids names them
 * all; `field` takes the id from each item of a list), or by a name typed into
 * the body (a create — the row's id isn't in the entry; several fields are
 * joined with spaces).
 */
export type AuditObjectSpec =
  | { kind: AuditObjectKind; param: string }
  | { kind: AuditObjectKind; bodyId: string }
  | { kind: AuditObjectKind; bodyIds: string; field?: string }
  /** `separator` joins the fields (default: a space). */
  | { bodyName: string[]; separator?: string };

/**
 * A write whose body lists several things worth reading one per line in the
 * history, resolved to names: jury assignments (who → category · subcategory ·
 * phase), the jurors added from a CSV (new and existing accounts), or a
 * category turned in at once (its age group and how many were turned in).
 */
export type AuditDetailsKind = "juryAssignments" | "jurorImport" | "categoryTurnIn";

interface AuditAction {
  module: AuditModule;
  /** Absent: the write changes no single object (an import, an export, …). */
  object?: AuditObjectSpec;
  details?: AuditDetailsKind;
}

const param = (kind: AuditObjectKind, name: string): AuditObjectSpec => ({
  kind,
  param: name,
});
const bodyId = (kind: AuditObjectKind, name: string): AuditObjectSpec => ({
  kind,
  bodyId: name,
});
const bodyIds = (
  kind: AuditObjectKind,
  name: string,
  field?: string,
): AuditObjectSpec => ({ kind, bodyIds: name, ...(field && { field }) });
const bodyName = (...names: string[]): AuditObjectSpec => ({ bodyName: names });

const participant = param("participant", "registrationId");
const registration = param("participant", "id");
const scheduleEntry = param("scheduleEntry", "entryId");

/**
 * Routes that no longer exist but are kept in the catalog, so the history's
 * past entries keep their module and object.
 */
export const RETIRED_AUDIT_ROUTES: ReadonlySet<string> = new Set([
  // A juror's turn-in from the scoring board; jurors no longer mark turn-in.
  "POST /registrations/:registrationId/scoring/turn-in",
  // The participant export page; the expanded participant table exports now.
  "POST /events/:eventId/export/participants",
]);

export const AUDIT_ACTIONS: Record<string, AuditAction> = {
  // --- System ---
  "POST /schools": { module: "system", object: bodyName("fullName") },
  // „Потребители с роли“: only the names of a new account's body are kept.
  "POST /accounts": {
    module: "system",
    object: bodyName("givenName", "familyName"),
  },
  // The new names are in the body.
  "PATCH /accounts/:subject/names": {
    module: "system",
    object: param("account", "subject"),
  },
  // The roles given and taken are in the body.
  "PATCH /accounts/:subject/roles": {
    module: "system",
    object: param("account", "subject"),
  },
  "PATCH /schools/:id": { module: "system", object: param("school", "id") },
  "POST /event-types": { module: "system", object: bodyName("name") },
  "PATCH /event-types/:id": {
    module: "system",
    object: param("eventType", "id"),
  },
  "DELETE /event-types/:id": {
    module: "system",
    object: param("eventType", "id"),
  },
  "POST /event-types/:typeId/categories": {
    module: "system",
    object: bodyName("name"),
  },
  "POST /hotels": { module: "system", object: bodyName("name") },
  "PATCH /hotels/:hotelId": {
    module: "system",
    object: param("hotel", "hotelId"),
  },
  "POST /work-declarations": { module: "system", object: bodyName("name") },
  "PATCH /work-declarations/:id": {
    module: "system",
    object: param("workDeclaration", "id"),
  },
  "DELETE /work-declarations/:id": {
    module: "system",
    object: param("workDeclaration", "id"),
  },
  // Who signed is the object; the declaration and the date are in the body.
  "POST /work-declaration-signatures": {
    module: "system",
    object: bodyId("account", "subject"),
  },
  "PATCH /work-declaration-signatures/:id": {
    module: "system",
    object: param("workDeclarationSignature", "id"),
  },
  "DELETE /work-declaration-signatures/:id": {
    module: "system",
    object: param("workDeclarationSignature", "id"),
  },

  // --- Events ---
  "POST /events": { module: "events", object: bodyName("name") },
  "PATCH /events/:id": { module: "events", object: param("event", "id") },
  "DELETE /events/:id": { module: "events", object: param("event", "id") },
  // The Event team: who was added is in the body; who was removed is the object.
  "POST /events/:eventId/team": {
    module: "events",
    object: bodyIds("account", "subjects"),
  },
  // Only the names of its body are kept (see the audit middleware).
  "POST /events/:eventId/team/accounts": {
    module: "events",
    object: bodyName("givenName", "familyName"),
  },
  "DELETE /events/:eventId/team/:subject": {
    module: "events",
    object: param("account", "subject"),
  },
  // The roles given and taken are in the body.
  "PATCH /events/:eventId/team/:subject/roles": {
    module: "events",
    object: param("account", "subject"),
  },
  "POST /events/:eventId/categories": {
    module: "events",
    object: bodyName("name"),
  },
  "PATCH /categories/:id": { module: "events", object: param("category", "id") },
  "PUT /categories/:id/labels": {
    module: "events",
    object: param("category", "id"),
  },
  "DELETE /categories/:id": {
    module: "events",
    object: param("category", "id"),
  },
  "POST /categories/:categoryId/subcategories": {
    module: "events",
    object: bodyName("name"),
  },
  "PATCH /subcategories/:id": {
    module: "events",
    object: param("subcategory", "id"),
  },
  "DELETE /subcategories/:id": {
    module: "events",
    object: param("subcategory", "id"),
  },
  "POST /events/:eventId/transport-options": {
    module: "events",
    object: bodyName("label"),
  },
  "PATCH /events/:eventId/transport-options/:groupId": {
    module: "events",
    object: param("transportOption", "groupId"),
  },
  "DELETE /events/:eventId/transport-options/:groupId": {
    module: "events",
    object: param("transportOption", "groupId"),
  },
  "POST /events/:eventId/registrations": { module: "self_service" },
  "PATCH /registrations/:id": { module: "events", object: registration },
  "PATCH /registrations/:id/status": { module: "events", object: registration },
  "POST /registrations/:id/cancel": { module: "events", object: registration },
  "POST /events/:eventId/participants": { module: "accommodation" },
  "POST /events/:eventId/participants/lookup": { module: "accommodation" },
  "PATCH /registrations/:id/profile": {
    module: "events",
    object: registration,
  },
  "POST /events/:eventId/export/participants": { module: "events" },
  "POST /events/:eventId/export/participant-table": { module: "events" },
  "POST /events/:eventId/protocols": { module: "scoring" },

  // --- Participant self-service ---
  "PATCH /events/:eventId/registrations/me": { module: "self_service" },
  "POST /events/:eventId/registrations/me/cancel": { module: "self_service" },
  "PATCH /me/profile": { module: "self_service" },
  "PUT /me/teacher-subject": { module: "self_service" },

  // --- Accommodation ---
  "POST /events/:eventId/hotels": {
    module: "accommodation",
    object: bodyId("hotel", "hotelId"),
  },
  "PATCH /events/:eventId/hotels/:eventHotelId": {
    module: "accommodation",
    object: param("eventHotel", "eventHotelId"),
  },
  "DELETE /events/:eventId/hotels/:eventHotelId": {
    module: "accommodation",
    object: param("eventHotel", "eventHotelId"),
  },
  "POST /events/:eventId/hotels/copy-from/:sourceEventId": {
    module: "accommodation",
    object: param("event", "sourceEventId"),
  },
  "POST /events/:eventId/hotels/:eventHotelId/rooms": {
    module: "accommodation",
    object: bodyName("label"),
  },
  "PATCH /rooms/:roomId": {
    module: "accommodation",
    object: param("room", "roomId"),
  },
  "DELETE /rooms/:roomId": {
    module: "accommodation",
    object: param("room", "roomId"),
  },
  "PUT /rooms/:roomId/occupants": {
    module: "accommodation",
    object: param("room", "roomId"),
  },
  "POST /events/:eventId/participants/:registrationId/arrival": {
    module: "accommodation",
    object: participant,
  },
  "POST /events/:eventId/participants/:registrationId/substitute": {
    module: "accommodation",
    object: participant,
  },
  "POST /events/:eventId/substitution/lookup": { module: "accommodation" },
  "PUT /events/:eventId/participants/:registrationId/completion": {
    module: "accommodation",
    object: participant,
  },
  "POST /events/:eventId/participants/:registrationId/badge": {
    module: "accommodation",
    object: participant,
  },
  "PATCH /events/:eventId/participants/:registrationId/attendance-intent": {
    module: "accommodation",
    object: participant,
  },
  "PATCH /events/:eventId/participants/:registrationId/call-status": {
    module: "accommodation",
    object: participant,
  },
  "PATCH /events/:eventId/participants/:registrationId/note": {
    module: "accommodation",
    object: participant,
  },
  "PATCH /events/:eventId/participants/:registrationId/payment": {
    module: "accommodation",
    object: participant,
  },
  "PATCH /events/:eventId/participants/:registrationId/travel-group": {
    module: "accommodation",
    object: participant,
  },
  "POST /events/:eventId/travel-groups/:travelGroupId/split": {
    module: "accommodation",
    object: param("travelGroup", "travelGroupId"),
  },
  "PATCH /events/:eventId/travel-groups/:travelGroupId/note": {
    module: "accommodation",
    object: param("travelGroup", "travelGroupId"),
  },
  "POST /events/:eventId/accommodation/placement-preview": {
    module: "accommodation",
  },
  "POST /events/:eventId/accommodation/placement-runs": {
    module: "accommodation",
  },
  "POST /events/:eventId/accommodation/placement-runs/:runId/commit": {
    module: "accommodation",
    object: param("placementRun", "runId"),
  },
  "POST /events/:eventId/accommodation/placement-runs/:runId/discard": {
    module: "accommodation",
    object: param("placementRun", "runId"),
  },
  "PATCH /events/:eventId/accommodation/placements/:travelGroupId": {
    module: "accommodation",
    object: param("travelGroup", "travelGroupId"),
  },
  "DELETE /events/:eventId/accommodation/placements/:travelGroupId": {
    module: "accommodation",
    object: param("travelGroup", "travelGroupId"),
  },

  // --- Logistics ---
  "POST /events/:eventId/buses": { module: "logistics", object: bodyName("name") },
  "PATCH /events/:eventId/buses/:busId": {
    module: "logistics",
    object: param("bus", "busId"),
  },
  "DELETE /events/:eventId/buses/:busId": {
    module: "logistics",
    object: param("bus", "busId"),
  },
  "PUT /events/:eventId/buses/:busId/escorts": {
    module: "logistics",
    object: param("bus", "busId"),
  },
  "PATCH /events/:eventId/participants/:registrationId/bus": {
    module: "logistics",
    object: participant,
  },
  "PATCH /events/:eventId/bus-assignments": {
    module: "logistics",
    object: bodyIds("participant", "registrationIds"),
  },
  "POST /events/:eventId/participants/:registrationId/boarding": {
    module: "logistics",
    object: participant,
  },
  "POST /events/:eventId/boarding/not-boarded": {
    module: "logistics",
    object: bodyIds("participant", "registrationIds"),
  },
  "PATCH /events/:eventId/participants/:registrationId/logistics-call-status": {
    module: "logistics",
    object: participant,
  },
  "POST /events/:eventId/participants/:registrationId/not-coming": {
    module: "logistics",
    object: participant,
  },

  // --- Scoring ---
  "POST /events/:eventId/phases": { module: "scoring", object: bodyName("name") },
  "PATCH /phases/:id": { module: "scoring", object: param("phase", "id") },
  "DELETE /phases/:id": { module: "scoring", object: param("phase", "id") },
  "POST /events/:eventId/criteria": {
    module: "scoring",
    object: bodyName("name"),
  },
  "PATCH /criteria/:id": { module: "scoring", object: param("criterion", "id") },
  "DELETE /criteria/:id": { module: "scoring", object: param("criterion", "id") },
  "PUT /events/:eventId/categories/:categoryId/criteria": {
    module: "scoring",
    object: param("category", "categoryId"),
  },
  "PUT /events/:eventId/categories/:categoryId/grouping": {
    module: "scoring",
    object: param("category", "categoryId"),
  },
  "PUT /events/:eventId/current-phase": {
    module: "scoring",
    object: param("event", "eventId"),
  },
  "PUT /events/:eventId/scoring-config": {
    module: "scoring",
    object: bodyId("category", "categoryId"),
  },
  "POST /events/:eventId/scoring/copy-from/:sourceEventId": {
    module: "scoring",
    object: param("event", "sourceEventId"),
  },
  // A read-only check of the rows (not recorded, see the audit middleware).
  "POST /judges/import/preview": { module: "scoring" },
  // Only the new accounts' names and the existing ids are kept; the object
  // is everyone added, named from the details.
  "POST /judges/import": { module: "scoring", details: "jurorImport" },
  "POST /judges": {
    module: "scoring",
    object: bodyName("givenName", "familyName"),
  },
  "POST /events/:eventId/jury/assignments": {
    module: "scoring",
    object: bodyIds("account", "assignments", "jurySubject"),
    details: "juryAssignments",
  },
  "DELETE /jury/:id": { module: "scoring", object: param("jury", "id") },
  "POST /events/:eventId/categories/:categoryId/participant-groups": {
    module: "scoring",
    object: bodyName("name"),
  },
  "DELETE /participant-groups/:id": {
    module: "scoring",
    object: param("participantGroup", "id"),
  },
  "PATCH /registrations/:registrationId/participant-group": {
    module: "scoring",
    object: participant,
  },
  "POST /registrations/:registrationId/scores": {
    module: "scoring",
    object: participant,
  },
  "POST /registrations/:registrationId/scores/finish": {
    module: "scoring",
    object: participant,
  },
  "PUT /registrations/:registrationId/my-scores": {
    module: "scoring",
    object: participant,
  },
  "PUT /registrations/:registrationId/scores/jurors/:jurySubject": {
    module: "scoring",
    object: participant,
  },
  "POST /registrations/:registrationId/scoring/turn-in": {
    module: "scoring",
    object: participant,
  },
  "PATCH /registrations/:id/turn-in": { module: "scoring", object: registration },
  // A whole category (or age group) turned in at once: its names and how many
  // were confirmed are in the body.
  "POST /events/:eventId/categories/:categoryId/turn-in": {
    module: "scoring",
    object: { bodyName: ["categoryName", "subcategoryName"], separator: " · " },
    details: "categoryTurnIn",
  },
  "PATCH /registrations/:id/certificate": { module: "scoring", object: registration },
  // An additional participation of a person; its category is in the body, or,
  // for a removal, in the participation id.
  "POST /events/:eventId/participants/:registrationId/participations": {
    module: "scoring",
    object: participant,
  },
  "DELETE /events/:eventId/participants/:registrationId/participations/:participationId": {
    module: "scoring",
    object: participant,
  },
  "POST /events/:eventId/scores/import": { module: "scoring" },
  // A read-only check of the file (not recorded, see the audit middleware).
  "POST /events/:eventId/scores/import/preview": { module: "scoring" },
  "POST /events/:eventId/scores/ingest": { module: "scoring" },

  // --- Schedule ---
  "PATCH /events/:eventId/schedule": { module: "schedule" },
  "POST /events/:eventId/schedule/entries": {
    module: "schedule",
    object: bodyName("title"),
  },
  "PATCH /events/:eventId/schedule/entries/:entryId": {
    module: "schedule",
    object: scheduleEntry,
  },
  "POST /events/:eventId/schedule/entries/:entryId/move": {
    module: "schedule",
    object: scheduleEntry,
  },
  "POST /events/:eventId/schedule/entries/:entryId/hidden": {
    module: "schedule",
    object: scheduleEntry,
  },
  "POST /events/:eventId/schedule/days/:date/hidden": {
    module: "schedule",
    object: param("scheduleDay", "date"),
  },
  "DELETE /events/:eventId/schedule/entries/:entryId": {
    module: "schedule",
    object: scheduleEntry,
  },
  "POST /events/:eventId/schedule/entries/:entryId/restore": {
    module: "schedule",
    object: scheduleEntry,
  },
  // The entry is gone once purged, so there is nothing to name.
  "DELETE /events/:eventId/schedule/entries/:entryId/purge": {
    module: "schedule",
  },
  "POST /events/:eventId/schedule/locations": {
    module: "schedule",
    object: bodyName("name"),
  },
  "PATCH /events/:eventId/schedule/locations/:locationId": {
    module: "schedule",
  },
  "DELETE /events/:eventId/schedule/locations/:locationId": {
    module: "schedule",
  },
  "POST /events/:eventId/schedule/copy": { module: "schedule" },
};

/** The module an entry's write belongs to; null for a route no longer in the catalog. */
export function auditModuleOf(method: string, route: string): AuditModule | null {
  return AUDIT_ACTIONS[`${method} ${route}`]?.module ?? null;
}

/** Every `METHOD route` key that belongs to the module (the history's Module filter). */
export function auditActionsOfModule(module: AuditModule): string[] {
  return Object.entries(AUDIT_ACTIONS)
    .filter(([, action]) => action.module === module)
    .map(([key]) => key);
}

export function auditDetailsKindOf(
  method: string,
  route: string,
): AuditDetailsKind | null {
  return AUDIT_ACTIONS[`${method} ${route}`]?.details ?? null;
}

export function auditObjectSpecOf(
  method: string,
  route: string,
): AuditObjectSpec | null {
  return AUDIT_ACTIONS[`${method} ${route}`]?.object ?? null;
}
