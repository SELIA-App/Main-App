import type { ProtocolDataDependencies } from "../../src/app/export/protocols/loadProtocolData";
import { withMainParticipation } from "../support/participations";

/** A made-up contest held in memory, with just the repositories the protocols read. */
export interface WorldRegistration {
  id: string;
  /** The registration code; the id when omitted. */
  code?: string;
  given: string;
  middle?: string;
  family: string;
  categoryId: string;
  subcategoryId?: string | null;
  groupId?: string | null;
  schoolId?: string | null;
  settlement?: string | null;
  grade?: number | null;
  turnedIn?: boolean;
  status?: string;
}

export interface WorldScore {
  r: string;
  c: string;
  juror: string;
  value: number;
  finished?: boolean;
  source?: "jury" | "automatic";
}

export interface WorldOptions {
  registrations: WorldRegistration[];
  categories?: { id: string; name: string; isGroup?: boolean }[];
  subcategories?: { id: string; categoryId: string; name: string }[];
  criteria: {
    id: string;
    categoryId?: string;
    subcategoryId?: string | null;
    phaseId?: string | null;
    name: string;
    maxPoints?: number;
    isAutomatic?: boolean;
    position?: number;
  }[];
  scores: WorldScore[];
  phases?: { id: string; order: number; topNOnly?: boolean }[];
  currentPhaseId?: string | null;
  topN?: number | null;
  maxExaminers?: number;
  notComing?: string[];
  groups?: { id: string; categoryId: string; name: string }[];
  /** Juror subject → profile name / username. */
  jurors?: Record<string, { name?: string | null; username?: string | null }>;
  /** Jury assignments: juror subject, category, optional subcategory. */
  assignments?: { juror: string; categoryId?: string; subcategoryId?: string | null; phaseId?: string | null }[];
  schools?: Record<string, { fullName: string; shortName?: string | null; settlement: string }>;
}

export const EVENT_ID = "e1";

export function makeWorld(opts: WorldOptions): ProtocolDataDependencies {
  const categories = opts.categories ?? [{ id: "cat", name: "Програмиране" }];
  const registrations = opts.registrations.map((r) =>
    withMainParticipation({
      id: r.id,
      eventId: EVENT_ID,
      logtoSubject: `u-${r.id}`,
      status: r.status ?? "confirmed",
      grade: r.grade ?? null,
      schoolId: r.schoolId ?? null,
      settlement: r.settlement ?? null,
      categoryId: r.categoryId,
      subcategoryId: r.subcategoryId ?? null,
      participantGroupId: r.groupId ?? null,
      turnedInAt: r.turnedIn === false ? null : new Date("2026-01-01T00:00:00Z"),
      code: r.code ?? r.id,
    }),
  );
  const profiles = new Map<string, unknown>();
  for (const r of opts.registrations) {
    profiles.set(`u-${r.id}`, {
      id: `u-${r.id}`,
      name: `${r.given} ${r.family}`,
      givenName: r.given,
      middleName: r.middle ?? null,
      familyName: r.family,
      username: null,
    });
  }
  for (const [subject, j] of Object.entries(opts.jurors ?? {})) {
    profiles.set(subject, {
      id: subject,
      name: j.name ?? null,
      username: j.username ?? null,
      givenName: null,
      middleName: null,
      familyName: null,
    });
  }
  return {
    registrationRepository: { listByEvent: async () => registrations },
    categoryRepository: {
      get: async (id: string) => {
        const c = categories.find((x) => x.id === id);
        return c ? { eventId: EVENT_ID, isGroup: false, ...c } : null;
      },
      listByEvent: async () => categories.map((c) => ({ eventId: EVENT_ID, isGroup: false, ...c })),
    },
    subcategoryRepository: {
      get: async (id: string) => opts.subcategories?.find((s) => s.id === id) ?? null,
      listByCategory: async (categoryId: string) =>
        (opts.subcategories ?? []).filter((s) => s.categoryId === categoryId),
    },
    participantGroupRepository: {
      listByEventCategory: async (_e: string, categoryId: string) =>
        (opts.groups ?? []).filter((g) => g.categoryId === categoryId),
    },
    participantLogisticsRepository: {
      listByEvent: async () =>
        (opts.notComing ?? []).map((registrationId) => ({ registrationId, willAttend: false })),
    },
    criterionRepository: {
      listByEventCategory: async (_e: string, categoryId: string) =>
        opts.criteria
          .filter((c) => (c.categoryId ?? "cat") === categoryId)
          .map((c) => ({
            eventId: EVENT_ID,
            categoryId: c.categoryId ?? "cat",
            subcategoryId: c.subcategoryId ?? null,
            phaseId: c.phaseId ?? null,
            maxPoints: c.maxPoints ?? 10,
            isAutomatic: c.isAutomatic ?? false,
            position: c.position ?? 0,
            id: c.id,
            name: c.name,
          })),
    },
    scoreRepository: {
      listByRegistrationIds: async (ids: string[]) =>
        opts.scores
          .filter((s) => ids.includes(s.r))
          .map((s) => ({
            registrationId: s.r,
            criterionId: s.c,
            jurySubject: s.juror,
            value: s.value,
            isFinished: s.finished ?? true,
            source: s.source ?? "jury",
          })),
    },
    juryAssignmentRepository: {
      listByEvent: async () =>
        (opts.assignments ?? []).map((a) => ({
          eventId: EVENT_ID,
          categoryId: a.categoryId ?? "cat",
          subcategoryId: a.subcategoryId ?? null,
          phaseId: a.phaseId ?? null,
          jurySubject: a.juror,
        })),
    },
    eventScoringConfigRepository: {
      findScope: async () => ({ maxExaminers: opts.maxExaminers ?? 1, topN: opts.topN ?? null }),
    },
    eventRepository: {
      get: async () => ({
        id: EVENT_ID,
        shortName: "ТЕСТ",
        slug: "test-2026",
        currentPhaseId: opts.currentPhaseId ?? null,
      }),
    },
    phaseRepository: {
      get: async (id: string) => opts.phases?.find((p) => p.id === id) ?? null,
      listByEvent: async () => (opts.phases ?? []).map((p) => ({ topNOnly: false, ...p })),
    },
    schoolRepository: {
      get: async (id: string) => {
        const s = opts.schools?.[id];
        return s ? { id, shortName: null, ...s } : null;
      },
    },
    participantDirectory: {
      ensureAllIds: async () => {},
      findById: async (subject: string) => (profiles.get(subject) as never) ?? null,
    },
  } as unknown as ProtocolDataDependencies;
}
