import {
  type BaseEntity,
  type CreateRegistrationInput,
  type DatabaseService,
  type QueryConstraint,
  type QueryOptions,
  type Registration,
  type RegistrationData,
  type RegistrationRepository,
} from "../core";
import { DatabaseTable } from "./config";
import { getGenericRepository } from "./generic-repository";
import { getParticipationRepository } from "./participation-repository";

/**
 * Columns the `registrations` table still carries but that moved to
 * `participations`. They are never read, written or filtered on here.
 * @deprecated Dropped by a later migration.
 */
const MOVED_FIELDS = [
  "categoryId",
  "subcategoryId",
  "participantGroupId",
  "turnedInAt",
  "certificateWritten",
  // Per participation now: `participations.certificateHandwritten`.
  "handwrittenCertificate",
] as const;

type StoredRegistration = BaseEntity &
  RegistrationData & { [K in (typeof MOVED_FIELDS)[number]]?: unknown };

function isMovedField(field: string) {
  return (MOVED_FIELDS as readonly string[]).includes(field);
}

/** A stale deprecated column must not be queried by mistake: fail loudly. */
function assertNoMovedFields(options?: {
  constraints?: QueryConstraint[];
  anyOf?: QueryConstraint[][];
  orderBy?: { field: string };
}) {
  const fields = [
    ...(options?.constraints ?? []),
    ...(options?.anyOf ?? []).flat(),
    ...(options?.orderBy ? [options.orderBy] : []),
  ].map((c) => c.field);
  const moved = fields.find(isMovedField);
  if (moved) {
    throw new Error(
      `"${moved}" is a participation field; query it through the participation repository`,
    );
  }
}

function stripMoved(row: StoredRegistration): BaseEntity & RegistrationData {
  const copy: Record<string, unknown> = { ...row };
  for (const field of MOVED_FIELDS) delete copy[field];
  return copy as BaseEntity & RegistrationData;
}

export function getRegistrationRepository(
  databaseService: DatabaseService,
): RegistrationRepository {
  const base = getGenericRepository<StoredRegistration, never>(
    DatabaseTable.REGISTRATIONS,
    databaseService,
  );
  const participations = getParticipationRepository(databaseService);

  /** Batch-loads the participations of all rows at once (no N+1). */
  async function load(rows: StoredRegistration[]): Promise<Registration[]> {
    if (rows.length === 0) return [];
    const all = await participations.listByRegistrationIds(
      rows.map((row) => row.id),
    );
    const byRegistration = new Map<string, Registration["participations"]>();
    for (const participation of all) {
      const list = byRegistration.get(participation.registrationId);
      if (list) list.push(participation);
      else byRegistration.set(participation.registrationId, [participation]);
    }
    return rows.map((row) => ({
      ...stripMoved(row),
      participations: byRegistration.get(row.id) ?? [],
    }));
  }

  async function loadOne(row: StoredRegistration | null) {
    return row ? (await load([row]))[0]! : null;
  }

  async function getAll(options?: QueryOptions): Promise<Registration[]> {
    assertNoMovedFields(options);
    const rows = await base.getAll(options);
    // A read that names its columns stays light: no participations.
    if (options?.columns && options.columns.length > 0) {
      return rows as unknown as Registration[];
    }
    return load(rows);
  }

  async function findOne(constraints: QueryConstraint[]) {
    assertNoMovedFields({ constraints });
    return loadOne(await base.findOne(constraints));
  }

  return {
    get: async (id) => loadOne(await base.get(id)),
    findOne,
    getAll,
    delete: base.delete,
    // `code` is the participant's global id, supplied by the use case (see
    // createRegistrationFn → participantRepository.ensureCode). A duplicate
    // (event, subject) unique violation propagates for the use case to
    // translate into a 409.
    create(data: CreateRegistrationInput) {
      const { mainParticipation, ...registrationData } = data;
      // One transaction (a savepoint when already inside a unit of work), so
      // no caller can forget the main participation.
      return databaseService.transaction(async (tx) => {
        const row = await getGenericRepository<StoredRegistration, unknown>(
          DatabaseTable.REGISTRATIONS,
          tx,
        ).create(registrationData);
        const main = await getParticipationRepository(tx).create({
          registrationId: row.id,
          isMain: true,
          categoryId: mainParticipation.categoryId ?? null,
          subcategoryId: mainParticipation.subcategoryId ?? null,
          participantGroupId: mainParticipation.participantGroupId ?? null,
          categoryLabelId: mainParticipation.categoryLabelId ?? null,
        });
        return { ...stripMoved(row), participations: [main] };
      });
    },
    async touch(id) {
      await base.update(id, {});
    },
    async update(id, data) {
      const changes: Record<string, unknown> = { ...data };
      delete changes.participations;
      for (const field of MOVED_FIELDS) {
        if (field in changes) {
          throw new Error(
            `"${field}" is a participation field; write it through the participation repository`,
          );
        }
      }
      if (Object.keys(changes).length === 0) return loadOne(await base.get(id));
      return loadOne(await base.update(id, changes));
    },
    findBySubjectAndEvent(logtoSubject: string, eventId: string) {
      return findOne([
        { field: "eventId", operator: "eq", value: eventId },
        { field: "logtoSubject", operator: "eq", value: logtoSubject },
        {
          field: "status",
          operator: "in",
          value: ["confirmed", "waitlisted"],
        },
      ]);
    },
    findAdminCancelledBySubjectAndEvent(logtoSubject: string, eventId: string) {
      return findOne([
        { field: "eventId", operator: "eq", value: eventId },
        { field: "logtoSubject", operator: "eq", value: logtoSubject },
        {
          field: "status",
          operator: "eq",
          value: "cancelled_by_admin",
        },
      ]);
    },
    listByEvent(eventId: string) {
      return getAll({
        constraints: [{ field: "eventId", operator: "eq", value: eventId }],
      });
    },
    async countConfirmedByEvent(eventId: string) {
      // Only the ids are loaded: a cheap read for a frequently polled count.
      const rows = await base.getAll({
        constraints: [
          { field: "eventId", operator: "eq", value: eventId },
          { field: "status", operator: "eq", value: "confirmed" },
        ],
        columns: ["id"],
      });
      return rows.length;
    },
    listBySubject(logtoSubject: string) {
      return getAll({
        constraints: [
          { field: "logtoSubject", operator: "eq", value: logtoSubject },
          {
            field: "status",
            operator: "in",
            value: ["confirmed", "waitlisted", "cancelled_by_admin"],
          },
        ],
      });
    },
    async listSubjectsWithRegistrations() {
      const rows = await base.getAll({
        columns: ["logtoSubject", "guardianSubject"],
      });
      const subjects = new Set<string>();
      for (const row of rows) {
        subjects.add(row.logtoSubject);
        if (row.guardianSubject) subjects.add(row.guardianSubject);
      }
      return [...subjects];
    },
    async cancelWithSubstitutionMetadata(id, data) {
      return loadOne(
        await base.update(id, {
          status: "cancelled_by_admin",
          cancellationReason: data.cancellationReason,
          cancelledAt: data.cancelledAt,
          cancelledBySubject: data.cancelledBySubject,
        }),
      );
    },
  };
}
