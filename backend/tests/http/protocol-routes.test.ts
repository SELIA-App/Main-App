import { describe, expect, test } from "bun:test";
import ExcelJS from "exceljs";
import { Hono } from "hono";
import {
  isDomainError,
  type LoggerService,
  type Principal,
  type TokenVerifier,
} from "../../src/core";
import {
  createAuthentication,
  createAuthGate,
} from "../../src/http/middleware/auth-middleware";
import { protocolRoutes } from "../../src/http/routes/protocol-routes";
import type { AppEnv } from "../../src/http/types";
import { analyzeTemplate } from "../../src/app/export/protocols/templateSheet";
import { buildTemplate } from "../export/protocol-template";
import { makeWorld } from "../export/protocol-world";

// The protocols' HTTP routes: warnings and the multipart export.

const noopLogger: LoggerService = {
  debug: () => {},
  info: () => {},
  warn: () => {},
  error: () => {},
};

const SCOPES_BY_TOKEN: Record<string, string[]> = {
  admin: ["scoring:admin"],
  coordinator: ["scoring:coordinator"],
  juror: ["scoring:jury"],
};

const tokenVerifier: TokenVerifier = {
  async verify(token: string): Promise<Principal> {
    const scopes = SCOPES_BY_TOKEN[token];
    if (!scopes) throw new Error("Invalid token");
    return { type: "user", subject: `${token}-1`, scopes };
  },
};

const CAT = "11111111-1111-4111-8111-111111111111";
const OTHER_CAT = "22222222-2222-4222-8222-222222222222";

const world = makeWorld({
  categories: [{ id: CAT, name: "Програмиране" }],
  registrations: [
    { id: "r1", given: "Иван", family: "Иванов", categoryId: CAT },
    { id: "r2", given: "Мария", family: "Петрова", categoryId: CAT },
  ],
  criteria: [{ id: "c1", name: "Идея", maxPoints: 10, position: 0, categoryId: CAT }],
  maxExaminers: 1,
  jurors: { ja: { name: "Борис Бояджиев" } },
  scores: [
    { r: "r1", c: "c1", juror: "ja", value: 8 },
    { r: "r2", c: "c1", juror: "ja", value: 6 },
  ],
});

const app = new Hono<AppEnv>()
  .use("*", createAuthentication({ tokenVerifier, loggerService: noopLogger }))
  .use("*", createAuthGate())
  .onError((error, c) =>
    isDomainError(error)
      ? c.json(
          error.issues !== undefined
            ? { message: error.message, issues: error.issues }
            : { message: error.message },
          error.status,
        )
      : c.json({ message: String(error) }, 500),
  )
  .route("/", protocolRoutes(world as never));

const options = (extra: object = {}) => ({
  absentText: "не се явил",
  scopes: [{ categoryId: CAT, subcategoryId: null, public: true, internal: false }],
  ...extra,
});

async function post(
  token: string | undefined,
  opts: { template?: Uint8Array | null; options?: unknown; name?: string } = {},
) {
  const form = new FormData();
  const bytes = opts.template === undefined ? await buildTemplate() : opts.template;
  if (bytes) form.set("template", new File([bytes as BlobPart], opts.name ?? "шаблон.xlsx"));
  form.set("options", JSON.stringify(opts.options ?? options()));
  return app.request("/events/e1/protocols", {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: form,
  });
}

const get = (token: string | undefined) =>
  app.request("/events/e1/protocols/warnings", {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });

describe("GET /events/:eventId/protocols/warnings", () => {
  test("anonymous 401, juror 403, staff 200 with the scopes", async () => {
    expect((await get(undefined)).status).toBe(401);
    expect((await get("juror")).status).toBe(403);
    for (const token of ["admin", "coordinator"]) {
      const response = await get(token);
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual([
        {
          categoryId: CAT,
          subcategoryId: null,
          categoryName: "Програмиране",
          subcategoryName: null,
          participantCount: 2,
          pendingCount: 0,
          unfinishedDraftCount: 0,
          noCurrentPhaseWithTopN: false,
        },
      ]);
    }
  });
});

