import { describe, expect, test } from "bun:test";
import { ScheduleOwnerNotStaffError } from "../../src/app/schedule/errors";
import { createEntryFn, setEntryOwnersFn } from "../../src/app/schedule/entryFns";
import { listScheduleStaffFn } from "../../src/app/schedule/staffFns";
import { STAFF_MAKING_PERMISSIONS } from "../../src/core";
import {
  createScheduleWorld,
  EVENT_ID,
  fakeStaffDirectory,
} from "./fakes";

const body = (input: Record<string, unknown>) =>
  ({
    date: "2026-10-10",
    title: "Запис",
    audiences: [],
    description: "",
    notes: "",
    links: [],
    hidden: false,
    ...input,
  }) as never;

describe("listScheduleStaffFn", () => {
  test("asks for every staff permission except scoring:jury, sorted by name", async () => {
    const directory = fakeStaffDirectory(["u2", "u1"]);
    const staff = await listScheduleStaffFn({ participantDirectory: directory });

    expect(directory.asked).toEqual([[...STAFF_MAKING_PERMISSIONS]]);
    expect(directory.asked[0]).not.toContain("scoring:jury");
    expect(directory.asked[0]).not.toContain("service:read-scores");
    expect(staff.map((s) => s.subject)).toEqual(["u1", "u2"]);
    expect(staff[0]).toEqual({
      subject: "u1",
      name: "Име u1",
      email: "u1@example.test",
      username: "u1",
    });
  });
});

describe("Owners must be Staff", () => {
  async function entryWorld(staff = ["staff-1"]) {
    const world = createScheduleWorld({ staff });
    const entry = await createEntryFn(
      { eventId: EVENT_ID, actor: "staff-1", input: body({}) },
      world.dependencies,
    );
    return { ...world, entry };
  }

  test("an Owner who is Staff is accepted", async () => {
    const { dependencies, entry } = await entryWorld();
    const updated = await setEntryOwnersFn(
      {
        eventId: EVENT_ID,
        actor: "staff-1",
        entryId: entry.id,
        input: {
          expectedUpdatedAt: entry.updatedAt,
          owners: [{ subject: "staff-1", task: "Води" }],
        },
      },
      dependencies,
    );
    expect(updated.owners).toEqual([
      { subject: "staff-1", name: "Име staff-1", task: "Води", overlapsWith: [] },
    ]);
  });

  test("a subject that is not Staff is refused in Bulgarian, with a 400", async () => {
    const { dependencies, entry } = await entryWorld();
    const attempt = setEntryOwnersFn(
      {
        eventId: EVENT_ID,
        actor: "staff-1",
        entryId: entry.id,
        input: {
          expectedUpdatedAt: entry.updatedAt,
          owners: [
            { subject: "staff-1", task: "" },
            { subject: "juror-1", task: "" },
          ],
        },
      },
      dependencies,
    );
    const error = await attempt.catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ScheduleOwnerNotStaffError);
    expect((error as ScheduleOwnerNotStaffError).status).toBe(400);
    expect((error as ScheduleOwnerNotStaffError).message).toBe(
      "Отговорникът трябва да е от екипа",
    );
  });

  test("clearing the Owners checks no Owner against the Staff list", async () => {
    const { dependencies, entry } = await entryWorld();
    const directory = dependencies.participantDirectory as ReturnType<
      typeof fakeStaffDirectory
    >;
    const before = directory.asked.length;
    await setEntryOwnersFn(
      {
        eventId: EVENT_ID,
        actor: "staff-1",
        entryId: entry.id,
        input: { expectedUpdatedAt: entry.updatedAt, owners: [] },
      },
      dependencies,
    );
    // The one lookup names whoever wrote the entry last; no Owner check runs.
    expect(directory.asked.length - before).toBe(1);
  });
});
