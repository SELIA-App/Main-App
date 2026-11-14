import type {
  CertificateStatus,
  Participation,
  ParticipationFields,
  ParticipationRepository,
} from "../../src/core";

const EPOCH = new Date("2026-01-01T00:00:00.000Z");

/** A registration's main participation, with everything else empty. */
export function mainParticipationOf(
  registrationId: string,
  fields: ParticipationFields & { updatedAt?: Date } = {},
): Participation {
  return {
    id: `${registrationId}-main`,
    createdAt: EPOCH,
    updatedAt: EPOCH,
    registrationId,
    isMain: true,
    categoryId: null,
    subcategoryId: null,
    participantGroupId: null,
    categoryLabelId: null,
    turnedInAt: null,
    turnedInBySubject: null,
    certificateStatus: "not_written",
    ...fields,
  };
}

type Flat = {
  id: string;
  categoryId?: string | null;
  subcategoryId?: string | null;
  categoryLabelId?: string | null;
  participantGroupId?: string | null;
  turnedInAt?: Date | null;
  certificateStatus?: CertificateStatus;
};

/**
 * A registration fixture written the short way, with its main participation's
 * fields directly on it, turned into the real shape.
 */
export function withMainParticipation<T extends Flat>(
  fixture: T,
): Omit<T, keyof Omit<Flat, "id">> & { participations: Participation[] } {
  const {
    categoryId,
    subcategoryId,
    categoryLabelId,
    participantGroupId,
    turnedInAt,
    certificateStatus,
    ...registration
  } = fixture;
  return {
    ...registration,
    participations: [
      mainParticipationOf(fixture.id, {
        categoryId: categoryId ?? null,
        subcategoryId: subcategoryId ?? null,
        categoryLabelId: categoryLabelId ?? null,
        participantGroupId: participantGroupId ?? null,
        turnedInAt: turnedInAt ?? null,
        certificateStatus: certificateStatus ?? "not_written",
      }),
    ],
  };
}

/**
 * An in-memory participation repository over registration fixtures: it reads
 * and changes the participations those fixtures hold, so a fake registration
 * repository returning the same objects sees every write.
 */
export function fakeParticipationRepository(
  registrations: () => { participations: Participation[] }[],
): ParticipationRepository {
  const all = () => registrations().flatMap((r) => r.participations);
  const matches = (
    row: Participation,
    constraints: { field: string; operator: string; value: unknown }[] = [],
  ) =>
    constraints.every(({ field, operator, value }) => {
      const actual = (row as unknown as Record<string, unknown>)[field];
      if (operator === "eq") return actual === value;
      if (operator === "in") return (value as unknown[]).includes(actual);
      throw new Error(`Fake does not support operator ${operator}`);
    });
  return {
    get: async (id) => all().find((p) => p.id === id) ?? null,
    findOne: async (constraints) =>
      all().find((p) => matches(p, constraints)) ?? null,
    getAll: async (options) =>
      all().filter((p) => matches(p, options?.constraints)),
    listByRegistrationIds: async (ids) =>
      all().filter((p) => ids.includes(p.registrationId)),
    create: async (data) => {
      const owner = registrations().find((r) =>
        r.participations.some((p) => p.registrationId === data.registrationId),
      );
      const row: Participation = {
        ...mainParticipationOf(data.registrationId, data),
        id: `${data.registrationId}-${owner?.participations.length ?? 0}`,
        isMain: data.isMain,
      };
      owner?.participations.push(row);
      return row;
    },
    update: async (id, fields) => {
      const row = all().find((p) => p.id === id);
      return row ? Object.assign(row, fields) : null;
    },
    updateMain: async (registrationId, fields) => {
      const row = all().find(
        (p) => p.registrationId === registrationId && p.isMain,
      );
      return row ? Object.assign(row, fields) : null;
    },
    delete: async (id) => {
      for (const registration of registrations()) {
        registration.participations = registration.participations.filter(
          (p) => p.id !== id,
        );
      }
    },
  };
}

/** An additional participation of a registration, in the given category. */
export function additionalParticipationOf(
  registrationId: string,
  id: string,
  categoryId: string,
  fields: ParticipationFields = {},
): Participation {
  return {
    ...mainParticipationOf(registrationId, { ...fields, categoryId }),
    id,
    isMain: false,
  };
}
