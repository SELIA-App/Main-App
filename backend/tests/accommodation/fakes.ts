import type {
  CertificateStatus,
  QueryConstraint,
  QueryOptions,
  Registration,
} from "../../src/core";
import { fakeParticipationRepository, withMainParticipation } from "../support/participations";
import { StudentToStudentSubstitutionStrategy } from "../../src/services/substitution/student-to-student-strategy";

/**
 * In-memory stand-ins for the accommodation repositories.
 *
 * The repo has no test database (every existing spec uses hand-written fakes),
 * so use-case behaviour is verified against these. They implement just enough of
 * the generic repository to be honest: `eq`/`in` constraints, id-keyed
 * get/update/delete, and the atomic upsert semantics the real adapter provides
 * (insert-or-merge on a named key, `undefined` fields left untouched).
 */

interface Row {
  id: string;
  [key: string]: unknown;
}

function matches(row: Row, constraints: QueryConstraint[] = []): boolean {
  return constraints.every((constraint) => {
    const value = row[constraint.field];
    if (constraint.operator === "eq") return value === constraint.value;
    if (constraint.operator === "like")
      return (
        typeof value === "string" &&
        value.startsWith(String(constraint.value).replace(/%$/, ""))
      );
    if (constraint.operator === "in") {
      return (constraint.value as unknown[]).includes(value);
    }
    throw new Error(`Fake repo does not implement "${constraint.operator}"`);
  });
}

export interface MemRepo<T extends Row> {
  rows: Map<string, T>;
  get(id: string): Promise<T | null>;
  findOne(constraints: QueryConstraint[]): Promise<T | null>;
  getAll(options?: QueryOptions): Promise<T[]>;
  create(data: Record<string, unknown>): Promise<T>;
  update(id: string, data: Record<string, unknown>): Promise<T | null>;
  delete(id: string): Promise<void>;
  /** Insert-or-merge on `key`, mirroring the adapter's `upsertMerge`. */
  upsertOn(key: string, data: Record<string, unknown>): Promise<T>;
}

export function memRepo<T extends Row>(
  seed: T[] = [],
  prefix = "id",
): MemRepo<T> {
  const rows = new Map<string, T>(seed.map((row) => [row.id, row]));
  let counter = 0;
  const nextId = () => `${prefix}-${(counter += 1)}`;

  const strip = (data: Record<string, unknown>): Record<string, unknown> =>
    Object.fromEntries(
      Object.entries(data).filter(([, value]) => value !== undefined),
    );

  return {
    rows,
    async get(id) {
      return rows.get(id) ?? null;
    },
    async findOne(constraints) {
      return (
        [...rows.values()].find((row) => matches(row, constraints)) ?? null
      );
    },
    async getAll(options) {
      return [...rows.values()].filter((row) =>
        matches(row, options?.constraints),
      );
    },
    async create(data) {
      const row = { id: nextId(), ...strip(data) } as T;
      rows.set(row.id, row);
      return row;
    },
    async update(id, data) {
      const current = rows.get(id);
      if (!current) return null;
      const next = { ...current, ...strip(data) } as T;
      rows.set(id, next);
      return next;
    },
    async delete(id) {
      rows.delete(id);
    },
    async upsertOn(key, data) {
      const cleaned = strip(data);
      const existing = [...rows.values()].find(
        (row) => row[key] === cleaned[key],
      );
      if (existing) {
        const next = { ...existing, ...cleaned } as T;
        rows.set(existing.id, next);
        return next;
      }
      const row = { id: nextId(), ...cleaned } as T;
      rows.set(row.id, row);
      return row;
    },
  };
}

/**
 * Every accommodation repository, in memory, wired the way the real host wires
 * them. Returned alongside the raw stores so a test can seed and inspect rows
 * directly.
 */
