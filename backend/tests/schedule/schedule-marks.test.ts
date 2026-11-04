import { describe, expect, test } from "bun:test";
import {
  createEntryFn,
  setEntryHiddenFn,
  updateEntryFn,
  setDayHiddenFn,
  withdrawEntryFn,
  restoreEntryFn,
} from "../../src/app/schedule/entryFns";
import { getScheduleFn } from "../../src/app/schedule/scheduleFns";
import type { ScheduleEntryView } from "../../src/core";
import {
  createScheduleWorld,
  EVENT_ID,
  HOUR,
  MINUTE,
  staffPrincipal,
} from "./fakes";

function setup() {
  const world = createScheduleWorld();
  const { dependencies } = world;
  const create = (input: Record<string, unknown> = {}) =>
    createEntryFn(
      {
        eventId: EVENT_ID,
        actor: "staff-1",
        input: {
          date: "2026-10-10",
          title: "Откриване",
          audiences: [],
          description: "",
          notes: "",
          owners: [],
          links: [],
          hidden: false,
          ...input,
        } as never,
      },
      dependencies,
    );
  const edit = (entry: ScheduleEntryView, input: Record<string, unknown>) =>
    updateEntryFn(
      {
        eventId: EVENT_ID,
        actor: "staff-1",
        entryId: entry.id,
        input: { expectedUpdatedAt: entry.updatedAt, ...input } as never,
      },
      dependencies,
    );
  /** The entry as the schedule read returns it now. */
  const read = async (id: string) => {
    const view = await getScheduleFn(
      { eventId: EVENT_ID, principal: staffPrincipal },
      dependencies,
    );
    return view.days.flatMap((d) => d.entries).find((e) => e.id === id)!;
  };
  return { ...world, create, edit, read };
}

describe("schedule marks", () => {
  test("an entry created visible is new", async () => {
    const { create, read } = setup();
    const entry = await create();
    expect((await read(entry.id)).mark).toBe("new");
  });

  test("a visible change after the grace period makes it changed", async () => {
    const { create, edit, read, clock } = setup();
    const entry = await create();
    clock.advance(30 * MINUTE);
    await edit(entry, { title: "Откриване на конкурса" });
    expect((await read(entry.id)).mark).toBe("changed");
  });

  test("a change within 10 minutes of showing keeps it new", async () => {
    const { create, edit, read, clock } = setup();
    const entry = await create();
    clock.advance(9 * MINUTE);
    await edit(entry, { title: "Откриване на конкурса" });
    expect((await read(entry.id)).mark).toBe("new");
    // The grace period restarts with the reset stamps.
    clock.advance(9 * MINUTE);
    const current = await read(entry.id);
    await edit(current, { description: "Зала 1" });
    expect((await read(entry.id)).mark).toBe("new");
  });

  test("the mark disappears 2 hours after the change", async () => {
    const { create, edit, read, clock } = setup();
    const entry = await create();
    clock.advance(30 * MINUTE);
    await edit(entry, { title: "Друго" });
    clock.advance(2 * HOUR - MINUTE);
    expect((await read(entry.id)).mark).toBe("changed");
    clock.advance(2 * MINUTE);
    expect((await read(entry.id)).mark).toBeNull();
  });

  test("notes, owners and tasks do not move the mark", async () => {
    const { create, edit, read, clock, dependencies } = setup();
    const entry = await create();
    clock.advance(30 * MINUTE);
    const withNotes = await edit(entry, { notes: "Да се провери микрофона" });
    expect((await read(entry.id)).mark).toBe("new");
    await updateEntryFn(
      {
        eventId: EVENT_ID,
        actor: "staff-1",
        entryId: entry.id,
        input: {
          expectedUpdatedAt: (await read(entry.id)).updatedAt,
          owners: [{ subject: "staff-1", task: "Води откриването" }],
        },
      },
      dependencies,
    );
    expect(withNotes.mark).toBe("new");
    const view = await read(entry.id);
    expect(view.mark).toBe("new");
    expect(view.owners).toEqual([
      {
        subject: "staff-1",
        name: "Име staff-1",
        task: "Води откриването",
        overlapsWith: [],
      },
    ]);
  });

  test("an edit that changes nothing visible is not a change", async () => {
    const { create, edit, read, clock } = setup();
    const entry = await create({ audiences: ["students", "teachers"] });
    clock.advance(30 * MINUTE);
    await edit(entry, { title: entry.title, audiences: ["teachers", "students"] });
    expect((await read(entry.id)).mark).toBe("new");
  });

  test("a hidden entry has no mark, and edits while hidden do not count", async () => {
    const { create, edit, read, clock } = setup();
    const entry = await create({ hidden: true });
    expect((await read(entry.id)).mark).toBeNull();
    clock.advance(30 * MINUTE);
    await edit(entry, { title: "Ново заглавие" });
    expect((await read(entry.id)).mark).toBeNull();
  });

  test("showing a hidden entry makes it new", async () => {
    const { create, read, clock, dependencies } = setup();
    const entry = await create({ hidden: true });
    clock.advance(5 * HOUR);
    await setEntryHiddenFn(
      {
        eventId: EVENT_ID,
        actor: "staff-1",
        entryId: entry.id,
        hidden: false,
        expectedUpdatedAt: entry.updatedAt,
      },
      dependencies,
    );
    expect((await read(entry.id)).mark).toBe("new");
  });

  test("showing a whole day marks nothing, and a later edit is a change", async () => {
    const { create, edit, read, clock, dependencies } = setup();
    const a = await create({ hidden: true });
    const b = await create({ hidden: true, title: "Обяд" });
    clock.advance(5 * HOUR);
    const result = await setDayHiddenFn(
      { eventId: EVENT_ID, actor: "staff-1", date: "2026-10-10", hidden: false },
      dependencies,
    );
    expect(result.updated).toBe(2);
    expect((await read(a.id)).mark).toBeNull();
    expect((await read(b.id)).mark).toBeNull();
    clock.advance(5 * MINUTE);
    await edit(await read(a.id), { title: "Откриване на конкурса" });
    expect((await read(a.id)).mark).toBe("changed");
  });

  test("hiding and showing a whole day keeps the marks its entries had", async () => {
    const { create, edit, read, clock, dependencies } = setup();
    const changed = await create({ title: "Обяд" });
    clock.advance(30 * MINUTE);
    await edit(changed, { title: "Обяд на журито" });
    const fresh = await create();
    for (const hidden of [true, false]) {
      await setDayHiddenFn(
        { eventId: EVENT_ID, actor: "staff-1", date: "2026-10-10", hidden },
        dependencies,
      );
    }
    expect((await read(fresh.id)).mark).toBe("new");
    expect((await read(changed.id)).mark).toBe("changed");
  });

  test("a withdrawn entry has no mark; restoring it counts as a change", async () => {
    const { create, read, clock, dependencies } = setup();
    const entry = await create();
    clock.advance(HOUR);
    const withdrawn = await withdrawEntryFn(
      { eventId: EVENT_ID, actor: "staff-1", entryId: entry.id, expectedUpdatedAt: entry.updatedAt },
      dependencies,
    );
    expect(withdrawn.mark).toBeNull();
    clock.advance(10 * MINUTE);
    await restoreEntryFn(
      {
        eventId: EVENT_ID,
        actor: "staff-1",
        entryId: entry.id,
        expectedUpdatedAt: withdrawn.updatedAt,
      },
      dependencies,
    );
    expect((await read(entry.id)).mark).toBe("changed");
  });
});
