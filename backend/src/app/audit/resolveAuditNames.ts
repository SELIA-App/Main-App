import type {
  AuditEntry,
  Bus,
  Category,
  Criterion,
  Event,
  EventHotel,
  EventType,
  GenericRepository,
  Hotel,
  JuryAssignment,
  ParticipantDirectory,
  ParticipantGroup,
  Phase,
  PlacementRun,
  Registration,
  Room,
  ScheduleEntry,
  School,
  Subcategory,
  TransportOptionGroup,
  TravelGroup,
} from "../../core";
import { auditObjectSpecOf, type AuditObjectKind } from "./auditActions";
import { resolveActorNames } from "./resolveActorNames";

/** Batch reads by id; every repository already has them. */
type ById<T> = Pick<GenericRepository<T, never>, "getAll">;

export interface AuditNameDependencies {
  participantDirectory: ParticipantDirectory;
  eventRepository: ById<Event>;
  registrationRepository: ById<Registration>;
  schoolRepository: ById<School>;
  hotelRepository: ById<Hotel>;
  eventHotelRepository: ById<EventHotel>;
  roomRepository: ById<Room>;
  busRepository: ById<Bus>;
  travelGroupRepository: ById<TravelGroup>;
  placementRunRepository: ById<PlacementRun>;
  categoryRepository: ById<Category>;
  subcategoryRepository: ById<Subcategory>;
  eventTypeRepository: ById<EventType>;
  phaseRepository: ById<Phase>;
  criterionRepository: ById<Criterion>;
  juryAssignmentRepository: ById<JuryAssignment>;
  participantGroupRepository: ById<ParticipantGroup>;
  transportOptionGroupRepository: ById<TransportOptionGroup>;
  scheduleEntryRepository: ById<ScheduleEntry>;
}

/** Usually one id; a write that adds several rows at once names them all. */
type ObjectRef = { kind: AuditObjectKind; ids: string[] } | { text: string };

const asString = (value: unknown): string | undefined =>
  typeof value === "string" && value.trim() ? value.trim() : undefined;

/** What the entry changed, by id (to look up) or by the name typed into its body. */
function objectRefOf(entry: AuditEntry): ObjectRef | null {
  const spec = auditObjectSpecOf(entry.method, entry.route);
  const body =
    entry.body && typeof entry.body === "object"
      ? (entry.body as Record<string, unknown>)
      : {};
  // Routes with no single object of their own still name a participant when
  // the entry was tied to a registration.
  if (!spec) {
    return entry.registrationId
      ? { kind: "participant", ids: [entry.registrationId] }
      : null;
  }
  if ("bodyName" in spec) {
    const text = spec.bodyName
      .flatMap((field) => asString(body[field]) ?? [])
      .join(" ");
    return text ? { text } : null;
  }
  const listed = "bodyIds" in spec ? body[spec.bodyIds] : undefined;
  const ids =
    "param" in spec
      ? [entry.params[spec.param]]
      : "bodyIds" in spec
        ? (Array.isArray(listed) ? listed : []).map(asString)
        : [asString(body[spec.bodyId])];
  const present = ids.filter((id): id is string => !!id);
  return present.length > 0 ? { kind: spec.kind, ids: present } : null;
}

/** `2026-11-12` as `12.11.2026`; anything else as it is. */
function dayName(date: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  return match ? `${match[3]}.${match[2]}.${match[1]}` : date;
}

/** All rows of one repository with these ids — one query, however many entries. */
async function byId<T extends { id: string }>(
  repository: ById<T>,
  ids: Iterable<string | null | undefined>,
): Promise<Map<string, T>> {
  const unique = [...new Set([...ids].filter((id): id is string => !!id))];
  if (unique.length === 0) return new Map();
  const rows = await repository.getAll({
    constraints: [{ field: "id", operator: "in", value: unique }],
  });
  return new Map(rows.map((row) => [row.id, row]));
}

/**
 * Display names for a page of audit entries, resolved at read time (never
 * stored) in batches — one query per kind of row, not per entry:
 * the event of each entry, and the object each entry changed (a participant's
 * code and name, a school, a hotel, a room, …). A row that no longer exists
 * (the entry deleted it) has no name; neither does a write with no single
 * object.
 */
