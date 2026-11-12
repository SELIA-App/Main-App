import { describe, expect, test } from "bun:test";
import {
  ScheduleAccessDeniedError,
  ScheduleEntryConflictError,
  ScheduleLocationInUseError,
  ScheduleTimelineLockedError,
  InvalidScheduleTimesError,
} from "../../src/app/schedule/errors";
import {
  createEntryFn,
  moveEntryFn,
  purgeEntryFn,
  setEntryHiddenFn,
  updateEntryFn,
  withdrawEntryFn,
} from "../../src/app/schedule/entryFns";
import {
  createLocationFn,
  deleteLocationFn,
  listLocationsFn,
  updateLocationFn,
} from "../../src/app/schedule/locationFns";
import {
  getScheduleFn,
  updateScheduleFn,
} from "../../src/app/schedule/scheduleFns";
import {
  dayLabel,
  schedulePeriod,
} from "../../src/app/schedule/projection";
import { isJuror, isStaff } from "../../src/core";
import {
  createScheduleWorld,
  EVENT_ID,
  fakeClock,
  jurorPrincipal,
  makeEvent,
  plainPrincipal,
  principal,
  staffPrincipal,
} from "./fakes";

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

describe("isStaff", () => {
  test("any backoffice permission but only scoring:jury", () => {
    expect(isStaff(principal("schedule:admin"))).toBe(true);
    expect(isStaff(principal("accommodation:rooms"))).toBe(true);
    expect(isStaff(principal("scoring:jury", "scoring:coordinator"))).toBe(true);
    expect(isStaff(principal("scoring:jury"))).toBe(false);
    expect(isStaff(principal())).toBe(false);
    expect(isStaff(principal("service:read-registrations"))).toBe(false);
  });

  test("a juror holds scoring:jury and nothing that makes them Staff", () => {
    expect(isJuror(principal("scoring:jury"))).toBe(true);
    expect(isJuror(principal("scoring:jury", "events:admin"))).toBe(false);
    expect(isJuror(principal())).toBe(false);
  });
});

describe("period and Day labels", () => {
  const event = makeEvent();

  test("runs from registration opening to the end plus 7 days (Sofia dates)", () => {
    expect(schedulePeriod(event)).toEqual({ from: "2026-09-01", to: "2026-10-19" });
  });

  test("falls back to the start when registration opening is null", () => {
    expect(
      schedulePeriod(makeEvent({ registrationOpensAt: null })),
    ).toEqual({ from: "2026-10-10", to: "2026-10-19" });
  });

  test("has no period without event dates", () => {
    expect(
      schedulePeriod(makeEvent({ startsAt: null, endsAt: null, registrationOpensAt: null })),
    ).toBeNull();
  });

  test("labels Ден 0, Ден 1…N and nothing else", () => {
    expect(dayLabel(event, "2026-10-09")).toBe("Ден 0");
    expect(dayLabel(event, "2026-10-10")).toBe("Ден 1");
    expect(dayLabel(event, "2026-10-12")).toBe("Ден 3");
    expect(dayLabel(event, "2026-10-13")).toBeNull();
    expect(dayLabel(event, "2026-10-08")).toBeNull();
  });

  test("a date is a Sofia date: 23:30 UTC belongs to the next day", () => {
    const late = makeEvent({ startsAt: new Date("2026-10-09T22:30:00Z") });
    expect(dayLabel(late, "2026-10-10")).toBe("Ден 1");
  });

  test("an entry outside the period is kept and flagged", async () => {
    const { dependencies } = createScheduleWorld();
    await createEntryFn(
      { eventId: EVENT_ID, actor: "staff-1", input: body({ date: "2026-11-30" }) },
      dependencies,
    );
    await createEntryFn(
      { eventId: EVENT_ID, actor: "staff-1", input: body({ date: "2026-10-10" }) },
      dependencies,
    );
    const view = await getScheduleFn(
      { eventId: EVENT_ID, principal: staffPrincipal },
      dependencies,
    );
    expect(view.days.map((d) => [d.date, d.label, d.outOfPeriod])).toEqual([
      ["2026-10-10", "Ден 1", false],
      ["2026-11-30", null, true],
    ]);
  });

  test("a juror does not see entries outside the period; Staff do (flagged)", async () => {
    const { dependencies } = createScheduleWorld();
    await createEntryFn(
      { eventId: EVENT_ID, actor: "staff-1", input: body({ date: "2026-11-30" }) },
      dependencies,
    );
    await createEntryFn(
      { eventId: EVENT_ID, actor: "staff-1", input: body({ date: "2026-10-10" }) },
      dependencies,
    );
    await updateScheduleFn({ eventId: EVENT_ID, input: { visible: true } }, dependencies);

    const juror = await getScheduleFn(
      { eventId: EVENT_ID, principal: jurorPrincipal },
      dependencies,
    );
    expect(juror.days.map((d) => [d.date, d.outOfPeriod])).toEqual([
      ["2026-10-10", false],
    ]);

    const staff = await getScheduleFn(
      { eventId: EVENT_ID, principal: staffPrincipal },
      dependencies,
    );
    expect(staff.days.map((d) => [d.date, d.outOfPeriod])).toEqual([
      ["2026-10-10", false],
      ["2026-11-30", true],
    ]);
  });
});

