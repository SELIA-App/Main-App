import { describe, expect, test } from "bun:test";
import {
  ScheduleAccessDeniedError,
} from "../../src/app/schedule/errors";
import {
  createEntryFn,
  updateEntryFn,
  withdrawEntryFn,
} from "../../src/app/schedule/entryFns";
import { getScheduleFn, updateScheduleFn } from "../../src/app/schedule/scheduleFns";
import { getMyTasksFn } from "../../src/app/schedule/taskFns";
import {
  createScheduleWorld,
  EVENT_ID,
  fakeClock,
  fakeNameDirectory,
  jurorPrincipal,
  plainPrincipal,
  staffPrincipal,
} from "./fakes";

const DATE = "2026-10-10";
const body = (input: Record<string, unknown>) =>
  ({
    date: DATE,
    title: "Запис",
    audiences: [],
    description: "",
    notes: "",
    owners: [],
    links: [],
    hidden: false,
    ...input,
  }) as never;

/** The caller (`staffPrincipal`) is `user-1`; the others are Staff too. */
const STAFF = ["user-1", "staff-2", "staff-3"];

function setup(clockStart = "2026-10-01T08:00:00Z") {
  const world = createScheduleWorld({ team: STAFF, clock: fakeClock(clockStart) });
  const { dependencies } = world;
  const add = async (input: Record<string, unknown>) =>
    createEntryFn({ eventId: EVENT_ID, actor: "staff-1", input: body(input) }, dependencies);
  /** Sets the Owners, carrying the entry's latest `updatedAt`. */
  const own = async (
    entry: { id: string; updatedAt: Date },
    owners: { subject: string; task: string }[],
  ) =>
    updateEntryFn(
      {
        eventId: EVENT_ID,
        actor: "staff-1",
        entryId: entry.id,
        input: { expectedUpdatedAt: entry.updatedAt, owners },
      },
      dependencies,
    );
  const read = (principal = staffPrincipal) =>
    getScheduleFn({ eventId: EVENT_ID, principal }, dependencies);
  const withdraw = (entry: { id: string; updatedAt: Date }) =>
    withdrawEntryFn(
      { eventId: EVENT_ID, actor: "staff-1", entryId: entry.id, expectedUpdatedAt: entry.updatedAt },
      dependencies,
    );
  return { ...world, dependencies, add, own, read, withdraw };
}

const ownerOf = (view: Awaited<ReturnType<typeof getScheduleFn>>, title: string) =>
  view.days
    .flatMap((d) => d.entries)
    .find((e) => e.title === title)!;

/** The Owners of the entry with `title` (Staff views always carry them). */
const ownersOf = (view: Awaited<ReturnType<typeof getScheduleFn>>, title: string) =>
  ownerOf(view, title).owners ?? [];

