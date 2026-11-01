import { describe, expect, test } from "bun:test";
import { ScheduleOwnerNotInTeamError } from "../../src/app/schedule/errors";
import { createEntryFn, setEntryOwnersFn } from "../../src/app/schedule/entryFns";
import { createScheduleWorld, EVENT_ID } from "./fakes";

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

describe("Owners must be on the event's team", () => {
  async function entryWorld(team = ["staff-1"]) {
    const world = createScheduleWorld({ team });
    const entry = await createEntryFn(
      { eventId: EVENT_ID, actor: "staff-1", input: body({}) },
      world.dependencies,
    );
    return { ...world, entry };
  }

  test("a Team member is accepted as an Owner", async () => {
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

  test("an account not on the team is refused in Bulgarian, with a 400", async () => {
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
    expect(error).toBeInstanceOf(ScheduleOwnerNotInTeamError);
    expect((error as ScheduleOwnerNotInTeamError).status).toBe(400);
    expect((error as ScheduleOwnerNotInTeamError).message).toBe(
      "Отговорникът трябва да е от екипа",
    );
  });

  test("an Owner who is not Staff is accepted when on the team", async () => {
    const { dependencies, entry } = await entryWorld(["staff-1", "volunteer-1"]);
    const updated = await setEntryOwnersFn(
      {
        eventId: EVENT_ID,
        actor: "staff-1",
        entryId: entry.id,
        input: {
          expectedUpdatedAt: entry.updatedAt,
          owners: [{ subject: "volunteer-1", task: "" }],
        },
      },
      dependencies,
    );
    expect(updated.owners?.map((o) => o.name)).toEqual(["Име volunteer-1"]);
  });
});