describe("POST /events/:eventId/protocols", () => {
  test("anonymous 401, juror 403", async () => {
    expect((await post(undefined)).status).toBe(401);
    expect((await post("juror")).status).toBe(403);
  });

  test("staff get the filled workbook with a UTF-8 file name", async () => {
    for (const token of ["admin", "coordinator"]) {
      const response = await post(token);
      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toBe(
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      );
      const disposition = response.headers.get("content-disposition")!;
      expect(disposition).toMatch(/^attachment; filename="[\x20-\x7e]+"; filename\*=UTF-8''/);
      const name = decodeURIComponent(disposition.split("filename*=UTF-8''")[1]!);
      expect(name).toMatch(/^protocols_test-2026_\d{4}-\d{2}-\d{2}_\d{2}-\d{2}_public\.xlsx$/);
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(await response.arrayBuffer());
      expect(workbook.worksheets.map((s) => s.name.split(" ")[0])).toEqual(["Публичен"]);
    }
  });

  test("leaving the absent out needs no text for them", async () => {
    const response = await post("admin", { options: options({ includeAbsent: false, absentText: "" }) });
    expect(response.status).toBe(200);
  });

  test("a template that cannot be filled gives 422 with the issues", async () => {
    const response = await post("admin", { template: await buildTemplate({ skip: ["Публичен"] }) });
    expect(response.status).toBe(422);
    const body = (await response.json()) as { message: string; issues: string[] };
    expect(body.issues.length).toBeGreaterThan(0);
    expect(typeof body.issues[0]).toBe("string");
  });

  test("a file that is not an Excel file gives 422", async () => {
    const response = await post("admin", { template: new TextEncoder().encode("not excel") });
    expect(response.status).toBe(422);
  });

  test("invalid options or file give 400 with message and issues", async () => {
    const bad: unknown[] = [
      options({ absentText: "   " }),
      options({ includeAbsent: true, absentText: "" }),
      options({ includeAbsent: "no" }),
      options({ scopes: [] }),
      options({ scopes: [{ categoryId: CAT, subcategoryId: null, public: false, internal: false }] }),
      options({ scopes: [{ categoryId: "nope", subcategoryId: null, public: true, internal: true }] }),
      "{not json",
    ];
    for (const value of bad) {
      const response = await post("admin", {
        options: value,
      });
      // a raw string is sent JSON-encoded, which is still not the options object
      expect(response.status).toBe(400);
      const body = (await response.json()) as { message: string; issues: unknown };
      expect(body.message).toBeString();
      expect(body.issues).toBeDefined();
    }
    expect((await post("admin", { template: null })).status).toBe(400);
    expect((await post("admin", { name: "шаблон.csv" })).status).toBe(400);
    expect((await post("admin", { template: new Uint8Array() })).status).toBe(400);
  });

  test("a category that is not the event's gives 400", async () => {
    const response = await post("admin", {
      options: options({
        scopes: [{ categoryId: OTHER_CAT, subcategoryId: null, public: true, internal: false }],
      }),
    });
    expect(response.status).toBe(400);
  });

  test("a body over the limit gives 413", async () => {
    // Browsers and HTTP clients send Content-Length; the limit refuses on it.
    const form = new FormData();
    form.set("template", new File([new Uint8Array(10 * 1024 * 1024 + 70_000)], "шаблон.xlsx"));
    form.set("options", JSON.stringify(options()));
    const encoded = new Response(form);
    const bytes = await encoded.arrayBuffer();
    const response = await app.request("/events/e1/protocols", {
      method: "POST",
      headers: {
        Authorization: "Bearer admin",
        "Content-Type": encoded.headers.get("content-type")!,
        "Content-Length": String(bytes.byteLength),
      },
      body: bytes,
    });
    expect(response.status).toBe(413);
    expect(((await response.json()) as { message: string }).message).toContain("10 MB");
  });
});

describe("GET /protocols/sample-template", () => {
  const sample = (token: string | undefined) =>
    app.request("/protocols/sample-template", {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });

  test("anonymous 401, juror 403, staff get an .xlsx that passes the template check", async () => {
    expect((await sample(undefined)).status).toBe(401);
    expect((await sample("juror")).status).toBe(403);
    for (const token of ["admin", "coordinator"]) {
      const response = await sample(token);
      expect(response.status).toBe(200);
      expect(response.headers.get("content-disposition")).toContain("filename*=UTF-8''");
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(Buffer.from(await response.arrayBuffer()) as never);
      expect(wb.worksheets.map((w) => w.name)).toEqual(["Публичен", "Общ", "Жури"]);
      const { issues } = analyzeTemplate(wb, { public: true, overall: true, juror: true });
      expect(issues).toEqual([]);
    }
  });

  test("the sample template can be filled with the results", async () => {
    const template = new Uint8Array(
      await (await sample("admin")).arrayBuffer(),
    );
    const response = await post("admin", {
      template,
      options: options({
        scopes: [{ categoryId: CAT, subcategoryId: null, public: true, internal: true }],
      }),
    });
    expect(response.status).toBe(200);
  });
});
