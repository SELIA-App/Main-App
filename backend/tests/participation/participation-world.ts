import type {
  Category,
  CategoryLabel,
  Criterion,
  Participation,
  Registration,
  Score,
  Subcategory,
} from "../../src/core";
import { fakeCategoryLabelRepository } from "../support/category-labels";
import {
  additionalParticipationOf,
  fakeParticipationRepository,
  withMainParticipation,
} from "../support/participations";

export const EVENT = "event-1";
export const OTHER_EVENT = "event-2";

export function category(fields: Partial<Category> & { id: string }): Category {
  return {
    eventId: EVENT,
    eventTypeId: null,
    name: fields.id,
    slug: fields.id,
    isGroup: false,
    maxGroupSize: null,
    groupFormingDeadline: null,
    additionalOnly: false,
    hiddenFromPublic: false,
    allowedRoles: null,
    requiresCategoryId: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...fields,
  };
}

export function student(
  id: string,
  main: string | null,
  extra: { id: string; categoryId: string; turnedInAt?: Date | null }[] = [],
  fields: Partial<Registration> = {},
): Registration {
  const registration = withMainParticipation({
    id,
    eventId: EVENT,
    status: "confirmed",
    participationRole: "student",
    grade: 8,
    categoryId: main,
    subcategoryId: null,
    ...fields,
  }) as unknown as Registration;
  for (const p of extra) {
    registration.participations.push(
      additionalParticipationOf(id, p.id, p.categoryId, {
        turnedInAt: p.turnedInAt ?? null,
      }),
    );
  }
  return registration;
}

/**
 * In-memory repositories over registrations, categories, grade brackets,
 * criteria and scores: what the participation use cases read and write.
 */
export function world(opts: {
  registrations: Registration[];
  categories: Category[];
  subcategories?: Subcategory[];
  criteria?: Pick<Criterion, "id" | "categoryId">[];
  scores?: Pick<Score, "id" | "registrationId" | "criterionId">[];
  labels?: CategoryLabel[];
}) {
  const registrations = opts.registrations;
  const scores = [...(opts.scores ?? [])];
  const deletedScores: string[] = [];
  const dependencies = {
    registrationRepository: {
      get: async (id: string) => registrations.find((r) => r.id === id) ?? null,
      touch: async (id: string) => {
        const r = registrations.find((x) => x.id === id);
        if (r) r.updatedAt = new Date();
      },
      update: async (id: string, fields: Partial<Registration>) => {
        const r = registrations.find((x) => x.id === id);
        return r ? Object.assign(r, fields) : null;
      },
    },
    participationRepository: fakeParticipationRepository(() => registrations),
    categoryLabelRepository: fakeCategoryLabelRepository(opts.labels ?? []),
    categoryRepository: {
      get: async (id: string) => opts.categories.find((c) => c.id === id) ?? null,
      listByEvent: async (eventId: string) =>
        opts.categories.filter((c) => c.eventId === eventId),
    },
    subcategoryRepository: {
      get: async (id: string) =>
        (opts.subcategories ?? []).find((s) => s.id === id) ?? null,
      listByCategory: async (categoryId: string) =>
        (opts.subcategories ?? []).filter((s) => s.categoryId === categoryId),
    },
    criterionRepository: {
      listByEventCategory: async (_eventId: string | null, categoryId: string) =>
        (opts.criteria ?? []).filter((c) => c.categoryId === categoryId),
    },
    scoreRepository: {
      getAll: async (options?: {
        constraints?: { field: string; operator: string; value: unknown }[];
      }) =>
        scores.filter((s) =>
          (options?.constraints ?? []).every(({ field, operator, value }) => {
            const actual = (s as unknown as Record<string, unknown>)[field];
            return operator === "in"
              ? (value as unknown[]).includes(actual)
              : actual === value;
          }),
        ),
      delete: async (id: string) => {
        deletedScores.push(id);
        scores.splice(
          scores.findIndex((s) => s.id === id),
          1,
        );
      },
    },
  };
  const participationsOf = (id: string): Participation[] =>
    registrations.find((r) => r.id === id)!.participations;
  return { registrations, dependencies, deletedScores, scores, participationsOf };
}
