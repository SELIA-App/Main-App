import { describe, expect, test } from "bun:test";
import { ScheduleOwnerNotInTeamError } from "../../src/app/schedule/errors";
import { createEntryFn, updateEntryFn } from "../../src/app/schedule/entryFns";
import { createScheduleWorld, EVENT_ID } from "./fakes";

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
    const updated = await updateEntryFn(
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
    const attempt = updateEntryFn(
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
    const updated = await updateEntryFn(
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

  test("Owners chosen on a new entry are saved with it", async () => {
    const { dependencies } = createScheduleWorld({ team: ["staff-1", "volunteer-1"] });
    const entry = await createEntryFn(
      {
        eventId: EVENT_ID,
        actor: "staff-1",
        input: body({
          owners: [
            { subject: "volunteer-1", task: "Посреща" },
            { subject: "staff-1", task: "" },
          ],
        }),
      },
      dependencies,
    );
    expect(entry.owners?.map((o) => [o.subject, o.task])).toEqual([
      ["volunteer-1", "Посреща"],
      ["staff-1", ""],
    ]);
  });

  test("a new entry with an Owner not on the team is refused", async () => {
    const { dependencies } = createScheduleWorld({ team: ["staff-1"] });
    const attempt = createEntryFn(
      {
        eventId: EVENT_ID,
        actor: "staff-1",
        input: body({ owners: [{ subject: "juror-1", task: "" }] }),
      },
      dependencies,
    );
    await expect(attempt).rejects.toThrow(ScheduleOwnerNotInTeamError);
  });

  test("an Owner who has left the team may stay, but cannot be added again", async () => {
    const team = ["staff-1", "volunteer-1"];
    const { dependencies } = createScheduleWorld({ team });
    const entry = await createEntryFn(
      {
        eventId: EVENT_ID,
        actor: "staff-1",
        input: body({ owners: [{ subject: "volunteer-1", task: "" }] }),
      },
      dependencies,
    );
    team.splice(team.indexOf("volunteer-1"), 1);
    const edited = await updateEntryFn(
      {
        eventId: EVENT_ID,
        actor: "staff-1",
        entryId: entry.id,
        input: {
          expectedUpdatedAt: entry.updatedAt,
          title: "Ново заглавие",
          owners: [
            { subject: "volunteer-1", task: "Остава" },
            { subject: "staff-1", task: "" },
          ],
        },
      },
      dependencies,
    );
    expect(edited.title).toBe("Ново заглавие");
    expect(edited.owners?.map((o) => o.subject)).toEqual(["volunteer-1", "staff-1"]);

    const cleared = await updateEntryFn(
      {
        eventId: EVENT_ID,
        actor: "staff-1",
        entryId: entry.id,
        input: { expectedUpdatedAt: edited.updatedAt, owners: [] },
      },
      dependencies,
    );
    await expect(
      updateEntryFn(
        {
          eventId: EVENT_ID,
          actor: "staff-1",
          entryId: entry.id,
          input: {
            expectedUpdatedAt: cleared.updatedAt,
            owners: [{ subject: "volunteer-1", task: "" }],
          },
        },
        dependencies,
      ),
    ).rejects.toThrow(ScheduleOwnerNotInTeamError);
  });

  test("saving the same Owners again does not touch the entry", async () => {
    const { dependencies } = createScheduleWorld({ team: ["staff-1"] });
    const owners = [{ subject: "staff-1", task: "Води" }];
    const entry = await createEntryFn(
      { eventId: EVENT_ID, actor: "staff-1", input: body({ owners }) },
      dependencies,
    );
    const again = await updateEntryFn(
      {
        eventId: EVENT_ID,
        actor: "staff-1",
        entryId: entry.id,
        input: { expectedUpdatedAt: entry.updatedAt, owners },
      },
      dependencies,
    );
    expect(again.updatedAt).toEqual(entry.updatedAt);
  });
});
