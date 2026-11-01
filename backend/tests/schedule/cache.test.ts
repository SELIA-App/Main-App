import { describe, expect, test } from "bun:test";
import { createEntryFn } from "../../src/app/schedule/entryFns";
import { getScheduleFn } from "../../src/app/schedule/scheduleFns";
import { getMyTasksFn } from "../../src/app/schedule/taskFns";
import { createInMemoryScheduleCache } from "../../src/infrastructure/cache/in-memory-schedule-cache";
import { createScheduleWorld, EVENT_ID, staffPrincipal } from "./fakes";

const body = (input: Record<string, unknown>) =>
  ({
    date: "2026-10-10",
    title: "Запис",
    audiences: [],
    description: "",
    notes: "",
    owners: [],
    links: [],
    hidden: false,
    ...input,
  }) as never;

/** The world with a count of how often the entries are read from storage. */
function countingWorld() {
  const world = createScheduleWorld({ team: ["user-1"] });
  const { dependencies } = world;
  let reads = 0;
  const original = dependencies.scheduleEntryRepository.listBySchedule;
  dependencies.scheduleEntryRepository.listBySchedule = async (scheduleId: string) => {
    reads += 1;
    return original(scheduleId);
  };
  return { ...world, dependencies, reads: () => reads };
}

describe("the Schedule cache", () => {
  test("a second read is served from the cache, without reading storage", async () => {
    const { dependencies, reads } = countingWorld();
    await createEntryFn({ eventId: EVENT_ID, actor: "staff-1", input: body({ title: "A" }) }, dependencies);
    const before = reads();

    const first = await getScheduleFn({ eventId: EVENT_ID, principal: staffPrincipal }, dependencies);
    const afterFirst = reads();
    const second = await getScheduleFn({ eventId: EVENT_ID, principal: staffPrincipal }, dependencies);

    expect(afterFirst).toBe(before + 1);
    expect(reads()).toBe(afterFirst);
    expect(second).toEqual(first);
  });

  test("the other readers share the same snapshot", async () => {
    const { dependencies, reads } = countingWorld();
    await createEntryFn({ eventId: EVENT_ID, actor: "staff-1", input: body({ title: "A" }) }, dependencies);
    await getScheduleFn({ eventId: EVENT_ID, principal: staffPrincipal }, dependencies);
    const afterProjection = reads();

    await getMyTasksFn({ eventId: EVENT_ID, principal: staffPrincipal }, dependencies);

    expect(reads()).toBe(afterProjection);
  });

  test("after invalidation the next read goes to storage and sees the write", async () => {
    const { dependencies, reads } = countingWorld();
    await createEntryFn({ eventId: EVENT_ID, actor: "staff-1", input: body({ title: "A" }) }, dependencies);
    await getScheduleFn({ eventId: EVENT_ID, principal: staffPrincipal }, dependencies);
    const cached = reads();

    await createEntryFn({ eventId: EVENT_ID, actor: "staff-1", input: body({ title: "B" }) }, dependencies);
    const readsBeforeGet = reads();
    const view = await getScheduleFn({ eventId: EVENT_ID, principal: staffPrincipal }, dependencies);

    expect(cached).toBeGreaterThan(0);
    expect(reads()).toBe(readsBeforeGet + 1);
    expect(view.days.flatMap((d) => d.entries).map((e) => e.title).sort()).toEqual(["A", "B"]);
  });

  test("a snapshot read before an invalidation is not stored", () => {
    const cache = createInMemoryScheduleCache();
    const snapshot = { schedule: null, locations: [], entries: [], owners: [] };

    const generation = cache.generation(EVENT_ID);
    cache.invalidate(EVENT_ID); // a write landed while the read was in flight
    cache.store(EVENT_ID, snapshot, generation);

    expect(cache.get(EVENT_ID)).toBeUndefined();
  });
});
