import { describe, expect, test } from "bun:test";
import {
  copyScheduleFn,
  getCopySourceFn,
  type CopyDependencies,
} from "../../src/app/schedule/copyFns";
import { ScheduleCopyRefusedError } from "../../src/app/schedule/errors";
import type {
  Event,
  Schedule,
  ScheduleEntry,
  ScheduleEntryChange,
  ScheduleLocation,
} from "../../src/core";
import { makeEvent } from "./fakes";

const SOURCE = "22222222-2222-4222-8222-222222222222";
const TARGET = "33333333-3333-4333-8333-333333333333";
/** The source starts 10 Oct; the target 1 Nov, so every date moves by 22 days. */
const SOURCE_START = "2026-10-10T07:00:00Z";
const TARGET_START = "2026-11-01T07:00:00Z";

/** Two events, each with its own Schedule, in memory; the copy reads and writes both. */
function setup(
  options: { sourceStartsAt?: Date | null; targetStartsAt?: Date | null } = {},
) {
  const events = new Map<string, Event>([
    [
      SOURCE,
      makeEvent({
        id: SOURCE,
        startsAt:
          options.sourceStartsAt === undefined
            ? new Date(SOURCE_START)
            : options.sourceStartsAt,
      }),
    ],
    [
      TARGET,
      makeEvent({
        id: TARGET,
        startsAt:
          options.targetStartsAt === undefined
            ? new Date(TARGET_START)
            : options.targetStartsAt,
      }),
    ],
  ]);
  const schedules = new Map<string, Schedule>();
  const locations: ScheduleLocation[] = [];
  const entries: ScheduleEntry[] = [];
  const changes: ScheduleEntryChange[] = [];
  let seq = 0;
  const id = () => `00000000-0000-4000-8000-${String(++seq).padStart(12, "0")}`;
  const stamp = () => new Date(0);

  const dependencies: CopyDependencies = {
    eventRepository: {
      get: async (eventId: string) => events.get(eventId) ?? null,
    },
    scheduleRepository: {
      findByEvent: async (eventId: string) => schedules.get(eventId) ?? null,
      ensureForEvent: async (eventId: string) => {
        if (!schedules.has(eventId)) {
          schedules.set(eventId, {
            id: id(),
            eventId,
            visible: false,
            timelineLocked: false,
            createdAt: stamp(),
            updatedAt: stamp(),
          });
        }
        return schedules.get(eventId)!;
      },
    },
    scheduleLocationRepository: {
      listBySchedule: async (scheduleId: string) =>
        locations.filter((l) => l.scheduleId === scheduleId),
      create: async (input: Omit<ScheduleLocation, "id" | "createdAt" | "updatedAt">) => {
        const row = { ...input, id: id(), createdAt: stamp(), updatedAt: stamp() };
        locations.push(row);
        return row;
      },
    },
    scheduleEntryRepository: {
      listBySchedule: async (scheduleId: string) =>
        entries.filter((e) => e.scheduleId === scheduleId),
      create: async (input: Omit<ScheduleEntry, "id" | "createdAt" | "updatedAt">) => {
        const row = { ...input, id: id(), createdAt: stamp(), updatedAt: stamp() };
        entries.push(row);
        return row;
      },
    },
    scheduleEntryChangeRepository: {
      record: async (input: Omit<ScheduleEntryChange, "id" | "createdAt">) => {
        changes.push({ ...input, id: id(), createdAt: stamp() });
      },
    },
  } as unknown as CopyDependencies;

  /** Seeds a source Location or entry; the source Schedule is created on first use. */
  const sourceSchedule = async () =>
    (await dependencies.scheduleRepository.ensureForEvent(SOURCE)).id;
  const seedLocation = async (name: string, sortOrder = 0) => {
    const row = {
      id: id(),
      scheduleId: await sourceSchedule(),
      name,
      sortOrder,
      createdAt: stamp(),
      updatedAt: stamp(),
    } as ScheduleLocation;
    locations.push(row);
    return row;
  };
  const seedEntry = async (input: Partial<ScheduleEntry> = {}) => {
    const row = {
      id: id(),
      scheduleId: await sourceSchedule(),
      date: "2026-10-10",
      startTime: "10:00:00",
      endTime: "11:00:00",
      title: "Откриване",
      locationId: null,
      audiences: ["students"],
      description: "Описание",
      notes: "Бележка",
      links: ["https://example.test/a"],
      hidden: false,
      shownAt: stamp(),
      changedAt: stamp(),
      withdrawnAt: null,
      createdAt: stamp(),
      updatedAt: stamp(),
      ...input,
    } as ScheduleEntry;
    entries.push(row);
    return row;
  };

  return {
    dependencies,
    changes,
    entries,
    locations,
    seedEntry,
    seedLocation,
    copy: (input: {
      sourceEventId?: string;
      entryIds?: string[];
      locationIds?: string[];
      eventId?: string;
    }) =>
      copyScheduleFn(
        {
          eventId: input.eventId ?? TARGET,
          actor: "staff-1",
          input: {
            sourceEventId: input.sourceEventId ?? SOURCE,
            entryIds: input.entryIds ?? [],
            locationIds: input.locationIds ?? [],
          },
        },
        dependencies,
      ),
    sourceList: (sourceEventId = SOURCE) =>
      getCopySourceFn({ eventId: TARGET, sourceEventId }, dependencies),
  };
}

