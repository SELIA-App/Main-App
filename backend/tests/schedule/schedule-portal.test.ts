import { describe, expect, test } from "bun:test";
import {
  createEntryFn,
  setEntryHiddenFn,
  withdrawEntryFn,
} from "../../src/app/schedule/entryFns";
import { ScheduleNotAvailableError } from "../../src/app/schedule/errors";
import {
  findActiveScheduleEventFn,
  getPortalScheduleFn,
} from "../../src/app/schedule/portalFns";
import { updateScheduleFn } from "../../src/app/schedule/scheduleFns";
import type { Registration } from "../../src/core";
import { createScheduleWorld, EVENT_ID, fakeClock, makeEvent } from "./fakes";

const SUBJECT = "user-1";

const registration = (
  participationRole: string,
  overrides: Partial<Registration> = {},
) =>
  ({
    id: crypto.randomUUID(),
    eventId: EVENT_ID,
    logtoSubject: SUBJECT,
    participationRole,
    status: "confirmed",
    ...overrides,
  }) as unknown as Registration;

const body = (input: Record<string, unknown>) =>
  ({
    date: "2026-10-10",
    title: "Запис",
    audiences: [],
    description: "",
    notes: "вътрешна бележка",
    links: [],
    hidden: false,
    ...input,
  }) as never;

type PortalDeps = Parameters<typeof getPortalScheduleFn>[1];

/** A world with one entry per Audience (plus one for everyone) and the given registrations. */
async function portal(registrations: Registration[], visible = true) {
  const clock = fakeClock("2026-10-11T08:00:00Z");
  const world = createScheduleWorld({ clock });
  const dependencies = {
    ...world.dependencies,
    registrationRepository: {
      listBySubject: async (subject: string) =>
        registrations.filter((r) => r.logtoSubject === subject),
    },
  } as never as PortalDeps;
  for (const audiences of [
    [],
    ["students"],
    ["teachers"],
    ["parents"],
    ["chaperones"],
    ["jury"],
    ["staff"],
  ]) {
    await createEntryFn(
      {
        eventId: EVENT_ID,
        input: body({ title: audiences.join("+") || "everyone", audiences }),
      },
      dependencies,
    );
  }
  await updateScheduleFn({ eventId: EVENT_ID, input: { visible } }, dependencies);
  /** The titles a tab shows, sorted (order within a day is not what is tested here). */
  const titles = async (tab = 0) =>
    (
      await getPortalScheduleFn({ eventId: EVENT_ID, subject: SUBJECT }, dependencies)
    ).tabs[tab]!.days.flatMap((d) => d.entries.map((e) => e.title)).sort();
  return { ...world, dependencies, titles };
}

describe("the Portal reader", () => {
  const cases: [string, string][] = [
    ["student", "students"],
    ["teacher", "teachers"],
    ["director", "teachers"],
    ["parent", "parents"],
    ["chaperone", "chaperones"],
    ["driver", "chaperones"],
  ];
  for (const [role, audience] of cases) {
    test(`${role} reads the ${audience} entries and the ones for everyone`, async () => {
      const { titles } = await portal([registration(role)]);
      expect(await titles()).toEqual(["everyone", audience].sort());
    });
  }

  test("several roles read the union of their Audiences", async () => {
    const { titles } = await portal([
      registration("teacher"),
      registration("parent"),
    ]);
    expect(await titles()).toEqual(["everyone", "parents", "teachers"]);
  });

  test("a cancelled registration does not count", async () => {
    const { dependencies } = await portal([
      registration("student", { status: "cancelled_by_participant" }),
      registration("teacher", { status: "cancelled_by_admin" }),
    ]);
    await expect(
      getPortalScheduleFn({ eventId: EVENT_ID, subject: SUBJECT }, dependencies),
    ).rejects.toBeInstanceOf(ScheduleNotAvailableError);
  });

  test("a cancelled role does not widen the Audiences of an active one", async () => {
    const { titles } = await portal([
      registration("student"),
      registration("teacher", { status: "cancelled_by_admin" }),
    ]);
    expect(await titles()).toEqual(["everyone", "students"]);
  });

  test("a registration for another event does not count", async () => {
    const { dependencies } = await portal([
      registration("student", { eventId: crypto.randomUUID() }),
    ]);
    await expect(
      getPortalScheduleFn({ eventId: EVENT_ID, subject: SUBJECT }, dependencies),
    ).rejects.toBeInstanceOf(ScheduleNotAvailableError);
  });

  test("a waitlisted registration reads the Schedule", async () => {
    const { titles } = await portal([
      registration("student", { status: "waitlisted" }),
    ]);
    expect(await titles()).toEqual(["everyone", "students"]);
  });

  test("an invisible Schedule is not available", async () => {
    const { dependencies } = await portal([registration("student")], false);
    await expect(
      getPortalScheduleFn({ eventId: EVENT_ID, subject: SUBJECT }, dependencies),
    ).rejects.toBeInstanceOf(ScheduleNotAvailableError);
  });

  test("hidden, out-of-period and long-withdrawn entries are left out; staff fields are never sent", async () => {
    const { dependencies, entries, clock } = await portal([
      registration("student"),
    ]);
    const everyone = entries.find((e) => e.title === "everyone")!;
    await setEntryHiddenFn(
      {
        eventId: EVENT_ID,
        entryId: everyone.id,
        hidden: true,
        expectedUpdatedAt: everyone.updatedAt,
      },
      dependencies,
    );
    await createEntryFn(
      { eventId: EVENT_ID, input: body({ title: "late", date: "2026-12-01" }) },
      dependencies,
    );
    const withdrawn = await createEntryFn(
      {
        eventId: EVENT_ID,
        input: body({ title: "withdrawn", date: "2026-10-11" }),
      },
      dependencies,
    );
    await withdrawEntryFn(
      {
        eventId: EVENT_ID,
        entryId: withdrawn.id,
        expectedUpdatedAt: withdrawn.updatedAt,
      },
      dependencies,
    );
    const read = async () =>
      (
        await getPortalScheduleFn(
          { eventId: EVENT_ID, subject: SUBJECT },
          dependencies,
        )
      ).tabs[0]!.days.flatMap((d) => d.entries);

    const seen = await read();
    expect(seen.map((e) => e.title).sort()).toEqual(["students", "withdrawn"]);
    expect(seen.find((e) => e.title === "withdrawn")!.withdrawnAt).not.toBeNull();
    for (const entry of seen) {
      expect(entry.notes).toBeUndefined();
      expect(entry.owners).toBeUndefined();
      expect(entry.hidden).toBeUndefined();
    }

    // Once its date has passed the withdrawn entry is gone.
    clock.set("2026-10-12T08:00:00Z");
    expect((await read()).map((e) => e.title)).toEqual(["students"]);
  });
});

