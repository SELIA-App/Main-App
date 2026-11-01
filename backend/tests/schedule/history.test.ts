import { describe, expect, test } from "bun:test";
import {
  createEntryFn,
  setEntryHiddenFn,
  updateEntryFn,
  withdrawEntryFn,
} from "../../src/app/schedule/entryFns";
import { ScheduleAccessDeniedError } from "../../src/app/schedule/errors";
import { getEntryHistoryFn } from "../../src/app/schedule/historyFns";
import { getScheduleFn } from "../../src/app/schedule/scheduleFns";
import { createLocationFn } from "../../src/app/schedule/locationFns";
import { createScheduleWorld, EVENT_ID, principal, staffPrincipal } from "./fakes";

const body = (input: Record<string, unknown> = {}) =>
  ({
    date: "2026-10-10",
    title: "Откриване",
    audiences: [],
    description: "",
    notes: "",
    owners: [],
    links: [],
    hidden: false,
    ...input,
  }) as never;

async function world() {
  const { dependencies } = createScheduleWorld({ team: ["staff-1", "staff-2"] });
  const entry = await createEntryFn(
    { eventId: EVENT_ID, actor: "staff-1", input: body() },
    dependencies,
  );
  const history = () =>
    getEntryHistoryFn(
      { eventId: EVENT_ID, entryId: entry.id, principal: staffPrincipal },
      dependencies,
    );
  return { dependencies, entry, history };
}

describe("an entry's history", () => {
  test("lists every write, newest first, with who did it", async () => {
    const { dependencies, entry, history } = await world();
    const edited = await updateEntryFn(
      {
        eventId: EVENT_ID,
        actor: "staff-2",
        entryId: entry.id,
        input: { expectedUpdatedAt: entry.updatedAt, title: "Начало" } as never,
      },
      dependencies,
    );
    await setEntryHiddenFn(
      {
        eventId: EVENT_ID,
        actor: "staff-1",
        entryId: entry.id,
        hidden: true,
        expectedUpdatedAt: edited.updatedAt,
      },
      dependencies,
    );

    const items = await history();
    expect(items.map((i) => [i.action, i.actorName])).toEqual([
      ["hidden", "Име staff-1"],
      ["updated", "Име staff-2"],
      ["created", "Име staff-1"],
    ]);
    expect(items[1]!.changes).toEqual([
      { field: "title", from: "Откриване", to: "Начало" },
    ]);
  });

  test("records only the fields that changed, the Location by name", async () => {
    const { dependencies, entry, history } = await world();
    const hall = await createLocationFn(
      { eventId: EVENT_ID, input: { name: "Зала 1" } },
      dependencies,
    );
    await updateEntryFn(
      {
        eventId: EVENT_ID,
        actor: "staff-1",
        entryId: entry.id,
        input: {
          expectedUpdatedAt: entry.updatedAt,
          title: "Откриване",
          startTime: "10:00",
          locationId: hall.id,
          audiences: ["students"],
        } as never,
      },
      dependencies,
    );

    const [latest] = await history();
    expect(latest!.changes).toEqual([
      { field: "startTime", from: null, to: "10:00" },
      { field: "location", from: null, to: "Зала 1" },
      { field: "audiences", from: [], to: ["students"] },
    ]);
  });

  test("a write that changes nothing is not listed", async () => {
    const { dependencies, entry, history } = await world();
    await updateEntryFn(
      {
        eventId: EVENT_ID,
        actor: "staff-1",
        entryId: entry.id,
        input: { expectedUpdatedAt: entry.updatedAt, title: "Откриване" } as never,
      },
      dependencies,
    );
    expect((await history()).map((i) => i.action)).toEqual(["created"]);
  });

  test("Owners are named with their Tasks", async () => {
    const { dependencies, entry, history } = await world();
    await updateEntryFn(
      {
        eventId: EVENT_ID,
        actor: "staff-1",
        entryId: entry.id,
        input: {
          expectedUpdatedAt: entry.updatedAt,
          owners: [{ subject: "staff-2", task: "Микрофони" }],
        },
      },
      dependencies,
    );
    const [latest] = await history();
    expect(latest!.changes).toEqual([
      { field: "owners", from: [], to: ["Име staff-2 — Микрофони"] },
    ]);
  });

  test("the Staff view names whoever wrote the entry last", async () => {
    const { dependencies, entry } = await world();
    await withdrawEntryFn(
      {
        eventId: EVENT_ID,
        actor: "staff-2",
        entryId: entry.id,
        expectedUpdatedAt: entry.updatedAt,
      },
      dependencies,
    );
    const view = await getScheduleFn(
      { eventId: EVENT_ID, principal: staffPrincipal },
      dependencies,
    );
    expect(view.days[0]!.entries[0]!.updatedBy).toEqual({
      subject: "staff-2",
      name: "Име staff-2",
    });
  });

  test("changes to the notes are left out for Staff who do not see the notes", async () => {
    const { dependencies, entry } = await world();
    const edited = await updateEntryFn(
      {
        eventId: EVENT_ID,
        actor: "staff-1",
        entryId: entry.id,
        input: { expectedUpdatedAt: entry.updatedAt, notes: "Тайно" } as never,
      },
      dependencies,
    );
    await updateEntryFn(
      {
        eventId: EVENT_ID,
        actor: "staff-1",
        entryId: entry.id,
        input: { expectedUpdatedAt: edited.updatedAt, title: "Начало", notes: "" } as never,
      },
      dependencies,
    );
    // `user-1` is not on the team and does not edit the Schedule.
    const history = await getEntryHistoryFn(
      { eventId: EVENT_ID, entryId: entry.id, principal: principal("accommodation:rooms") },
      dependencies,
    );
    expect(history.map((i) => [i.action, i.changes.map((c) => c.field)])).toEqual([
      ["updated", ["title"]],
      ["created", []],
    ]);
  });

  test("a juror may not read it", async () => {
    const { dependencies, entry } = await world();
    await expect(
      getEntryHistoryFn(
        { eventId: EVENT_ID, entryId: entry.id, principal: principal("scoring:jury") },
        dependencies,
      ),
    ).rejects.toBeInstanceOf(ScheduleAccessDeniedError);
  });
});