describe("copy from another event", () => {
  test("shifts dates by the difference of the start dates (Day 2 stays Day 2)", async () => {
    const w = setup();
    const day1 = await w.seedEntry({ date: "2026-10-10", title: "Ден 1" });
    const day2 = await w.seedEntry({ date: "2026-10-11", title: "Ден 2" });

    const result = await w.copy({ entryIds: [day1.id, day2.id] });

    expect(result).toEqual({ entries: 2, locations: 0 });
    const targetId = (await w.dependencies.scheduleRepository.findByEvent(TARGET))!.id;
    const copied = w.entries.filter((e) => e.scheduleId === targetId);
    expect(copied.map((e) => [e.title, e.date])).toEqual([
      ["Ден 1", "2026-11-01"],
      ["Ден 2", "2026-11-02"],
    ]);
  });

  test("copied entries arrive hidden, unmarked, with the content copied", async () => {
    const w = setup();
    const entry = await w.seedEntry({ title: "Откриване" });

    await w.copy({ entryIds: [entry.id] });

    const [copy] = w.entries.filter((e) => e.title === "Откриване" && e.id !== entry.id);
    expect(copy).toMatchObject({
      hidden: true,
      shownAt: null,
      changedAt: null,
      withdrawnAt: null,
      startTime: "10:00:00",
      endTime: "11:00:00",
      description: "Описание",
      notes: "Бележка",
      links: ["https://example.test/a"],
      audiences: ["students"],
    });
    expect(copy.scheduleId).not.toBe(entry.scheduleId);
  });

  test("a Location is matched by name in the target, and added when missing", async () => {
    const w = setup();
    const hall = await w.seedLocation("Зала 1", 0);
    const gym = await w.seedLocation("Физкултурен салон", 1);
    // The target already has "Зала 1" (another id), so only the gym is added.
    await w.dependencies.scheduleRepository.ensureForEvent(TARGET);
    const targetSchedule = (await w.dependencies.scheduleRepository.findByEvent(TARGET))!;
    w.locations.push({
      id: "99999999-9999-4999-8999-999999999999",
      scheduleId: targetSchedule.id,
      name: "Зала 1",
      sortOrder: 0,
      createdAt: new Date(0),
      updatedAt: new Date(0),
    } as ScheduleLocation);
    const a = await w.seedEntry({ title: "А", locationId: hall.id });
    const b = await w.seedEntry({ title: "Б", locationId: gym.id });

    const result = await w.copy({ entryIds: [a.id, b.id] });

    expect(result.locations).toBe(1);
    const targetLocations = w.locations.filter((l) => l.scheduleId === targetSchedule.id);
    expect(targetLocations.map((l) => l.name)).toEqual(["Зала 1", "Физкултурен салон"]);
    const copiedA = w.entries.find((e) => e.title === "А" && e.id !== a.id)!;
    const copiedB = w.entries.find((e) => e.title === "Б" && e.id !== b.id)!;
    expect(copiedA.locationId).toBe("99999999-9999-4999-8999-999999999999");
    expect(copiedB.locationId).toBe(targetLocations[1].id);
  });

  test("chosen Locations are added even when no copied entry uses them", async () => {
    const w = setup();
    const unused = await w.seedLocation("Двор", 0);

    const result = await w.copy({ locationIds: [unused.id] });

    expect(result).toEqual({ entries: 0, locations: 1 });
    expect(w.locations.map((l) => l.name)).toEqual(["Двор", "Двор"]);
  });

  test("copying into the same event is refused", async () => {
    const w = setup();
    await expect(w.copy({ sourceEventId: TARGET })).rejects.toBeInstanceOf(
      ScheduleCopyRefusedError,
    );
  });

  test("an entry id that is not in the source is refused and nothing is written", async () => {
    const w = setup();
    const entry = await w.seedEntry({ title: "Истински" });

    await expect(
      w.copy({
        entryIds: [entry.id, "77777777-7777-4777-8777-777777777777"],
      }),
    ).rejects.toBeInstanceOf(ScheduleCopyRefusedError);
    expect(w.entries.filter((e) => e.title === "Истински")).toHaveLength(1);
  });

  test("a withdrawn entry cannot be copied and is left out of the picker", async () => {
    const w = setup();
    const gone = await w.seedEntry({ title: "Отпада", withdrawnAt: new Date(0) });
    const live = await w.seedEntry({ title: "Остава", hidden: true });

    const source = await w.sourceList();
    expect(source.entries.map((e) => e.title)).toEqual(["Остава"]);
    expect(source.entries[0].hidden).toBe(true);

    await expect(w.copy({ entryIds: [gone.id] })).rejects.toBeInstanceOf(
      ScheduleCopyRefusedError,
    );
    await expect(w.copy({ entryIds: [live.id] })).resolves.toEqual({
      entries: 1,
      locations: 0,
    });
  });

  test("the picker gives Day labels from the source event", async () => {
    const w = setup();
    await w.seedEntry({ date: "2026-10-09", title: "Ден 0" });
    await w.seedEntry({ date: "2026-10-11", title: "Ден 2" });

    const source = await w.sourceList();

    expect(source.entries.map((e) => [e.title, e.dayLabel])).toEqual([
      ["Ден 0", "Ден 0"],
      ["Ден 2", "Ден 2"],
    ]);
  });

  test("an event without a start date cannot be copied between", async () => {
    const w = setup({ sourceStartsAt: null });
    await expect(w.copy({})).rejects.toBeInstanceOf(ScheduleCopyRefusedError);
  });
});
