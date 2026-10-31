import { describe, expect, test } from "bun:test";
import ExcelJS from "exceljs";
import { Hono } from "hono";
import {
  isDomainError,
  type LoggerService,
  type ParticipantTableReport,
  type Principal,
  type TokenVerifier,
} from "../../src/core";
import {
  createAuthentication,
  createAuthGate,
} from "../../src/http/middleware/auth-middleware";
import { registrationRoutes } from "../../src/http/routes/registration-routes";
import type { AppEnv } from "../../src/http/types";

// The expanded participant table's Excel export.

const noopLogger: LoggerService = {
  debug: () => {},
  info: () => {},
  warn: () => {},
  error: () => {},
};

const SCOPES_BY_TOKEN: Record<string, string[]> = {
  participant: [],
  jury: ["scoring:jury"],
  "system-admin": ["system:admin"],
  organizer: ["events:admin"],
  logistics: ["logistics:admin"],
};

const tokenVerifier: TokenVerifier = {
  async verify(token: string): Promise<Principal> {
    const scopes = SCOPES_BY_TOKEN[token];
    if (!scopes) throw new Error("Invalid token");
    return { type: "user", subject: `${token}-1`, scopes };
  },
};

function buildApp() {
  const deps = {
    eventRepository: {
      get: async (id: string) =>
        id === "event-1" ? { id, name: "SELIA 2026", slug: "selia-2026" } : null,
    },
  } as never;
  return new Hono<AppEnv>()
    .use("*", createAuthentication({ tokenVerifier, loggerService: noopLogger }))
    .use("*", createAuthGate())
    .onError((error, c) =>
      isDomainError(error)
        ? c.json({ message: error.message }, error.status)
        : c.json({ message: String(error) }, 500),
    )
    .route("/", registrationRoutes(deps));
}

const app = buildApp();

const report: ParticipantTableReport = {
  columns: [
    { label: "Код", summable: false },
    { label: "Клас", summable: false },
    { label: "Дошъл на място", summable: true },
  ],
  lines: [
    { kind: "group", depth: 0, label: "Училище: СМГ", count: 2, sums: [null, null, 1] },
    { kind: "row", depth: 1, cells: ["P01", 7, "Да"] },
    { kind: "row", depth: 1, cells: ["P03", 9, "Не"] },
    { kind: "group", depth: 0, label: "Училище: не е попълнено", count: 1, sums: [null, null, 0] },
    { kind: "row", depth: 1, cells: ["P02", "", "Не"] },
  ],
  total: { count: 3, sums: [null, null, 1] },
};

const exportTable = (token: string | undefined, body: unknown, event = "event-1") =>
  app.request(`/events/${event}/export/participant-table`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });

async function sheetRows(response: Response) {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(await response.arrayBuffer());
  const sheet = workbook.worksheets[0]!;
  const rows: { values: unknown[]; outline: number; bold: boolean }[] = [];
  sheet.eachRow((row) => {
    rows.push({
      values: (row.values as unknown[]).slice(1),
      outline: row.outlineLevel ?? 0,
      bold: row.getCell(1).font?.bold === true,
    });
  });
  return { name: sheet.name, rows };
}

describe("POST /events/:eventId/export/participant-table", () => {
  test("anonymous and invalid-token requests are refused", async () => {
    for (const token of [undefined, "forged"]) {
      expect((await exportTable(token, report)).status).toBe(401);
    }
  });

  test("accounts without a participant-list permission are refused", async () => {
    for (const token of ["participant", "jury", "system-admin"]) {
      expect((await exportTable(token, report)).status).toBe(403);
    }
  });

  test("a malformed table is rejected", async () => {
    const ragged = {
      ...report,
      lines: [{ kind: "row", depth: 0, cells: ["P01"] }],
    };
    expect((await exportTable("organizer", ragged)).status).toBe(400);
    expect((await exportTable("organizer", { ...report, columns: [] })).status).toBe(400);
  });

  test("an unknown event is a 404", async () => {
    expect((await exportTable("organizer", report, "missing")).status).toBe(404);
  });

  test("the workbook holds the header, group headings, rows and totals in order", async () => {
    const response = await exportTable("logistics", report);
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Disposition")).toContain(
      'filename="participants-selia-2026-',
    );
    const { name, rows } = await sheetRows(response);
    expect(name).toBe("Участници");
    expect(rows.map((row) => row.values)).toEqual([
      ["Код", "Клас", "Дошъл на място"],
      ["Училище: СМГ · 2 участници", "", 1],
      ["P01", 7, "Да"],
      ["P03", 9, "Не"],
      ["Училище: не е попълнено · 1 участник", "", 0],
      ["P02", "", "Не"],
      ["Общо: 3 участници", "", 1],
    ]);
    expect(rows.map((row) => row.outline)).toEqual([0, 0, 1, 1, 0, 1, 0]);
    expect(rows.map((row) => row.bold)).toEqual([true, true, false, false, true, false, true]);
  });
});