export function makeAccommodationDeps(
  seed: {
    registrations?: Row[];
    schools?: Row[];
    hotels?: Row[];
    eventHotels?: Row[];
    rooms?: Row[];
    buses?: Row[];
    travelGroups?: Row[];
    placements?: Row[];
    busAssignments?: Row[];
    roomAssignments?: Row[];
    logistics?: Row[];
    payments?: Row[];
    categories?: Row[];
    subcategories?: Row[];
    categoryLabels?: Row[];
    participants?: Row[];
    auditLogs?: Row[];
  } = {},
) {
  const registrations = memRepo(seed.registrations ?? [], "reg");
  const schools = memRepo(seed.schools ?? [], "school");
  const hotels = memRepo(seed.hotels ?? [], "hotel");
  const eventHotels = memRepo(seed.eventHotels ?? [], "eh");
  const rooms = memRepo(seed.rooms ?? [], "room");
  const buses = memRepo(seed.buses ?? [], "bus");
  const travelGroups = memRepo(seed.travelGroups ?? [], "tg");
  const overrides = memRepo<Row>([], "ovr");
  const placements = memRepo(seed.placements ?? [], "gp");
  const busAssignments = memRepo(seed.busAssignments ?? [], "ba");
  const roomAssignments = memRepo(seed.roomAssignments ?? [], "ra");
  const runs = memRepo<Row>([], "run");
  const logistics = memRepo(seed.logistics ?? [], "log");
  const payments = memRepo(seed.payments ?? [], "pay");
  const categories = memRepo(seed.categories ?? [], "cat");
  const subcategories = memRepo(seed.subcategories ?? [], "subcat");
  const categoryLabels = memRepo(seed.categoryLabels ?? [], "label");
  const participants = memRepo(seed.participants ?? [], "part");
  const auditLogs = memRepo(seed.auditLogs ?? [], "audit");

  const byField =
    <T extends Row>(repo: MemRepo<T>, field: string) =>
    async (value: string) =>
      repo.findOne([{ field, operator: "eq", value }]);
  const listBy =
    <T extends Row>(repo: MemRepo<T>, field: string) =>
    async (value: string) =>
      repo.getAll({ constraints: [{ field, operator: "eq", value }] });
  const listIn =
    <T extends Row>(repo: MemRepo<T>, field: string) =>
    async (values: string[]) =>
      values.length === 0
        ? []
        : repo.getAll({
            constraints: [{ field, operator: "in", value: values }],
          });
  const deleteIn =
    <T extends Row>(repo: MemRepo<T>, field: string) =>
    async (values: string[]) => {
      for (const row of await listIn(repo, field)(values)) {
        await repo.delete(row.id);
      }
    };

  const stores = {
    registrations,
    schools,
    hotels,
    eventHotels,
    rooms,
    buses,
    travelGroups,
    overrides,
    placements,
    busAssignments,
    roomAssignments,
    runs,
    logistics,
    payments,
    participants,
    auditLogs,
  };

  const dependencies = {
    registrationRepository: {
      ...registrations,
      // Like the real one: the registration starts with its main participation.
      create: async (data: Record<string, unknown>) => {
        const { mainParticipation, ...fields } = data as {
          mainParticipation?: {
            categoryId?: string | null;
            subcategoryId?: string | null;
            categoryLabelId?: string | null;
          };
        } & Record<string, unknown>;
        if (fields.participations) return registrations.create(fields);
        const id = `reg-${registrations.rows.size + 1}-${Math.random().toString(36).slice(2, 8)}`;
        const flat = withMainParticipation({
          id,
          ...fields,
          categoryId: mainParticipation?.categoryId ?? null,
          subcategoryId: mainParticipation?.subcategoryId ?? null,
          categoryLabelId: mainParticipation?.categoryLabelId ?? null,
        });
        return registrations.create(flat);
      },
      listByEvent: listBy(registrations, "eventId"),
      findBySubjectAndEvent: async (logtoSubject: string, eventId: string) =>
        registrations.findOne([
          { field: "eventId", operator: "eq", value: eventId },
          { field: "logtoSubject", operator: "eq", value: logtoSubject },
          {
            field: "status",
            operator: "in",
            value: ["confirmed", "waitlisted"],
          },
        ]),
      findAdminCancelledBySubjectAndEvent: async (
        logtoSubject: string,
        eventId: string,
      ) =>
        registrations.findOne([
          { field: "eventId", operator: "eq", value: eventId },
          { field: "logtoSubject", operator: "eq", value: logtoSubject },
          {
            field: "status",
            operator: "eq",
            value: "cancelled_by_admin",
          },
        ]),
      cancelWithSubstitutionMetadata: async (
        id: string,
        data: {
          cancellationReason: string;
          cancelledAt: Date;
          cancelledBySubject: string;
        },
      ) => {
        return registrations.update(id, {
          status: "cancelled_by_admin",
          cancellationReason: data.cancellationReason,
          cancelledAt: data.cancelledAt,
          cancelledBySubject: data.cancelledBySubject,
        });
      },
    },
    schoolRepository: schools,
    hotelRepository: { ...hotels, listAll: () => hotels.getAll() },
    eventHotelRepository: {
      ...eventHotels,
      listByEvent: listBy(eventHotels, "eventId"),
    },
    roomRepository: {
      ...rooms,
      listByEventHotel: listBy(rooms, "eventHotelId"),
      listByEventHotels: listIn(rooms, "eventHotelId"),
    },
    roomAssignmentRepository: {
      ...roomAssignments,
      listByRooms: listIn(roomAssignments, "roomId"),
      listByRegistrations: listIn(roomAssignments, "registrationId"),
      findByRegistration: byField(roomAssignments, "registrationId"),
      deleteByRegistrations: deleteIn(roomAssignments, "registrationId"),
      assign: (input: Record<string, unknown>) =>
        roomAssignments.upsertOn("registrationId", input),
    },
    travelGroupRepository: {
      ...travelGroups,
      listByEvent: listBy(travelGroups, "eventId"),
      findByEventAndSchool: async (eventId: string, schoolId: string) =>
        travelGroups.findOne([
          { field: "eventId", operator: "eq", value: eventId },
          { field: "schoolId", operator: "eq", value: schoolId },
        ]),
      findByOwnerRegistration: byField(travelGroups, "ownerRegistrationId"),
      ensureForSchool: (input: Record<string, unknown>) =>
        travelGroups.upsertOn("schoolId", input),
      ensureForOwner: (input: Record<string, unknown>) =>
        travelGroups.upsertOn("ownerRegistrationId", input),
    },
    travelGroupOverrideRepository: {
      ...overrides,
      listByGroups: listIn(overrides, "travelGroupId"),
      listByRegistrations: listIn(overrides, "registrationId"),
      findByRegistration: byField(overrides, "registrationId"),
      set: (input: Record<string, unknown>) =>
        overrides.upsertOn("registrationId", input),
      clearForRegistration: async (registrationId: string) => {
        const row = await byField(overrides, "registrationId")(registrationId);
        if (row) await overrides.delete(row.id);
      },
    },
    groupPlacementRepository: {
      ...placements,
      listByEvent: listBy(placements, "eventId"),
      listByEventHotel: listBy(placements, "eventHotelId"),
      findByTravelGroup: byField(placements, "travelGroupId"),
      place: (input: Record<string, unknown>) =>
        placements.upsertOn("travelGroupId", input),
      deleteByTravelGroup: async (travelGroupId: string) => {
        const row = await byField(placements, "travelGroupId")(travelGroupId);
        if (row) await placements.delete(row.id);
      },
    },
    placementRunRepository: {
      ...runs,
      listByEvent: listBy(runs, "eventId"),
      findLatestProposed: async (eventId: string) =>
        runs.findOne([
          { field: "eventId", operator: "eq", value: eventId },
          { field: "status", operator: "eq", value: "proposed" },
        ]),
    },
    busRepository: { ...buses, listByEvent: listBy(buses, "eventId") },
    busAssignmentRepository: {
      ...busAssignments,
      listByEvent: listBy(busAssignments, "eventId"),
      listByBus: listBy(busAssignments, "busId"),
      findByRegistration: byField(busAssignments, "registrationId"),
      assign: (input: Record<string, unknown>) =>
        busAssignments.upsertOn("registrationId", input),
      deleteByRegistrations: deleteIn(busAssignments, "registrationId"),
    },
    participantLogisticsRepository: {
      ...logistics,
      listByEvent: listBy(logistics, "eventId"),
      findByRegistration: byField(logistics, "registrationId"),
      upsertState: (input: Record<string, unknown>) =>
        logistics.upsertOn("registrationId", input),
    },
    participantPaymentRepository: {
      ...payments,
      listByEvent: listBy(payments, "eventId"),
      findByRegistration: byField(payments, "registrationId"),
      upsertState: (input: Record<string, unknown>) =>
        payments.upsertOn("registrationId", input),
    },
    participationRepository: fakeParticipationRepository(
      () => [...registrations.rows.values()] as never,
    ),
    categoryRepository: {
      ...categories,
      listByEvent: listBy(categories, "eventId"),
    },
    categoryLabelRepository: {
      ...categoryLabels,
      listByCategory: listBy(categoryLabels, "categoryId"),
      listByCategories: async (ids: string[]) =>
        [...categoryLabels.rows.values()].filter((l) => ids.includes(l.categoryId as string)),
      listByIds: async (ids: string[]) =>
        [...categoryLabels.rows.values()].filter((l) => ids.includes(l.id)),
    },
    subcategoryRepository: {
      ...subcategories,
      listByCategory: listBy(subcategories, "categoryId"),
    },
    participantRepository: {
      ...participants,
      ensure: async (logtoSubject: string) => {
        const existing = [...participants.rows.values()].find(
          (p) => p.logtoSubject === logtoSubject,
        );
        if (!existing) {
          await participants.create({
            id: logtoSubject,
            logtoSubject,
            code: null,
          });
        }
      },
      ensureCode: async (logtoSubject: string) => {
        let existing = [...participants.rows.values()].find(
          (p) => p.logtoSubject === logtoSubject,
        );
        if (!existing) {
          existing = await participants.create({
            id: logtoSubject,
            logtoSubject,
            code: null,
          });
        }
        if (existing.code) return String(existing.code);
        const newCode = String(10000 + participants.rows.size);
        existing.code = newCode;
        return newCode;
      },
      findBySubject: async (logtoSubject: string) => {
        return (
          [...participants.rows.values()].find(
            (p) => p.logtoSubject === logtoSubject,
          ) ?? null
        );
      },
      findByCode: async (code: string) =>
        [...participants.rows.values()].find((p) => p.code === code) ?? null,
    },
    auditLogRepository: {
      ...auditLogs,
      record: async (entry: Record<string, unknown>) => {
        return auditLogs.create({
          ...entry,
          seq: auditLogs.rows.size + 1,
          createdAt: new Date(),
        });
      },
      create: async (entry: Record<string, unknown>) => {
        return auditLogs.create({
          ...entry,
          seq: auditLogs.rows.size + 1,
          createdAt: new Date(),
        });
      },
      list: async (filter: {
        eventId?: string;
        actions?: string[];
        before?: number;
        limit?: number;
      }) => {
        let rows = [...auditLogs.rows.values()];
        if (filter.eventId) rows = rows.filter((r) => r.eventId === filter.eventId);
        if (filter.actions)
          rows = rows.filter((r) =>
            filter.actions!.includes(`${r.method} ${r.route}`),
          );
        if (filter.before)
          rows = rows.filter((r) => (r.seq as number) < filter.before!);
        rows.sort((a, b) => (b.seq as number) - (a.seq as number));
        if (filter.limit) rows = rows.slice(0, filter.limit);
        return rows;
      },
      listActors: async () => [],
    },
    unitOfWork: {
      run: async <T>(work: (scope: unknown) => Promise<T>) => work(dependencies),
    },
    participantDirectory: {
      findById: async () => null,
      findByIdFresh: async () => null,
      lookupByExactIdentifier: async () => null,
      createUser: async (input: {
        email: string;
        phone: string;
        profile?: Record<string, string | undefined>;
      }) => {
        if (!input.email || !input.phone) {
          throw new Error("Fake createUser requires email and phone");
        }
        const given = input.profile ?? {
          givenName: "Иван",
          middleName: "Петров",
          familyName: "Иванов",
          birthdate: "2010-01-01",
          gender: "male",
        };
        return {
          profile: {
            id: "new-user",
            username: null,
            email: input.email,
            phone: input.phone,
            name: [given.givenName, given.middleName, given.familyName]
              .filter(Boolean)
              .join(" "),
            givenName: given.givenName ?? null,
            middleName: given.middleName ?? null,
            familyName: given.familyName ?? null,
            birthdate: given.birthdate ?? null,
            gender: given.gender ?? null,
            githubUsername: null,
            discordId: null,
            avatar: null,
            customData: {},
          },
          created: true,
        };
      },
      findByIdentifiers: async () => [],
      patchById: async () => true,
      renameById: async () => true,
      mergeCustomData: async () => true,
      listByScope: async () => [],
      listAccounts: async () => [],
      ensureAllIds: async () => {},
    },
    loggerService: {
      info: () => {},
      warn: () => {},
      error: () => {},
      debug: () => {},
    },
    substitutionStrategy: new StudentToStudentSubstitutionStrategy(),
  };

  // The use-cases are structurally typed; the fakes satisfy the parts they call.
  return { stores, dependencies: dependencies as any };
}

