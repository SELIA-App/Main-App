import { createInMemoryScheduleCache } from "../../src/infrastructure/cache/in-memory-schedule-cache";
import type { ScheduleDependencies } from "../../src/app/schedule/scheduleFns";
import type { NameDirectory } from "../../src/app/shared/personNames";
import type {
  Event,
  ParticipantProfile,
  Principal,
  Schedule,
  ScheduleEntry,
  ScheduleEntryChange,
  ScheduleEntryOwner,
  ScheduleLocation,
} from "../../src/core";

export const EVENT_ID = "11111111-1111-4111-8111-111111111111";

/** A clock the test moves by hand. */
export function fakeClock(start = "2026-10-01T08:00:00Z") {
  let current = new Date(start);
  return {
    now: () => new Date(current),
    set(iso: string) {
      current = new Date(iso);
    },
    advance(ms: number) {
      current = new Date(current.getTime() + ms);
    },
  };
}

export const MINUTE = 60 * 1000;
export const HOUR = 60 * MINUTE;

export function makeEvent(overrides: Partial<Event> = {}): Event {
  return {
    id: EVENT_ID,
    name: "SELIA 2026",
    shortName: "SELIA",
    slug: "selia-2026",
    eventTypeId: null,
    status: "open",
    startsAt: new Date("2026-10-10T07:00:00Z"),
    endsAt: new Date("2026-10-12T15:00:00Z"),
    registrationOpensAt: new Date("2026-09-01T07:00:00Z"),
    registrationClosesAt: null,
    currentPhaseId: null,
    createdAt: new Date(0),
    updatedAt: new Date(0),
    ...overrides,
  };
}

/**
 * In-memory repositories with the behaviour the use-cases rely on: `update`
 * stamps a fresh, strictly increasing `updatedAt` (like the real database
 * service), and a Location in use refuses nothing by itself (the use-case
 * checks usage first).
 */
