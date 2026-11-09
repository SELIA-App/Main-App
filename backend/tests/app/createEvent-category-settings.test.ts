import { describe, expect, test } from "bun:test";
import { createEventFn } from "../../src/app/event/createEventFn";
import type { Category } from "../../src/core";
import { category } from "../participation/participation-world";

const TYPE_ID = "9bfe9877-c1d6-4bb0-b41a-d1bafadf4bdb";
const DEADLINE = new Date("2026-10-30T10:00:00.000Z");

function template(fields: Partial<Category> & { id: string }) {
  return category({ eventId: null, eventTypeId: TYPE_ID, ...fields });
}

async function createFrom(
  templates: Category[],
  templateLabels: { categoryId: string; name: string; sortOrder: number }[] = [],
) {
  const copies: Category[] = [];
  const labelCopies: { categoryId: string; name: string; sortOrder: number }[] = [];
  const updates: { id: string; patch: Partial<Category> }[] = [];
  const dependencies = {
    eventRepository: {
      findBySlug: async () => null,
      create: async (input: Record<string, unknown>) => ({ id: "event-new", ...input }),
    },
    eventTypeRepository: { get: async () => ({ id: TYPE_ID }) },
    categoryRepository: {
      listByEventType: async () => templates,
      create: async (input: Partial<Category> & { name: string; slug: string }) => {
        const row = category({
          id: `copy-of-${input.slug}`,
          ...input,
          eventId: "event-new",
          eventTypeId: null,
        });
        copies.push(row);
        return row;
      },
      update: async (id: string, patch: Partial<Category>) => {
        updates.push({ id, patch });
        return Object.assign(copies.find((c) => c.id === id)!, patch);
      },
    },
    subcategoryRepository: { listByCategory: async () => [], create: async () => ({}) },
    categoryLabelRepository: {
      listByCategory: async (categoryId: string) =>
        templateLabels.filter((l) => l.categoryId === categoryId),
      create: async (input: { categoryId: string; name: string; sortOrder: number }) => {
        labelCopies.push(input);
        return input;
      },
    },
    criterionRepository: { listByEventCategory: async () => [], create: async () => ({}) },
  };
  await createEventFn(
    {
      name: "SELIA 2027",
      shortName: "SELIA",
      slug: "selia-2027",
      eventTypeId: TYPE_ID,
      startsAt: new Date("2027-10-01T00:00:00Z"),
      endsAt: new Date("2027-10-03T00:00:00Z"),
    } as never,
    dependencies as never,
  );
  return { copies, updates, labelCopies };
}

describe("createEventFn: category settings from the templates", () => {
  test("the group settings and the multi-category settings carry over", async () => {
    const { copies } = await createFrom([
      template({
        id: "tpl-anec",
        slug: "anec",
        isGroup: true,
        maxGroupSize: 5,
        groupFormingDeadline: DEADLINE,
        additionalOnly: true,
        hiddenFromPublic: true,
        allowedRoles: ["student"],
      }),
    ]);

    expect(copies[0]).toMatchObject({
      eventId: "event-new",
      isGroup: true,
      maxGroupSize: 5,
      groupFormingDeadline: DEADLINE,
      additionalOnly: true,
      hiddenFromPublic: true,
      allowedRoles: ["student"],
    });
  });

  test("a requirement between templates becomes one between the event's own categories, whatever the order", async () => {
    const { copies } = await createFrom([
      // The dependant comes first, so its copy cannot name the other at creation.
      template({ id: "tpl-group", slug: "group", requiresCategoryId: "tpl-rec" }),
      template({ id: "tpl-rec", slug: "rec" }),
    ]);

    const byslug = Object.fromEntries(copies.map((c) => [c.slug, c]));
    expect(byslug.group!.requiresCategoryId).toBe(byslug.rec!.id);
    expect(byslug.rec!.requiresCategoryId).toBeNull();
  });

  test("a requirement on a category outside the type is dropped, not carried across events", async () => {
    const { copies } = await createFrom([
      template({ id: "tpl-group", slug: "group", requiresCategoryId: "elsewhere" }),
    ]);
    expect(copies[0]!.requiresCategoryId).toBeNull();
  });
});

describe("createEventFn: labels from the templates", () => {
  test("a template's labels come along to the event's own copy of the category, in order", async () => {
    const { copies, labelCopies } = await createFrom(
      [template({ id: "tpl-game", slug: "game" }), template({ id: "tpl-poetry", slug: "poetry" })],
      [
        { categoryId: "tpl-game", name: "Концепция", sortOrder: 1 },
        { categoryId: "tpl-game", name: "Дизайн", sortOrder: 0 },
      ],
    );
    const game = copies.find((c) => c.slug === "game")!;
    expect(labelCopies).toEqual([
      { categoryId: game.id, name: "Концепция", sortOrder: 1 },
      { categoryId: game.id, name: "Дизайн", sortOrder: 0 },
    ]);
  });
});