describe("Owner names and overlaps in the projection", () => {
  test("each Owner carries the name from the directory", async () => {
    const { add, own, read } = setup();
    const a = await add({ title: "A" });
    await own(a, [
      { subject: "user-1", task: "Води" },
      { subject: "staff-2", task: "Помага" },
    ]);
    const view = await read();
    expect(ownerOf(view, "A").owners).toEqual([
      { subject: "user-1", name: "Име user-1", task: "Води", overlapsWith: [] },
      { subject: "staff-2", name: "Име staff-2", task: "Помага", overlapsWith: [] },
    ]);
  });

  test("an Owner the directory no longer knows has a null name", async () => {
    const { add, own, dependencies } = setup();
    const a = await add({ title: "A" });
    await own(a, [{ subject: "staff-2", task: "Помага" }]);
    const view = await getScheduleFn(
      { eventId: EVENT_ID, principal: staffPrincipal },
      {
        ...dependencies,
        participantDirectory: fakeNameDirectory(["user-1"]),
      },
    );
    expect(ownersOf(view, "A")[0]).toMatchObject({
      subject: "staff-2",
      name: null,
    });
  });

  test("overlaps: same Owner, same date, timed, intersecting; back to back is not one", async () => {
    const { add, own, read } = setup();
    const a = await add({ title: "A", startTime: "10:00", endTime: "11:00" });
    const b = await add({ title: "B", startTime: "10:30", endTime: "12:00" });
    const c = await add({ title: "C", startTime: "11:00", endTime: "12:00" });
    const other = await add({ title: "Чужд", startTime: "10:30", endTime: "11:30" });
    const nextDay = await add({
      title: "Утре",
      date: "2026-10-11",
      startTime: "10:30",
      endTime: "11:30",
    });
    await own(a, [{ subject: "user-1", task: "A" }]);
    await own(b, [{ subject: "user-1", task: "B" }]);
    await own(c, [{ subject: "user-1", task: "C" }]);
    await own(other, [{ subject: "staff-2", task: "X" }]);
    await own(nextDay, [{ subject: "user-1", task: "Утре" }]);

    const view = await read();
    const overlapsOf = (title: string) => ownersOf(view, title)[0]!.overlapsWith;
    expect(overlapsOf("A")).toEqual([b.id]);
    expect(overlapsOf("B")).toEqual([a.id, c.id]);
    expect(overlapsOf("C")).toEqual([b.id]);
    expect(overlapsOf("Чужд")).toEqual([]);
    expect(overlapsOf("Утре")).toEqual([]);
  });

  test("a start-only entry is a point: it overlaps only what strictly contains it", async () => {
    const { add, own, read } = setup();
    const big = await add({ title: "Голям", startTime: "10:30", endTime: "12:00" });
    const point = await add({ title: "Точка", startTime: "11:00" });
    const edge = await add({ title: "Ръб", startTime: "10:30" });
    await own(big, [{ subject: "user-1", task: "" }]);
    await own(point, [{ subject: "user-1", task: "" }]);
    await own(edge, [{ subject: "user-1", task: "" }]);

    const view = await read();
    expect(ownersOf(view, "Точка")[0]!.overlapsWith).toEqual([big.id]);
    expect(ownersOf(view, "Ръб")[0]!.overlapsWith).toEqual([]);
    expect(ownersOf(view, "Голям")[0]!.overlapsWith).toEqual([point.id]);
  });

  test("withdrawn entries are left out of overlaps, hidden ones are not", async () => {
    const { add, own, read, withdraw } = setup();
    const a = await add({ title: "A", startTime: "10:00", endTime: "11:00" });
    const gone = await add({ title: "Отпада", startTime: "10:30", endTime: "11:30" });
    const secret = await add({
      title: "Скрит",
      startTime: "10:15",
      endTime: "10:45",
      hidden: true,
    });
    await own(a, [{ subject: "user-1", task: "" }]);
    await own(gone, [{ subject: "user-1", task: "" }]);
    await own(secret, [{ subject: "user-1", task: "" }]);
    const before = await read();
    const goneRow = before.days.flatMap((d) => d.entries).find((e) => e.id === gone.id)!;
    await withdraw(goneRow);

    const view = await read();
    expect(ownersOf(view, "A")[0]!.overlapsWith).toEqual([secret.id]);
    expect(ownersOf(view, "Отпада")[0]!.overlapsWith).toEqual([]);
  });

  test("the write response carries the same names and overlaps", async () => {
    const { add, own } = setup();
    const a = await add({ title: "A", startTime: "10:00", endTime: "11:00" });
    await own(a, [{ subject: "user-1", task: "" }]);
    const b = await add({ title: "B", startTime: "10:30", endTime: "12:00" });
    const updated = await own(b, [{ subject: "user-1", task: "Б" }]);
    expect(updated.owners).toEqual([
      { subject: "user-1", name: "Име user-1", task: "Б", overlapsWith: [a.id] },
    ]);
  });

  test("a juror never sees Owners at all", async () => {
    const { add, own, dependencies } = setup();
    const a = await add({ title: "A", audiences: [] });
    await own(a, [{ subject: "user-1", task: "" }]);
    await updateScheduleFn({ eventId: EVENT_ID, input: { visible: true } }, dependencies);
    const juror = await getScheduleFn(
      { eventId: EVENT_ID, principal: jurorPrincipal },
      dependencies,
    );
    expect(juror.days.flatMap((d) => d.entries).map((e) => e.owners)).toEqual([undefined]);
  });
});