describe("projection per reader", () => {
  async function populated() {
    const world = createScheduleWorld();
    const { dependencies } = world;
    const add = (input: Record<string, unknown>) =>
      createEntryFn({ eventId: EVENT_ID, actor: "staff-1", input: body(input) }, dependencies);
    await add({ title: "За всички", notes: "бележка" });
    await add({ title: "Само жури", audiences: ["jury"] });
    await add({ title: "Само ученици", audiences: ["students"] });
    await add({ title: "Скрит", hidden: true });
    await add({ title: "Без час", date: "2026-10-11" });
    await add({ title: "Късен", date: "2026-10-11", startTime: "10:00" });
    await add({ title: "Ранен", date: "2026-10-11", startTime: "09:00", endTime: "10:00" });
    await updateScheduleFn({ eventId: EVENT_ID, input: { visible: true } }, dependencies);
    const titles = async (p = staffPrincipal) =>
      (await getScheduleFn({ eventId: EVENT_ID, principal: p }, dependencies)).days
        .flatMap((d) => d.entries.map((e) => e.title));
    return { ...world, add, titles };
  }

  test("Staff see everything, hidden included, with notes and owners", async () => {
    const { titles, dependencies } = await populated();
    expect(await titles()).toEqual([
      "За всички",
      "Само жури",
      "Само ученици",
      "Скрит",
      "Без час",
      "Ранен",
      "Късен",
    ]);
    const view = await getScheduleFn(
      { eventId: EVENT_ID, principal: staffPrincipal },
      dependencies,
    );
    const first = view.days[0]!.entries.find((e) => e.title === "За всички")!;
    expect(first.notes).toBe("бележка");
    expect(first.owners).toEqual([]);
    expect(view.days[0]!.entries.find((e) => e.title === "Скрит")!.hidden).toBe(true);
    expect(view.staff).toBe(true);
    expect(view.canEdit).toBe(true);
  });

  test("untimed entries come first in a day, then by start", async () => {
    const { dependencies } = await populated();
    const view = await getScheduleFn(
      { eventId: EVENT_ID, principal: staffPrincipal },
      dependencies,
    );
    expect(view.days[1]!.entries.map((e) => e.title)).toEqual([
      "Без час",
      "Ранен",
      "Късен",
    ]);
  });

  test("Staff without schedule:admin read but cannot edit", async () => {
    const { dependencies } = await populated();
    const view = await getScheduleFn(
      { eventId: EVENT_ID, principal: principal("accommodation:rooms") },
      dependencies,
    );
    expect(view.staff).toBe(true);
    expect(view.canEdit).toBe(false);
  });

  test("the notes are for the event's team and whoever edits the Schedule", async () => {
    const notesFor = async (team: string[], scopes: string[]) => {
      const world = createScheduleWorld({ team });
      await createEntryFn(
        { eventId: EVENT_ID, actor: "staff-1", input: body({ notes: "бележка" }) },
        world.dependencies,
      );
      const view = await getScheduleFn(
        { eventId: EVENT_ID, principal: principal(...scopes) },
        world.dependencies,
      );
      return view.days[0]!.entries[0]!.notes;
    };
    // The caller is `user-1`.
    expect(await notesFor(["staff-1"], ["accommodation:rooms"])).toBeUndefined();
    expect(await notesFor(["staff-1", "user-1"], ["accommodation:rooms"])).toBe("бележка");
    expect(await notesFor(["staff-1"], ["schedule:admin"])).toBe("бележка");
  });

  test("only whoever edits the Schedule sees Overlaps", async () => {
    const world = createScheduleWorld({ team: ["staff-1"] });
    const owned = (title: string, startTime: string, endTime: string) =>
      createEntryFn(
        {
          eventId: EVENT_ID,
          actor: "staff-1",
          input: body({ title, startTime, endTime, owners: [{ subject: "staff-1", task: "" }] }),
        },
        world.dependencies,
      );
    const a = await owned("A", "10:00", "11:00");
    await owned("B", "10:30", "11:30");
    const overlapsAs = async (p: ReturnType<typeof principal>) =>
      (await getScheduleFn({ eventId: EVENT_ID, principal: p }, world.dependencies))
        .days[0]!.entries.find((e) => e.title === "B")!.owners![0]!.overlapsWith;
    expect(await overlapsAs(staffPrincipal)).toEqual([a.id]);
    expect(await overlapsAs(principal("accommodation:rooms"))).toEqual([]);
  });

  test("a juror sees entries for the jury or everyone, without staff fields", async () => {
    const { titles, dependencies } = await populated();
    expect(await titles(jurorPrincipal)).toEqual(["За всички", "Само жури", "Скрит", "Без час", "Ранен", "Късен"]);
    const view = await getScheduleFn(
      { eventId: EVENT_ID, principal: jurorPrincipal },
      dependencies,
    );
    const entry = view.days[0]!.entries[0]!;
    expect(entry.notes).toBeUndefined();
    expect(entry.owners).toBeUndefined();
    expect(entry.hidden).toBeUndefined();
    expect(view.staff).toBe(false);
    expect(view.canEdit).toBe(false);
    expect(view.locations).toEqual([]);
  });

  test("a juror sees hidden entries for the jury or everyone, flagged, but not hidden ones for others", async () => {
    const { add, dependencies } = await populated();
    await add({ title: "Скрит за жури", audiences: ["jury"], hidden: true });
    await add({ title: "Скрит за ученици", audiences: ["students"], hidden: true });
    const view = await getScheduleFn({ eventId: EVENT_ID, principal: jurorPrincipal }, dependencies);
    const entries = view.days.flatMap((d) => d.entries);
    expect(entries.map((e) => [e.title, e.hidden])).toEqual([
      ["За всички", undefined],
      ["Само жури", undefined],
      ["Скрит", true],
      ["Скрит за жури", true],
      ["Без час", undefined],
      ["Ранен", undefined],
      ["Късен", undefined],
    ]);
  });

  test("while the Schedule is not visible a juror still sees their entries and Staff everything", async () => {
    const { titles, dependencies } = await populated();
    await updateScheduleFn({ eventId: EVENT_ID, input: { visible: false } }, dependencies);
    expect(await titles(jurorPrincipal)).toEqual(["За всички", "Само жури", "Скрит", "Без час", "Ранен", "Късен"]);
    expect((await titles()).length).toBe(7);
  });

  test("a juror opening an event without a Schedule sees an empty one and creates nothing", async () => {
    const { dependencies } = createScheduleWorld();
    const view = await getScheduleFn(
      { eventId: EVENT_ID, principal: jurorPrincipal },
      dependencies,
    );
    expect(view).toMatchObject({ id: null, visible: false, days: [] });
    expect(await dependencies.scheduleRepository.findByEvent(EVENT_ID)).toBeNull();
  });

  test("a caller who is neither Staff nor a juror is refused", async () => {
    const { dependencies } = await populated();
    await expect(
      getScheduleFn({ eventId: EVENT_ID, principal: plainPrincipal }, dependencies),
    ).rejects.toBeInstanceOf(ScheduleAccessDeniedError);
  });
});