describe("the Portal tabs", () => {
  test("a student gets one tab", async () => {
    const { dependencies } = await portal([registration("student")]);
    const view = await getPortalScheduleFn(
      { eventId: EVENT_ID, subject: SUBJECT },
      dependencies,
    );
    expect(view.tabs.map((t) => [t.key, t.label])).toEqual([
      ["mine", "Моята програма"],
    ]);
  });

  for (const role of ["teacher", "director", "parent", "chaperone", "driver"]) {
    test(`${role} also gets the students' programme`, async () => {
      const { dependencies, titles } = await portal([registration(role)]);
      const view = await getPortalScheduleFn(
        { eventId: EVENT_ID, subject: SUBJECT },
        dependencies,
      );
      expect(view.tabs.map((t) => [t.key, t.label])).toEqual([
        ["mine", "Моята програма"],
        ["students", "Програма на учениците"],
      ]);
      expect(await titles(1)).toEqual(["everyone", "students"]);
    });
  }
});

describe("the active-contest hint", () => {
  async function hint(
    registrations: Registration[],
    options: { visible?: boolean; now?: string } = {},
  ) {
    const { dependencies, clock } = await portal(
      registrations,
      options.visible ?? true,
    );
    clock.set(options.now ?? "2026-10-11T08:00:00Z");
    return findActiveScheduleEventFn({ subject: SUBJECT }, dependencies);
  }
  const student = () => [registration("student")];

  test("is the event when it is running today and its Schedule is visible", async () => {
    expect(await hint(student())).toBe(EVENT_ID);
  });

  test("is null outside the event's days, by Sofia date", async () => {
    expect(await hint(student(), { now: "2026-10-09T20:00:00Z" })).toBeNull();
    // 21:30 UTC on the 9th is already the 10th in Sofia.
    expect(await hint(student(), { now: "2026-10-09T21:30:00Z" })).toBe(EVENT_ID);
    expect(await hint(student(), { now: "2026-10-12T20:59:00Z" })).toBe(EVENT_ID);
    expect(await hint(student(), { now: "2026-10-12T21:30:00Z" })).toBeNull();
  });

  test("is null when the Schedule is not visible or the registration is cancelled", async () => {
    expect(await hint(student(), { visible: false })).toBeNull();
    expect(
      await hint([registration("student", { status: "cancelled_by_participant" })]),
    ).toBeNull();
  });

  test("is null when two running events qualify", async () => {
    const clock = fakeClock("2026-10-11T08:00:00Z");
    const world = createScheduleWorld({ clock });
    const other = makeEvent({ id: "22222222-2222-4222-8222-222222222222" });
    const dependencies = {
      ...world.dependencies,
      eventRepository: {
        get: async (id: string) =>
          id === EVENT_ID ? world.event : id === other.id ? other : null,
      },
      scheduleRepository: {
        findByEvent: async () => ({ id: "s", visible: true }),
      },
      registrationRepository: {
        listBySubject: async () => [
          registration("student"),
          registration("student", { eventId: other.id }),
        ],
      },
    } as never as PortalDeps;
    expect(
      await findActiveScheduleEventFn({ subject: SUBJECT }, dependencies),
    ).toBeNull();
  });
});