export async function resolveAuditNames(
  entries: AuditEntry[],
  dependencies: AuditNameDependencies,
): Promise<{
  eventNames: Map<string, string>;
  objectNames: Map<string, string | null>;
}> {
  const refs = new Map(entries.map((entry) => [entry.id, objectRefOf(entry)]));
  const idsOf = (kind: AuditObjectKind) =>
    [...refs.values()].flatMap((ref) =>
      ref && "kind" in ref && ref.kind === kind ? ref.ids : [],
    );

  const [rooms, directEventHotels, registrations, juries] = await Promise.all([
    byId(dependencies.roomRepository, idsOf("room")),
    byId(dependencies.eventHotelRepository, idsOf("eventHotel")),
    byId(dependencies.registrationRepository, idsOf("participant")),
    byId(dependencies.juryAssignmentRepository, idsOf("jury")),
  ]);
  const eventHotels = new Map([
    ...directEventHotels,
    ...(await byId(
      dependencies.eventHotelRepository,
      [...rooms.values()].map((room) => room.eventHotelId),
    )),
  ]);

  const [
    events,
    hotels,
    schools,
    buses,
    travelGroups,
    placementRuns,
    categories,
    subcategories,
    eventTypes,
    phases,
    criteria,
    participantGroups,
    transportOptions,
    scheduleEntries,
    accountNames,
  ] = await Promise.all([
    byId(dependencies.eventRepository, [
      ...entries.map((entry) => entry.eventId),
      ...idsOf("event"),
    ]),
    byId(dependencies.hotelRepository, [
      ...idsOf("hotel"),
      ...[...eventHotels.values()].map((eventHotel) => eventHotel.hotelId),
    ]),
    byId(dependencies.schoolRepository, idsOf("school")),
    byId(dependencies.busRepository, idsOf("bus")),
    byId(dependencies.travelGroupRepository, idsOf("travelGroup")),
    byId(dependencies.placementRunRepository, idsOf("placementRun")),
    byId(dependencies.categoryRepository, idsOf("category")),
    byId(dependencies.subcategoryRepository, idsOf("subcategory")),
    byId(dependencies.eventTypeRepository, idsOf("eventType")),
    byId(dependencies.phaseRepository, idsOf("phase")),
    byId(dependencies.criterionRepository, idsOf("criterion")),
    byId(dependencies.participantGroupRepository, idsOf("participantGroup")),
    byId(dependencies.transportOptionGroupRepository, idsOf("transportOption")),
    byId(dependencies.scheduleEntryRepository, idsOf("scheduleEntry")),
    resolveActorNames(
      [
        ...idsOf("account"),
        ...[...registrations.values()].map((row) => row.logtoSubject),
        ...[...juries.values()].map((row) => row.jurySubject),
      ],
      dependencies.participantDirectory,
    ),
  ]);

  const roomName = (room: Room) => {
    const eventHotel = eventHotels.get(room.eventHotelId);
    const hotel = eventHotel && hotels.get(eventHotel.hotelId);
    return hotel ? `${hotel.name} · ${room.label}` : room.label;
  };

  const nameOf: Record<AuditObjectKind, (id: string) => string | undefined> = {
    participant: (id) => {
      const row = registrations.get(id);
      if (!row) return undefined;
      const name = accountNames.get(row.logtoSubject);
      return name ? `${row.code} · ${name}` : row.code;
    },
    school: (id) => schools.get(id)?.fullName,
    hotel: (id) => hotels.get(id)?.name,
    eventHotel: (id) => {
      const eventHotel = eventHotels.get(id);
      return eventHotel && hotels.get(eventHotel.hotelId)?.name;
    },
    room: (id) => {
      const room = rooms.get(id);
      return room && roomName(room);
    },
    bus: (id) => buses.get(id)?.name,
    travelGroup: (id) => travelGroups.get(id)?.name,
    placementRun: (id) => {
      const run = placementRuns.get(id);
      return run && `Разпределение от ${run.createdAt.toISOString().slice(0, 10)}`;
    },
    category: (id) => categories.get(id)?.name,
    subcategory: (id) => subcategories.get(id)?.name,
    eventType: (id) => eventTypes.get(id)?.name,
    event: (id) => events.get(id)?.shortName,
    phase: (id) => phases.get(id)?.name,
    criterion: (id) => criteria.get(id)?.name,
    jury: (id) => {
      const jurySubject = juries.get(id)?.jurySubject;
      return jurySubject ? accountNames.get(jurySubject) ?? undefined : undefined;
    },
    participantGroup: (id) => participantGroups.get(id)?.name,
    transportOption: (id) => transportOptions.get(id)?.label,
    account: (id) => accountNames.get(id) ?? undefined,
    scheduleEntry: (id) => {
      const entry = scheduleEntries.get(id);
      if (!entry) return undefined;
      const start = entry.startTime?.slice(0, 5);
      return [dayName(entry.date), start, entry.title].filter(Boolean).join(" · ");
    },
    scheduleDay: dayName,
  };

  /** The names that still resolve, comma-separated; null when none does. */
  const namesOf = (kind: AuditObjectKind, ids: string[]) =>
    ids.flatMap((id) => nameOf[kind](id) ?? []).join(", ") || null;

  return {
    eventNames: new Map([...events].map(([id, event]) => [id, event.shortName])),
    objectNames: new Map(
      [...refs].map(([entryId, ref]) => [
        entryId,
        !ref ? null : "text" in ref ? ref.text : namesOf(ref.kind, ref.ids),
      ]),
    ),
  };
}