describe("withdrawn entries", () => {
  test("stay visible to readers until their date has passed", async () => {
    const clock = fakeClock("2026-10-10T08:00:00Z");
    const { dependencies } = createScheduleWorld({ clock });
    const entry = await createEntryFn(
      { eventId: EVENT_ID, actor: "staff-1", input: body({ date: "2026-10-10" }) },
      dependencies,
    );
    await updateScheduleFn({ eventId: EVENT_ID, input: { visible: true } }, dependencies);
    await withdrawEntryFn(
      { eventId: EVENT_ID, actor: "staff-1", entryId: entry.id, expectedUpdatedAt: entry.updatedAt },
      dependencies,
    );
    const read = async (p = jurorPrincipal) =>
      (await getScheduleFn({ eventId: EVENT_ID, principal: p }, dependencies))
        .days.flatMap((d) => d.entries);

    // On its date: still there, struck through.
    const [shown] = await read();
    expect(shown!.withdrawnAt).not.toBeNull();
    expect(shown!.mark).toBeNull();

    // Sofia's midnight passes (21:00Z the evening before): gone for the juror…
    clock.set("2026-10-10T21:00:00Z");
    expect(await read()).toEqual([]);
    // …but Staff still see it, to restore or purge.
    expect((await read(staffPrincipal)).length).toBe(1);
  });

  test("only a withdrawn entry can be purged", async () => {
    const { dependencies } = createScheduleWorld();
    const entry = await createEntryFn(
      { eventId: EVENT_ID, actor: "staff-1", input: body({}) },
      dependencies,
    );
    await expect(
      purgeEntryFn(
        { eventId: EVENT_ID, entryId: entry.id, expectedUpdatedAt: entry.updatedAt },
        dependencies,
      ),
    ).rejects.toThrow("не е отпаднал");
    const withdrawn = await withdrawEntryFn(
      { eventId: EVENT_ID, actor: "staff-1", entryId: entry.id, expectedUpdatedAt: entry.updatedAt },
      dependencies,
    );
    await purgeEntryFn(
      { eventId: EVENT_ID, entryId: entry.id, expectedUpdatedAt: withdrawn.updatedAt },
      dependencies,
    );
    const view = await getScheduleFn(
      { eventId: EVENT_ID, principal: staffPrincipal },
      dependencies,
    );
    expect(view.days).toEqual([]);
  });
});

