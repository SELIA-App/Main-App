import { describe, expect, test } from "bun:test";
import ExcelJS from "exceljs";
import { exportScheduleFn } from "../../src/app/schedule/exportFns";
import { ScheduleAccessDeniedError } from "../../src/app/schedule/errors";
import {
  createEntryFn,
  updateEntryFn,
  withdrawEntryFn,
} from "../../src/app/schedule/entryFns";
import { createLocationFn } from "../../src/app/schedule/locationFns";
import {
  createScheduleWorld,
  EVENT_ID,
  jurorPrincipal,
  plainPrincipal,
  principal,
  staffPrincipal,
} from "./fakes";

const STAFF = ["user-1"];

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

async function readFirstSheet(buffer: Uint8Array) {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer as any);
  return workbook.worksheets[0];
}

function setup() {
  const world = createScheduleWorld({ team: STAFF });
  const { dependencies } = world;
  return { ...world, dependencies };
}

describe("Excel export of the Schedule", () => {
  test("one sheet with the agreed headers, in order", async () => {
    const { dependencies } = setup();
    await createEntryFn({ eventId: EVENT_ID, actor: "staff-1", input: body({ title: "A" }) }, dependencies);

    const result = await exportScheduleFn(
      { eventId: EVENT_ID, principal: staffPrincipal },
      dependencies,
    );
    const sheet = await readFirstSheet(result.buffer);

    expect(sheet.name).toBe("Програма");
    expect((sheet.getRow(1).values as string[]).slice(1)).toEqual([
      "Дата",
      "Ден",
      "Начало",
      "Край",
      "Събитие",
      "Място",
      "Групи",
      "Описание",
      "Линкове",
      "Бележки",
      "Отговорници",
      "Скрит",
      "Отпада",
    ]);
  });

  test("no notes column for Staff off the team who do not edit the Schedule", async () => {
    const { dependencies } = createScheduleWorld({ team: ["staff-1"] });
    await createEntryFn(
      { eventId: EVENT_ID, actor: "staff-1", input: body({ notes: "Тайно" }) },
      dependencies,
    );
    const result = await exportScheduleFn(
      { eventId: EVENT_ID, principal: principal("accommodation:rooms") },
      dependencies,
    );
    const sheet = await readFirstSheet(result.buffer);
    const headers = (sheet.getRow(1).values as string[]).slice(1);
    expect(headers).not.toContain("Бележки");
    expect((sheet.getRow(2).values as string[]).slice(1)).not.toContain("Тайно");
  });

  test("rows by date and time, with Day labels, names and the flags", async () => {
    const { dependencies } = setup();
    const location = await createLocationFn(
      { eventId: EVENT_ID, input: { name: "Зала 1" } },
      dependencies,
    );
    const late = await createEntryFn(
      {
        eventId: EVENT_ID,
        actor: "staff-1",
        input: body({
          date: "2026-10-11",
          startTime: "09:00",
          endTime: "10:00",
          title: "Втори ден",
          locationId: location.id,
          audiences: ["students", "jury"],
          links: ["https://example.test/a", "https://example.test/b"],
          notes: "Бележка",
          hidden: true,
        }),
      },
      dependencies,
    );
    const first = await createEntryFn(
      {
        eventId: EVENT_ID,
        actor: "staff-1",
        input: body({ date: "2026-10-10", title: "Откриване" }),
      },
      dependencies,
    );
    await updateEntryFn(
      {
        eventId: EVENT_ID,
        actor: "staff-1",
        entryId: first.id,
        input: {
          expectedUpdatedAt: first.updatedAt,
          owners: [{ subject: "user-1", task: "Води" }],
        },
      },
      dependencies,
    );
    await withdrawEntryFn(
      { eventId: EVENT_ID, actor: "staff-1", entryId: late.id, expectedUpdatedAt: late.updatedAt },
      dependencies,
    );

    const result = await exportScheduleFn(
      { eventId: EVENT_ID, principal: staffPrincipal },
      dependencies,
    );
    const sheet = await readFirstSheet(result.buffer);
    const rows = [2, 3].map(
      (n) => (sheet.getRow(n).values as (string | undefined)[]).slice(1),
    );

    expect(result.rowCount).toBe(2);
    expect(rows[0]).toEqual([
      "2026-10-10",
      "Ден 1",
      "",
      "",
      "Откриване",
      "",
      "Всички",
      "",
      "",
      "",
      "Име user-1 — Води",
      "Не",
      "Не",
    ]);
    expect(rows[1]).toEqual([
      "2026-10-11",
      "Ден 2",
      "09:00",
      "10:00",
      "Втори ден",
      "Зала 1",
      "Ученици, Жури",
      "",
      "https://example.test/a\nhttps://example.test/b",
      "Бележка",
      "",
      "Да",
      "Да",
    ]);
  });

  test("every cell is a string, never a number or a formula", async () => {
    const { dependencies } = setup();
    await createEntryFn(
      {
        eventId: EVENT_ID,
        actor: "staff-1",
        input: body({ title: "=1+1", startTime: "10:00", endTime: "11:00" }),
      },
      dependencies,
    );

    const result = await exportScheduleFn(
      { eventId: EVENT_ID, principal: staffPrincipal },
      dependencies,
    );
    const sheet = await readFirstSheet(result.buffer);

    const types = new Set<ExcelJS.ValueType>();
    sheet.eachRow((row) =>
      row.eachCell((cell) => {
        types.add(cell.type);
      }),
    );
    expect([...types].filter((t) => t !== ExcelJS.ValueType.String && t !== ExcelJS.ValueType.Null)).toEqual([]);
    expect(sheet.getRow(2).getCell(5).value).toBe("=1+1");
  });

  test("the file is named after the event's slug", async () => {
    const { dependencies } = setup();
    const result = await exportScheduleFn(
      { eventId: EVENT_ID, principal: staffPrincipal },
      dependencies,
    );
    expect(result.filename).toBe("programa-selia-2026.xlsx");
  });

  test("a juror and any other caller are refused", async () => {
    const { dependencies } = setup();
    for (const principal of [jurorPrincipal, plainPrincipal]) {
      await expect(
        exportScheduleFn({ eventId: EVENT_ID, principal }, dependencies),
      ).rejects.toBeInstanceOf(ScheduleAccessDeniedError);
    }
  });
});
