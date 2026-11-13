import type { AuditEntry } from "../../src/core";
import type { AuditNameDependencies } from "../../src/app/audit/resolveAuditNames";

type RepositoryKey = Exclude<keyof AuditNameDependencies, "participantDirectory">;

export const directory = {
  ensureAllIds: async () => {},
  findById: async (id: string) =>
    id === "nameless" ? null : { name: `Name ${id}` },
} as never;

/**
 * In-memory repositories answering `getAll({ id in [...] })` from `rows`;
 * `queries` counts the reads per repository (to assert batching).
 */
export function auditNameDependencies(
  rows: Partial<Record<RepositoryKey, object[]>> = {},
) {
  const queries: Partial<Record<RepositoryKey, number>> = {};
  const keys: RepositoryKey[] = [
    "eventRepository",
    "registrationRepository",
    "schoolRepository",
    "hotelRepository",
    "eventHotelRepository",
    "roomRepository",
    "busRepository",
    "travelGroupRepository",
    "placementRunRepository",
    "categoryRepository",
    "subcategoryRepository",
    "eventTypeRepository",
    "phaseRepository",
    "criterionRepository",
    "juryAssignmentRepository",
    "participantGroupRepository",
    "transportOptionGroupRepository",
    "scheduleEntryRepository",
    "workDeclarationRepository",
    "workDeclarationSignatureRepository",
  ];
  const repositories = Object.fromEntries(
    keys.map((key) => [
      key,
      {
        getAll: async (options: {
          constraints: { value: string[] }[];
        }) => {
          queries[key] = (queries[key] ?? 0) + 1;
          const ids = options.constraints[0]!.value;
          return (rows[key] ?? []).filter((row) =>
            ids.includes((row as { id: string }).id),
          );
        },
      },
    ]),
  ) as unknown as Omit<AuditNameDependencies, "participantDirectory">;
  return {
    dependencies: { ...repositories, participantDirectory: directory },
    queries,
  };
}

let seq = 0;
export function auditEntry(overrides: Partial<AuditEntry>): AuditEntry {
  seq += 1;
  return {
    id: `entry-${seq}`,
    seq,
    eventId: null,
    registrationId: null,
    actorSubject: "staff",
    actorKind: "user",
    method: "PATCH",
    route: "/x",
    params: {},
    body: null,
    status: 200,
    createdAt: new Date("2026-10-01T10:00:00Z"),
    ...overrides,
  };
}