describe("optimistic locking", () => {
  test("a write with a stale updatedAt is refused with 409", async () => {
    const { dependencies } = createScheduleWorld();
    const entry = await createEntryFn(
      { eventId: EVENT_ID, actor: "staff-1", input: body({}) },
      dependencies,
    );
    await updateEntryFn(
      {
        eventId: EVENT_ID,
        actor: "staff-1",
        entryId: entry.id,
        input: { expectedUpdatedAt: entry.updatedAt, title: "Първи" } as never,
      },
      dependencies,
    );
    const stale = updateEntryFn(
      {
        eventId: EVENT_ID,
        actor: "staff-1",
        entryId: entry.id,
        input: { expectedUpdatedAt: entry.updatedAt, title: "Втори" } as never,
      },
      dependencies,
    );
    await expect(stale).rejects.toBeInstanceOf(ScheduleEntryConflictError);
    await expect(stale).rejects.toMatchObject({
      status: 409,
      message: "Записът е променен от друг, отвори го наново",
    });
  });

  test("hide, withdraw and purge are guarded too", async () => {
    const { dependencies } = createScheduleWorld();
    const entry = await createEntryFn(
      { eventId: EVENT_ID, actor: "staff-1", input: body({}) },
      dependencies,
    );
    const stale = new Date(entry.updatedAt.getTime() - 1);
    await expect(
      setEntryHiddenFn(
        { eventId: EVENT_ID, actor: "staff-1", entryId: entry.id, hidden: true, expectedUpdatedAt: stale },
        dependencies,
      ),
    ).rejects.toBeInstanceOf(ScheduleEntryConflictError);
    await expect(
      withdrawEntryFn(
        { eventId: EVENT_ID, actor: "staff-1", entryId: entry.id, expectedUpdatedAt: stale },
        dependencies,
      ),
    ).rejects.toBeInstanceOf(ScheduleEntryConflictError);
  });

  test("an end time needs a start and must come after it, also against stored times", async () => {
    const { dependencies } = createScheduleWorld();
    const entry = await createEntryFn(
      { eventId: EVENT_ID, actor: "staff-1", input: body({ startTime: "10:00" }) },
      dependencies,
    );
    await expect(
      updateEntryFn(
        {
          eventId: EVENT_ID,
          actor: "staff-1",
          entryId: entry.id,
          input: { expectedUpdatedAt: entry.updatedAt, endTime: "09:00" } as never,
        },
        dependencies,
      ),
    ).rejects.toBeInstanceOf(InvalidScheduleTimesError);
  });
});