export function createScheduleWorld(
  options: {
    event?: Event;
    clock?: ReturnType<typeof fakeClock>;
    /** The event's Team members, the only accounts the fake directory knows (default: `staff-1`). */
    team?: string[];
  } = {},
) {
  const clock = options.clock ?? fakeClock();
  const team = options.team ?? ["staff-1"];
  const event = options.event ?? makeEvent();
  let schedule: Schedule | null = null;
  const locations: ScheduleLocation[] = [];
  const entries: ScheduleEntry[] = [];
  let owners: ScheduleEntryOwner[] = [];
  let changes: ScheduleEntryChange[] = [];
  let seq = 0;
  let tick = 0;
  const id = () => `00000000-0000-4000-8000-${String(++seq).padStart(12, "0")}`;
  const stamp = () => new Date(Date.UTC(2026, 0, 1) + ++tick);

  const scheduleCache = createInMemoryScheduleCache();
  const dependencies = {
    clock,
    eventRepository: {
      get: async (eventId: string) => (eventId === event.id ? event : null),
    },
    scheduleRepository: {
      findByEvent: async () => schedule,
      ensureForEvent: async (eventId: string) => {
        schedule ??= {
          id: id(),
          eventId,
          visible: false,
          timelineLocked: false,
          createdAt: stamp(),
          updatedAt: stamp(),
        };
        return schedule;
      },
      update: async (_id: string, patch: Partial<Schedule>) => {
        schedule = { ...schedule!, ...patch, updatedAt: stamp() };
        return schedule;
      },
    },
    scheduleLocationRepository: {
      get: async (locationId: string) =>
        locations.find((l) => l.id === locationId) ?? null,
      listBySchedule: async () => [...locations],
      create: async (input: Omit<ScheduleLocation, "id" | "createdAt" | "updatedAt">) => {
        const row = { ...input, id: id(), createdAt: stamp(), updatedAt: stamp() };
        locations.push(row);
        return row;
      },
      update: async (locationId: string, patch: Partial<ScheduleLocation>) => {
        const row = locations.find((l) => l.id === locationId);
        if (!row) return null;
        Object.assign(row, patch, { updatedAt: stamp() });
        return row;
      },
      delete: async (locationId: string) => {
        locations.splice(locations.findIndex((l) => l.id === locationId), 1);
      },
    },
    scheduleEntryRepository: {
      get: async (entryId: string) => entries.find((e) => e.id === entryId) ?? null,
      listBySchedule: async () => [...entries],
      listByDate: async (_scheduleId: string, date: string) =>
        entries.filter((e) => e.date === date),
      countByLocation: async (locationId: string) =>
        entries.filter((e) => e.locationId === locationId).length,
      create: async (input: Omit<ScheduleEntry, "id" | "createdAt" | "updatedAt">) => {
        const row = { ...input, id: id(), createdAt: stamp(), updatedAt: stamp() };
        entries.push(row);
        return row;
      },
      update: async (entryId: string, patch: Partial<ScheduleEntry>) => {
        const row = entries.find((e) => e.id === entryId);
        if (!row) return null;
        Object.assign(row, patch, { updatedAt: stamp() });
        return row;
      },
      delete: async (entryId: string) => {
        entries.splice(entries.findIndex((e) => e.id === entryId), 1);
        owners = owners.filter((o) => o.entryId !== entryId);
        changes = changes.filter((c) => c.entryId !== entryId);
      },
    },
    scheduleEntryOwnerRepository: {
      listByEntries: async (entryIds: string[]) =>
        owners.filter((o) => entryIds.includes(o.entryId)),
      replaceForEntry: async (
        entryId: string,
        next: { subject: string; task: string }[],
      ) => {
        owners = [
          ...owners.filter((o) => o.entryId !== entryId),
          ...next.map((o, sortOrder) => ({
            entryId,
            ownerSubject: o.subject,
            task: o.task,
            sortOrder,
          })),
        ];
      },
    },
    scheduleEntryChangeRepository: {
      record: async (input: Omit<ScheduleEntryChange, "id" | "createdAt">) => {
        changes.push({ ...input, id: id(), createdAt: stamp() });
      },
      listByEntry: async (entryId: string) =>
        changes.filter((c) => c.entryId === entryId),
    },
    participantDirectory: fakeNameDirectory(team),
    eventTeamRepository: {
      listByEvent: async (eventId: string) =>
        team.map((memberSubject) => ({
          eventId,
          memberSubject,
          addedBy: "staff-1",
          createdAt: new Date(0),
        })),
    },
    scheduleCache,
  } as unknown as ScheduleDependencies & { participantDirectory: NameDirectory };

  // The fakes hand out their stored rows, so a cached snapshot would go stale
  // silently. Every write therefore clears the cache, as the HTTP layer does.
  for (const repo of [
    dependencies.scheduleRepository,
    dependencies.scheduleLocationRepository,
    dependencies.scheduleEntryRepository,
    dependencies.scheduleEntryOwnerRepository,
  ] as unknown as Record<string, (...args: unknown[]) => Promise<unknown>>[]) {
    for (const method of ["create", "update", "delete", "replaceForEntry", "ensureForEvent"]) {
      const original = repo[method];
      if (!original) continue;
      repo[method] = async (...args: unknown[]) => {
        const result = await original.apply(repo, args);
        scheduleCache.invalidate(EVENT_ID);
        return result;
      };
    }
  }

  return { dependencies, clock, event, entries, locations };
}

/** A directory that knows only the given subjects; records each profile lookup. */
export function fakeNameDirectory(subjects: string[]) {
  const looked: string[] = [];
  const directory: NameDirectory & { looked: string[] } = {
    looked,
    ensureAllIds: async () => {},
    findById: async (id: string) => {
      looked.push(id);
      return subjects.includes(id)
        ? ({
            id,
            name: `Име ${id}`,
            email: `${id}@example.test`,
            username: id,
          } as unknown as ParticipantProfile)
        : null;
    },
  };
  return directory;
}

export const principal = (...scopes: string[]): Principal => ({
  type: "user",
  subject: "user-1",
  scopes,
});

export const staffPrincipal = principal("schedule:admin");
export const jurorPrincipal = principal("scoring:jury");
export const plainPrincipal = principal();
