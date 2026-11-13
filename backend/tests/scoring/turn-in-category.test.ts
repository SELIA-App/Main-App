import { describe, expect, test } from "bun:test";
import {
  CategoryAlreadyTurnedInError,
  GroupCategoryAgeGroupError,
  NothingToTurnInError,
  TurnInCategoryNotFoundError,
  TurnInCountChangedError,
  turnInCategoryFn,
} from "../../src/app/registration/turnInCategoryFn";
import type { Category, Registration } from "../../src/core";
import {
  additionalParticipationOf,
  fakeParticipationRepository,
  withMainParticipation,
} from "../support/participations";

const NOW = new Date("2026-11-14T10:00:00Z");

interface Person {
  id: string;
  categoryId?: string;
  subcategoryId?: string;
  groupId?: string;
  turnedIn?: boolean;
  status?: string;
  /** Default: arrived. */
  arrived?: boolean;
  notComing?: boolean;
  /** An additional participation in this category. */
  extra?: { categoryId: string; subcategoryId?: string };
}

function world(people: Person[]) {
  const registrations = people.map((p) => {
    const registration = withMainParticipation({
      id: p.id,
      eventId: "e1",
      code: p.id,
      status: p.status ?? "confirmed",
      categoryId: p.categoryId ?? null,
      subcategoryId: p.subcategoryId ?? null,
      participantGroupId: p.groupId ?? null,
      turnedInAt: p.turnedIn ? NOW : null,
    }) as unknown as Registration;
    if (p.extra) {
      registration.participations.push(
        additionalParticipationOf(p.id, `${p.id}-extra`, p.extra.categoryId, {
          subcategoryId: p.extra.subcategoryId ?? null,
        }),
      );
    }
    return registration;
  });
  const categories = [
    { id: "ind", eventId: "e1", name: "Математика", isGroup: false },
    { id: "grp", eventId: "e1", name: "Отбори", isGroup: true },
    { id: "other", eventId: "e2", name: "Друго", isGroup: false },
  ] as unknown as Category[];
  const subcategories = [
    { id: "s1", categoryId: "ind", name: "5–7 клас" },
    { id: "s2", categoryId: "ind", name: "8–10 клас" },
    { id: "sx", categoryId: "other", name: "Друга" },
  ];
  const deps = {
    categoryRepository: {
      get: async (id: string) => categories.find((c) => c.id === id) ?? null,
    },
    subcategoryRepository: {
      get: async (id: string) => subcategories.find((s) => s.id === id) ?? null,
    },
    registrationRepository: { listByEvent: async () => registrations },
    participationRepository: fakeParticipationRepository(() => registrations),
    participantLogisticsRepository: {
      listByEvent: async () =>
        people.map((p) => ({
          registrationId: p.id,
          arrivedAt: p.arrived === false ? null : NOW,
          willAttend: !p.notComing,
        })),
    },
  };
  const turnedIn = (id: string, categoryId: string) =>
    registrations
      .find((r) => r.id === id)!
      .participations.find((part) => part.categoryId === categoryId)!.turnedInAt !== null;
  const run = (categoryId: string, count: number, subcategoryId: string | null = null) =>
    turnInCategoryFn(
      { eventId: "e1", categoryId, subcategoryId, count, actorSubject: "admin" },
      deps as never,
    );
  return { run, turnedIn, registrations };
}

describe("turning in a whole category", () => {
  test("turns in only those who came, main and additional participations", async () => {
    const { run, turnedIn, registrations } = world([
      { id: "a", categoryId: "ind" },
      { id: "b", categoryId: "ind", arrived: false },
      { id: "c", categoryId: "ind", notComing: true },
      { id: "d", categoryId: "other-main", extra: { categoryId: "ind" } },
      { id: "e", categoryId: "ind", status: "cancelled_by_admin" },
    ]);
    const result = await run("ind", 2);
    expect(result).toEqual({ turnedIn: 2, registrationIds: ["a", "d"] });
    expect(turnedIn("a", "ind")).toBe(true);
    expect(turnedIn("b", "ind")).toBe(false);
    expect(turnedIn("c", "ind")).toBe(false);
    expect(turnedIn("d", "ind")).toBe(true);
    expect(turnedIn("d", "other-main")).toBe(false);
    expect(turnedIn("e", "ind")).toBe(false);
    const part = registrations[0]!.participations[0]!;
    expect(part.turnedInBySubject).toBe("admin");
  });

  test("one age group leaves the others alone", async () => {
    const { run, turnedIn } = world([
      { id: "a", categoryId: "ind", subcategoryId: "s1" },
      { id: "b", categoryId: "ind", subcategoryId: "s2" },
    ]);
    await run("ind", 1, "s1");
    expect(turnedIn("a", "ind")).toBe(true);
    expect(turnedIn("b", "ind")).toBe(false);
  });

  test("anything turned in already refuses it all", async () => {
    const { run, turnedIn } = world([
      { id: "a", categoryId: "ind" },
      { id: "b", categoryId: "ind", turnedIn: true },
    ]);
    await expect(run("ind", 1)).rejects.toBeInstanceOf(CategoryAlreadyTurnedInError);
    expect(turnedIn("a", "ind")).toBe(false);
  });

  test("a turn-in in another age group does not count", async () => {
    const { run } = world([
      { id: "a", categoryId: "ind", subcategoryId: "s1" },
      { id: "b", categoryId: "ind", subcategoryId: "s2", turnedIn: true },
    ]);
    await expect(run("ind", 1, "s1")).resolves.toMatchObject({ turnedIn: 1 });
  });

  test("a different count than confirmed is refused and writes nothing", async () => {
    const { run, turnedIn } = world([
      { id: "a", categoryId: "ind" },
      { id: "b", categoryId: "ind" },
    ]);
    await expect(run("ind", 1)).rejects.toBeInstanceOf(TurnInCountChangedError);
    expect(turnedIn("a", "ind")).toBe(false);
  });

  test("no one who came is refused", async () => {
    const { run } = world([{ id: "a", categoryId: "ind", arrived: false }]);
    await expect(run("ind", 1)).rejects.toBeInstanceOf(NothingToTurnInError);
  });

  test("a category or age group of another event is not found", async () => {
    const { run } = world([{ id: "a", categoryId: "ind" }]);
    await expect(run("other", 1)).rejects.toBeInstanceOf(TurnInCategoryNotFoundError);
    await expect(run("ind", 1, "sx")).rejects.toBeInstanceOf(TurnInCategoryNotFoundError);
  });

  test("in a group category: groups whose members all came, no one without a group", async () => {
    const { run, turnedIn } = world([
      { id: "a1", categoryId: "grp", groupId: "g1" },
      { id: "a2", categoryId: "grp", groupId: "g1" },
      { id: "b1", categoryId: "grp", groupId: "g2" },
      { id: "b2", categoryId: "grp", groupId: "g2", arrived: false },
      { id: "c", categoryId: "grp" },
    ]);
    const result = await run("grp", 2);
    expect(result.registrationIds).toEqual(["a1", "a2"]);
    expect(turnedIn("b1", "grp")).toBe(false);
    expect(turnedIn("c", "grp")).toBe(false);
  });

  test("a group category is never turned in by age group", async () => {
    const { run } = world([{ id: "a", categoryId: "grp", groupId: "g1" }]);
    await expect(run("grp", 1, "s1")).rejects.toBeInstanceOf(GroupCategoryAgeGroupError);
  });
});