describe("my tasks", () => {
  test("a juror and a plain caller are refused with 403", async () => {
    const { dependencies } = setup();
    for (const principal of [jurorPrincipal, plainPrincipal]) {
      await expect(
        getMyTasksFn({ eventId: EVENT_ID, principal }, dependencies),
      ).rejects.toBeInstanceOf(ScheduleAccessDeniedError);
    }
  });

  test("returns only the caller's entries, by date then time, untimed first", async () => {
    const { add, own, dependencies } = setup();
    const late = await add({ title: "Късен", startTime: "11:00", endTime: "12:00" });
    const untimed = await add({ title: "Без час" });
    const early = await add({ title: "Ранен", startTime: "09:00", endTime: "10:00" });
    const nextDay = await add({ title: "Утре", date: "2026-10-11" });
    const notMine = await add({ title: "Чужд", startTime: "09:00" });
    await own(late, [{ subject: "user-1", task: "Късно" }]);
    await own(untimed, [{ subject: "user-1", task: "Общо" }]);
    await own(early, [{ subject: "user-1", task: "Рано" }]);
    await own(nextDay, [{ subject: "user-1", task: "Утре" }]);
    await own(notMine, [{ subject: "staff-2", task: "" }]);

    const result = await getMyTasksFn(
      { eventId: EVENT_ID, principal: staffPrincipal },
      dependencies,
    );
    expect(result.days.map((d) => [d.date, d.dayLabel])).toEqual([
      ["2026-10-10", "Ден 1"],
      ["2026-10-11", "Ден 2"],
    ]);
    expect(result.days[0]!.entries.map((e) => [e.title, e.task])).toEqual([
      ["Без час", "Общо"],
      ["Ранен", "Рано"],
      ["Късен", "Късно"],
    ]);
    expect(result.days[1]!.entries.map((e) => e.title)).toEqual(["Утре"]);
  });

  test("entries carry their flags, location, and the entries they overlap", async () => {
    const { add, own, dependencies } = setup();
    const a = await add({ title: "A", startTime: "10:00", endTime: "11:00", hidden: true });
    const b = await add({ title: "B", startTime: "10:30", endTime: "12:00" });
    await own(a, [{ subject: "user-1", task: "Първа" }]);
    await own(b, [{ subject: "user-1", task: "Втора" }]);
    const result = await getMyTasksFn(
      { eventId: EVENT_ID, principal: staffPrincipal },
      dependencies,
    );
    const [first] = result.days[0]!.entries;
    expect(first).toEqual({
      id: a.id,
      date: DATE,
      startTime: "10:00",
      endTime: "11:00",
      title: "A",
      locationName: null,
      hidden: true,
      withdrawn: false,
      task: "Първа",
      overlapsWith: [
        { id: b.id, title: "B", startTime: "10:30", endTime: "12:00" },
      ],
    });
  });

  test("withdrawn entries stay, flagged, until their date has passed", async () => {
    const past = setup("2026-10-20T08:00:00Z");
    const pastEntry = await past.add({ title: "Минал", date: DATE });
    await past.own(pastEntry, [{ subject: "user-1", task: "" }]);
    const view = await past.read();
    const row = ownerOf(view, "Минал");
    await past.withdraw({ id: row.id, updatedAt: row.updatedAt });
    expect(
      (await getMyTasksFn({ eventId: EVENT_ID, principal: staffPrincipal }, past.dependencies))
        .days,
    ).toEqual([]);

    const future = setup("2026-10-01T08:00:00Z");
    const futureEntry = await future.add({ title: "Предстои", date: DATE });
    await future.own(futureEntry, [{ subject: "user-1", task: "" }]);
    const futureView = await future.read();
    const futureRow = ownerOf(futureView, "Предстои");
    await future.withdraw({ id: futureRow.id, updatedAt: futureRow.updatedAt });
    const listed = await getMyTasksFn(
      { eventId: EVENT_ID, principal: staffPrincipal },
      future.dependencies,
    );
    expect(listed.days[0]!.entries[0]).toMatchObject({ title: "Предстои", withdrawn: true });
  });

  test("an event without a Schedule has no tasks", async () => {
    const { dependencies } = setup();
    expect(
      await getMyTasksFn({ eventId: EVENT_ID, principal: staffPrincipal }, dependencies),
    ).toEqual({ days: [] });
  });
});
