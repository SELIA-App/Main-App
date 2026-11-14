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
  WorkDeclaration,
  WorkDeclarationSignature,
} from "../../core";
import {
  auditDetailsKindOf,
  auditObjectSpecOf,
  type AuditObjectKind,
} from "./auditActions";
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
  workDeclarationRepository: ById<WorkDeclaration>;
  workDeclarationSignatureRepository: ById<WorkDeclarationSignature>;
}

/** Usually one id; a write that adds several rows at once names them all. */
type ObjectRef = { kind: AuditObjectKind; ids: string[] } | { text: string };

const asString = (value: unknown): string | undefined =>
  typeof value === "string" && value.trim() ? value.trim() : undefined;

const bodyOf = (entry: AuditEntry): Record<string, unknown> =>
  entry.body && typeof entry.body === "object"
    ? (entry.body as Record<string, unknown>)
    : {};

const listOf = (value: unknown): Record<string, unknown>[] =>
  Array.isArray(value)
    ? value.filter((item): item is Record<string, unknown> => !!item && typeof item === "object")
    : [];

/** What the entry changed, by id (to look up) or by the name typed into its body. */
function objectRefOf(entry: AuditEntry): ObjectRef | null {
  const spec = auditObjectSpecOf(entry.method, entry.route);
  const body = bodyOf(entry);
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
      .join(spec.separator ?? " ");
    return text ? { text } : null;
  }
  const listed = "bodyIds" in spec ? body[spec.bodyIds] : undefined;
  const ids =
    "param" in spec
      ? [entry.params[spec.param]]
      : "bodyIds" in spec
        ? spec.field
          ? listOf(listed).map((item) => asString(item[spec.field!]))
          : (Array.isArray(listed) ? listed : []).map(asString)
        : [asString(body[spec.bodyId])];
  const present = [...new Set(ids.filter((id): id is string => !!id))];
  return present.length > 0 ? { kind: spec.kind, ids: present } : null;
}

/** The lines of an entry whose body lists several things (see `AuditDetailsKind`). */
type DetailsRef =
  | {
      kind: "juryAssignments";
      assignments: {
        jurySubject?: string;
        categoryId?: string;
        subcategoryId?: string;
        phaseId?: string;
      }[];
    }
  | { kind: "jurorImport"; created: string[]; existing: string[] }
  | { kind: "categoryTurnIn"; subcategoryName?: string; count?: number };

