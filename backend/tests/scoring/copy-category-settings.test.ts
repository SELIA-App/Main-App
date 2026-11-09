import { describe, expect, test } from "bun:test";
import { copyScoringConfigFn } from "../../src/app/scoring/copyScoringConfigFn";
import { CategoryKindLockedError } from "../../src/app/scoring/categoryGroupingFns";
import type { Category, Registration } from "../../src/core";
import { category } from "../participation/participation-world";
import { withMainParticipation } from "../support/participations";

const S = "event-source";
const T = "event-target";
const DEADLINE = new Date("2026-10-30T10:00:00.000Z");

function setup(
  rows: Category[],
  registrations: Registration[] = [],
) {
  const store = new Map(rows.map((c) => [c.id, { ...c }]));
  const updates: { id: string; patch: Partial<Category> }[] = [];
  const empty = {
    listByEvent: async () => [],
    listByCategory: async () => [],
    getAll: async () => [],
  };
  const deps = {
    categoryRepository: {
      listByEvent: async (eventId: string) =>
        [...store.values()].filter((c) => c.eventId === eventId),
      get: async (id: string) => store.get(id) ?? null,
      update: async (id: string, patch: Partial<Category>) => {
        updates.push({ id, patch });
        return Object.assign(store.get(id)!, patch);
      },
    },
    subcategoryRepository: empty,
    categoryLabelRepository: { listByCategory: async () => [] },
    participationRepository: { getAll: async () => [] },
    phaseRepository: empty,
    criterionRepository: { ...empty, listByEventCategory: async () => [] },
    eventScoringConfigRepository: empty,
    scoreRepository: { findOne: async () => null },
    registrationRepository: { listByEvent: async () => registrations },
  };
  return {
    store,
    updates,
    copy: () =>
      copyScoringConfigFn(
        { sourceEventId: S, targetEventId: T },
        deps as never,
      ),
  };
}

describe("copyScoringConfigFn: category settings", () => {
  test("carries „само допълнителна“, hidden from public and the allowed roles", async () => {
    const { copy, store } = setup([
      category({
        id: "s-anec",
        eventId: S,
        slug: "anec",
        additionalOnly: true,
        hiddenFromPublic: true,
        allowedRoles: ["teacher", "director"],
      }),
      category({ id: "t-anec", eventId: T, slug: "anec" }),
    ]);

    await copy();

    expect(store.get("t-anec")).toMatchObject({
      additionalOnly: true,
      hiddenFromPublic: true,
      allowedRoles: ["teacher", "director"],
    });
  });

  test("points the requirement at the target's own category", async () => {
    const { copy, store } = setup([
      category({ id: "s-rec", eventId: S, slug: "rec" }),
      category({ id: "s-group", eventId: S, slug: "group", requiresCategoryId: "s-rec" }),
      category({ id: "t-rec", eventId: T, slug: "rec" }),
      category({ id: "t-group", eventId: T, slug: "group" }),
    ]);

    const result = await copy();

    expect(store.get("t-group")!.requiresCategoryId).toBe("t-rec");
    expect(result.skippedRequirements).toEqual([]);
  });

  test("a requirement whose category the target lacks is cleared and reported", async () => {
    const { copy, store } = setup([
      category({ id: "s-rec", eventId: S, slug: "rec" }),
      category({ id: "s-group", eventId: S, slug: "group", requiresCategoryId: "s-rec" }),
      category({
        id: "t-group",
        eventId: T,
        slug: "group",
        name: "Групов рецитал",
        requiresCategoryId: "t-stale",
      }),
    ]);

    const result = await copy();

    expect(store.get("t-group")!.requiresCategoryId).toBeNull();
    expect(result.skippedRequirements).toEqual(["Групов рецитал"]);
  });

  test("carries the group kind and largest group, not another edition's forming deadline", async () => {
    const { copy, store } = setup([
      category({
        id: "s-g",
        eventId: S,
        slug: "g",
        isGroup: true,
        maxGroupSize: 5,
        groupFormingDeadline: DEADLINE,
      }),
      category({ id: "t-g", eventId: T, slug: "g" }),
    ]);

    await copy();

    expect(store.get("t-g")).toMatchObject({
      isGroup: true,
      maxGroupSize: 5,
      groupFormingDeadline: null,
    });
  });

  test("an individual source makes a group target individual again", async () => {
    const { copy, store } = setup([
      category({ id: "s-g", eventId: S, slug: "g" }),
      category({ id: "t-g", eventId: T, slug: "g", isGroup: true, maxGroupSize: 4 }),
    ]);

    await copy();

    expect(store.get("t-g")).toMatchObject({ isGroup: false, maxGroupSize: null });
  });

  test("the kind of a category with turned-in work is not changed, and the copy fails", async () => {
    const turnedIn = withMainParticipation({
      id: "r1",
      eventId: T,
      status: "confirmed",
      categoryId: "t-g",
      turnedInAt: new Date(),
    }) as unknown as Registration;
    const { copy, store } = setup(
      [
        category({ id: "s-g", eventId: S, slug: "g", isGroup: true, maxGroupSize: 5 }),
        category({ id: "t-g", eventId: T, slug: "g" }),
      ],
      [turnedIn],
    );

    await expect(copy()).rejects.toBeInstanceOf(CategoryKindLockedError);
    expect(store.get("t-g")!.isGroup).toBe(false);
  });

  test("settings already equal are not written again", async () => {
    const { copy, updates } = setup([
      category({ id: "s-a", eventId: S, slug: "a", additionalOnly: true }),
      category({ id: "t-a", eventId: T, slug: "a", additionalOnly: true }),
    ]);
    await copy();
    expect(updates).toEqual([]);
  });
});