describe("timeline lock", () => {
  test("refuses moves while locked and allows them after unlocking", async () => {
    const { dependencies } = createScheduleWorld();
    const entry = await createEntryFn(
      { eventId: EVENT_ID, actor: "staff-1", input: body({ startTime: "09:00", endTime: "10:00" }) },
      dependencies,
    );
    await updateScheduleFn({ eventId: EVENT_ID, input: { timelineLocked: true } }, dependencies);
    const move = (expectedUpdatedAt: Date) =>
      moveEntryFn(
        {
          eventId: EVENT_ID,
          actor: "staff-1",
          entryId: entry.id,
          input: {
            expectedUpdatedAt,
            date: "2026-10-11",
            startTime: "11:00",
            endTime: "12:00",
          },
        },
        dependencies,
      );
    await expect(move(entry.updatedAt)).rejects.toBeInstanceOf(ScheduleTimelineLockedError);
    await updateScheduleFn({ eventId: EVENT_ID, input: { timelineLocked: false } }, dependencies);
    const moved = await move(entry.updatedAt);
    expect([moved.date, moved.startTime, moved.endTime]).toEqual(["2026-10-11", "11:00", "12:00"]);
  });
});

describe("locations", () => {
  test("a Location in use cannot be deleted and reports its usage", async () => {
    const { dependencies } = createScheduleWorld();
    const location = await createLocationFn(
      { eventId: EVENT_ID, input: { name: "Зала 1" } },
      dependencies,
    );
    await createEntryFn(
      { eventId: EVENT_ID, actor: "staff-1", input: body({ locationId: location.id }) },
      dependencies,
    );
    await createEntryFn(
      { eventId: EVENT_ID, actor: "staff-1", input: body({ locationId: location.id, title: "Втори" }) },
      dependencies,
    );
    const attempt = deleteLocationFn(
      { eventId: EVENT_ID, locationId: location.id },
      dependencies,
    );
    await expect(attempt).rejects.toBeInstanceOf(ScheduleLocationInUseError);
    await expect(attempt).rejects.toMatchObject({ status: 409, usage: 2 });
  });

  test("an unused Location is deleted; renaming shows the new name on entries", async () => {
    const { dependencies } = createScheduleWorld();
    const used = await createLocationFn({ eventId: EVENT_ID, input: { name: "Зала 1" } }, dependencies);
    const unused = await createLocationFn({ eventId: EVENT_ID, input: { name: "Фоайе" } }, dependencies);
    await createEntryFn({ eventId: EVENT_ID, actor: "staff-1", input: body({ locationId: used.id }) }, dependencies);
    await updateLocationFn(
      { eventId: EVENT_ID, locationId: used.id, input: { name: "Голяма зала" } },
      dependencies,
    );
    await deleteLocationFn({ eventId: EVENT_ID, locationId: unused.id }, dependencies);

    const view = await getScheduleFn({ eventId: EVENT_ID, principal: staffPrincipal }, dependencies);
    expect(view.days[0]!.entries[0]!.locationName).toBe("Голяма зала");
    const list = await listLocationsFn({ eventId: EVENT_ID, principal: staffPrincipal }, dependencies);
    expect(list.map((l) => [l.name, l.usage])).toEqual([["Голяма зала", 1]]);
  });

  test("an entry cannot point at a Location from another Schedule", async () => {
    const { dependencies } = createScheduleWorld();
    await expect(
      createEntryFn(
        { eventId: EVENT_ID, actor: "staff-1", input: body({ locationId: "99999999-9999-4999-8999-999999999999" }) },
        dependencies,
      ),
    ).rejects.toMatchObject({ status: 400 });
  });

  test("a juror cannot list Locations", async () => {
    const { dependencies } = createScheduleWorld();
    await expect(
      listLocationsFn({ eventId: EVENT_ID, principal: jurorPrincipal }, dependencies),
    ).rejects.toBeInstanceOf(ScheduleAccessDeniedError);
  });
});