/** A registration with only the fields the accommodation module reads. */
export function registration(
  overrides: Partial<Omit<Registration, "participations">> & {
    id: string;
    /** Fields of the main participation, written the short way. */
    categoryId?: string | null;
    subcategoryId?: string | null;
    categoryLabelId?: string | null;
    participantGroupId?: string | null;
    turnedInAt?: Date | null;
    certificateStatus?: CertificateStatus;
  },
): Registration {
  return withMainParticipation({
    code: overrides.code ?? overrides.id,
    logtoSubject: overrides.logtoSubject ?? `sub-${overrides.id}`,
    eventId: overrides.eventId ?? "event-1",
    participationRole: overrides.participationRole ?? "student",
    categoryId: null,
    subcategoryId: null,
    grade: null,
    schoolId: overrides.schoolId ?? null,
    participantGroupId: null,
    region: null,
    settlement: null,
    diet: null,
    tshirtSize: null,
    transportationType: overrides.transportationType ?? null,
    transportationDetails: null,
    accommodationType: overrides.accommodationType ?? "organized",
    benefactorType: null,
    benefactorDetails: null,
    benefactorEik: null,
    benefactorCompanyName: null,
    guardianSubject: overrides.guardianSubject ?? null,
    attended: false,
    status: overrides.status ?? "confirmed",
    createdAt: new Date(0),
    updatedAt: new Date(0),
    ...overrides,
  }) as unknown as Registration;
}