function detailsRefOf(entry: AuditEntry): DetailsRef | null {
  const body = bodyOf(entry);
  switch (auditDetailsKindOf(entry.method, entry.route)) {
    case "juryAssignments":
      return {
        kind: "juryAssignments",
        assignments: listOf(body.assignments).map((item) => ({
          jurySubject: asString(item.jurySubject),
          categoryId: asString(item.categoryId),
          subcategoryId: asString(item.subcategoryId),
          phaseId: asString(item.phaseId),
        })),
      };
    case "jurorImport":
      return {
        kind: "jurorImport",
        created: listOf(body.create).flatMap(
          (item) =>
            [asString(item.givenName), asString(item.familyName)]
              .filter(Boolean)
              .join(" ") || [],
        ),
        existing: (Array.isArray(body.existing) ? body.existing : []).flatMap(
          (id) => asString(id) ?? [],
        ),
      };
    case "categoryTurnIn":
      return {
        kind: "categoryTurnIn",
        subcategoryName: asString(body.subcategoryName),
        count: typeof body.count === "number" ? body.count : undefined,
      };
    default:
      return null;
  }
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
  /** The same names one by one (several when a write changed several things). */
  objects: Map<string, string[]>;
  /** One line per thing an entry's body lists; only for the writes that have them. */
  objectDetails: Map<string, string[]>;
}> {
  const refs = new Map(entries.map((entry) => [entry.id, objectRefOf(entry)]));
  const details = new Map(
    entries.flatMap((entry) => {
      const ref = detailsRefOf(entry);
      return ref ? [[entry.id, ref] as const] : [];
    }),
  );
  const assignmentsInDetails = [...details.values()].flatMap((ref) =>
    ref.kind === "juryAssignments" ? ref.assignments : [],
  );
  const accountsInDetails = [...details.values()].flatMap((ref) =>
    ref.kind === "juryAssignments"
      ? ref.assignments.map((a) => a.jurySubject)
      : ref.kind === "jurorImport"
        ? ref.existing
        : [],
  );
  const idsOf = (kind: AuditObjectKind) =>
    [...refs.values()].flatMap((ref) =>
      ref && "kind" in ref && ref.kind === kind ? ref.ids : [],
    );

  const [rooms, directEventHotels, registrations, juries, signatures] =
    await Promise.all([
      byId(dependencies.roomRepository, idsOf("room")),
      byId(dependencies.eventHotelRepository, idsOf("eventHotel")),
      byId(dependencies.registrationRepository, idsOf("participant")),
      byId(dependencies.juryAssignmentRepository, idsOf("jury")),
      byId(
        dependencies.workDeclarationSignatureRepository,
        idsOf("workDeclarationSignature"),
      ),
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
    workDeclarations,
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
    byId(dependencies.categoryRepository, [
      ...idsOf("category"),
      ...assignmentsInDetails.map((a) => a.categoryId),
    ]),
    byId(dependencies.subcategoryRepository, [
      ...idsOf("subcategory"),
      ...assignmentsInDetails.map((a) => a.subcategoryId),
    ]),
    byId(dependencies.eventTypeRepository, idsOf("eventType")),
    byId(dependencies.phaseRepository, [
      ...idsOf("phase"),
      ...assignmentsInDetails.map((a) => a.phaseId),
    ]),
    byId(dependencies.criterionRepository, idsOf("criterion")),
    byId(dependencies.participantGroupRepository, idsOf("participantGroup")),
    byId(dependencies.transportOptionGroupRepository, idsOf("transportOption")),
    byId(dependencies.scheduleEntryRepository, idsOf("scheduleEntry")),
    byId(dependencies.workDeclarationRepository, [
      ...idsOf("workDeclaration"),
      ...[...signatures.values()].map((row) => row.declarationId),
    ]),
    resolveActorNames(
      [
        ...idsOf("account"),
        ...[...signatures.values()].map((row) => row.subject),
        ...accountsInDetails.filter((id): id is string => !!id),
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
    workDeclaration: (id) => workDeclarations.get(id)?.name,
    workDeclarationSignature: (id) => {
      const signature = signatures.get(id);
      if (!signature) return undefined;
      return [
        accountNames.get(signature.subject) ?? signature.subject,
        workDeclarations.get(signature.declarationId)?.name,
      ]
        .filter(Boolean)
        .join(" · ");
    },
  };

  /** The names that still resolve. */
  const namesOf = (kind: AuditObjectKind, ids: string[]) =>
    ids.flatMap((id) => nameOf[kind](id) ?? []);

  const accountName = (id: string) => accountNames.get(id) ?? id;
  const linesOf = (ref: DetailsRef): string[] =>
    ref.kind === "categoryTurnIn"
      ? [
          ref.subcategoryName ?? "Всички възрастови групи",
          `Отбелязани като предадени: ${ref.count ?? "—"}`,
        ]
      : ref.kind === "juryAssignments"
      ? ref.assignments.map((a) =>
          [
            `${a.jurySubject ? accountName(a.jurySubject) : "—"} → ${
              (a.categoryId && categories.get(a.categoryId)?.name) ?? "изтрита категория"
            }`,
            a.subcategoryId
              ? (subcategories.get(a.subcategoryId)?.name ?? "изтрита възрастова група")
              : "Всички възрастови групи",
            a.phaseId ? (phases.get(a.phaseId)?.name ?? "изтрит етап") : "Всички етапи",
          ].join(" · "),
        )
      : [
          ...ref.created.map((name) => `Нов профил: ${name}`),
          ...ref.existing.map((id) => `Съществуващ профил: ${accountName(id)}`),
        ];
  /** A juror import has no object spec: everyone it added is named. */
  const detailsNames = (ref: DetailsRef | undefined): string[] =>
    ref?.kind === "jurorImport"
      ? [...ref.created, ...ref.existing.map(accountName)]
      : [];
  const objects = new Map(
    [...refs].map(([entryId, ref]) => [
      entryId,
      !ref
        ? detailsNames(details.get(entryId))
        : "text" in ref
          ? [ref.text]
          : namesOf(ref.kind, ref.ids),
    ]),
  );

  return {
    eventNames: new Map([...events].map(([id, event]) => [id, event.shortName])),
    objectNames: new Map(
      [...objects].map(([entryId, names]) => [entryId, names.join(", ") || null]),
    ),
    objects,
    objectDetails: new Map(
      [...details].map(([entryId, ref]) => [entryId, linesOf(ref)]),
    ),
  };
}
