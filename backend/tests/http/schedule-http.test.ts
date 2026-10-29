import { describe, expect, it } from "bun:test";
import { Hono } from "hono";
import {
  createAuthentication,
  createAuthGate,
} from "../../src/http/middleware/auth-middleware";
import { scheduleRoutes } from "../../src/http/routes/schedule-routes";
import type { AppEnv } from "../../src/http/types";
import type { LoggerService, Principal, TokenVerifier } from "../../src/core";
import { createScheduleWorld, EVENT_ID } from "../schedule/fakes";

const noopLogger: LoggerService = {
  debug: () => {},
  info: () => {},
  warn: () => {},
  error: () => {},
};

const principals: Record<string, Principal> = {
  staff: { type: "user", subject: "user-1", scopes: ["schedule:admin"] },
  juror: { type: "user", subject: "juror-1", scopes: ["scoring:jury"] },
  student: { type: "user", subject: "student-1", scopes: [] },
};

const verifier: TokenVerifier = {
  async verify(token: string): Promise<Principal> {
    const principal = principals[token];
    if (!principal) throw new Error("Invalid token");
    return principal;
  },
};

/** The Schedule routes on a bare Hono app, with the world's fakes behind them. */
function createTestApp() {
  const world = createScheduleWorld({ staff: ["user-1"] });
  const { dependencies } = world;
  let entryReads = 0;
  const listEntries = dependencies.scheduleEntryRepository.listBySchedule;
  dependencies.scheduleEntryRepository.listBySchedule = async (scheduleId: string) => {
    entryReads += 1;
    return listEntries(scheduleId);
  };
  const deps = {
    ...dependencies,
    unitOfWork: { run: (work: (scope: unknown) => Promise<unknown>) => work(dependencies) },
    loggerService: noopLogger,
    // The Portal reader: the student has one live registration for the event.
    registrationRepository: {
      listBySubject: async () => [
        { eventId: EVENT_ID, status: "confirmed", participationRole: "student" },
      ],
    },
  } as never;

  const app = new Hono<AppEnv>();
  app.use(
    "*",
    createAuthentication({ tokenVerifier: verifier, loggerService: noopLogger }),
  );
  app.use("*", createAuthGate());
  app.route("/", scheduleRoutes(deps));
  return { app, entryReads: () => entryReads };
}

const path = `/events/${EVENT_ID}/schedule`;
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
const addEntry = (app: Hono<AppEnv>, title: string) =>
  app.request(`${path}/entries`, {
    method: "POST",
    headers: { ...auth("staff"), "Content-Type": "application/json" },
    body: JSON.stringify({
      date: "2026-10-10",
      title,
      audiences: [],
      description: "",
      notes: "",
      links: [],
      hidden: false,
    }),
  });

describe("Schedule GET: ETag, 304 and the cache", () => {
  it("serves the Schedule with a strong ETag and no-cache for private reads", async () => {
    const { app } = createTestApp();
    const res = await app.request(path, { headers: auth("staff") });

    expect(res.status).toBe(200);
    expect(res.headers.get("ETag")).toMatch(/^"[A-Za-z0-9_-]+"$/);
    expect(res.headers.get("Cache-Control")).toBe("private, no-cache");
  });

  it("answers 304 with no body when If-None-Match matches", async () => {
    const { app } = createTestApp();
    const first = await app.request(path, { headers: auth("staff") });
    const etag = first.headers.get("ETag")!;

    const second = await app.request(path, {
      headers: { ...auth("staff"), "If-None-Match": etag },
    });

    expect(second.status).toBe(304);
    expect(second.headers.get("ETag")).toBe(etag);
    expect(await second.text()).toBe("");
  });

  it("a weak or listed If-None-Match also matches", async () => {
    const { app } = createTestApp();
    const etag = (await app.request(path, { headers: auth("staff") })).headers.get("ETag")!;

    const weak = await app.request(path, {
      headers: { ...auth("staff"), "If-None-Match": `W/${etag}` },
    });
    const listed = await app.request(path, {
      headers: { ...auth("staff"), "If-None-Match": `"other", ${etag}` },
    });

    expect(weak.status).toBe(304);
    expect(listed.status).toBe(304);
  });

  it("reads storage once for repeated GETs (the cache hit)", async () => {
    const { app, entryReads } = createTestApp();
    await app.request(path, { headers: auth("staff") });
    const afterFirst = entryReads();

    await app.request(path, { headers: auth("staff") });
    await app.request(path, { headers: auth("staff") });

    expect(entryReads()).toBe(afterFirst);
  });

  it("a write invalidates the cache, so the next GET shows it and its ETag changes", async () => {
    const { app, entryReads } = createTestApp();
    const before = await app.request(path, { headers: auth("staff") });
    const oldEtag = before.headers.get("ETag")!;
    const readsBefore = entryReads();

    const created = await addEntry(app, "Нов запис");
    expect(created.status).toBe(201);

    const after = await app.request(path, {
      headers: { ...auth("staff"), "If-None-Match": oldEtag },
    });
    expect(after.status).toBe(200);
    expect(after.headers.get("ETag")).not.toBe(oldEtag);
    expect(entryReads()).toBeGreaterThan(readsBefore);
    const view = (await after.json()) as {
      schedule: { days: { entries: { title: string }[] }[] };
    };
    expect(view.schedule.days.flatMap((d) => d.entries).map((e) => e.title)).toEqual([
      "Нов запис",
    ]);
  });

  it("a juror's ETag differs from Staff's for the same Schedule", async () => {
    const { app } = createTestApp();
    const staff = await app.request(path, { headers: auth("staff") });
    const juror = await app.request(path, { headers: auth("juror") });

    expect(juror.status).toBe(200);
    expect(juror.headers.get("ETag")).not.toBe(staff.headers.get("ETag"));
  });
});

describe("Portal Schedule GET: ETag, 304 and the cache", () => {
  const portal = `/me/events/${EVENT_ID}/schedule`;
  const makeVisible = (app: Hono<AppEnv>) =>
    app.request(path, {
      method: "PATCH",
      headers: { ...auth("staff"), "Content-Type": "application/json" },
      body: JSON.stringify({ visible: true }),
    });

  it("serves the tabs with an ETag, and 304 to a matching If-None-Match", async () => {
    const { app } = createTestApp();
    await makeVisible(app);

    const first = await app.request(portal, { headers: auth("student") });
    expect(first.status).toBe(200);
    const etag = first.headers.get("ETag")!;
    expect(etag).toBeTruthy();

    const second = await app.request(portal, {
      headers: { ...auth("student"), "If-None-Match": etag },
    });
    expect(second.status).toBe(304);
    expect(await second.text()).toBe("");
  });

  it("the cache serves repeated Portal reads, and a Staff write changes the ETag", async () => {
    const { app, entryReads } = createTestApp();
    await makeVisible(app);
    const etag = (await app.request(portal, { headers: auth("student") })).headers.get("ETag")!;
    const readsBefore = entryReads();
    await app.request(portal, { headers: auth("student") });
    expect(entryReads()).toBe(readsBefore);

    expect((await addEntry(app, "Видим запис")).status).toBe(201);
    const after = await app.request(portal, {
      headers: { ...auth("student"), "If-None-Match": etag },
    });

    expect(after.status).toBe(200);
    expect(after.headers.get("ETag")).not.toBe(etag);
  });
});
