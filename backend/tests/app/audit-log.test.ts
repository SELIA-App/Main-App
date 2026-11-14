import { describe, expect, test } from "bun:test";
import { listAuditActorsFn } from "../../src/app/audit/listAuditActorsFn";
import { listAuditLogFn } from "../../src/app/audit/listAuditLogFn";
import { listAuditLogQuerySchema } from "../../src/core";
import {
  auditEntry,
  auditNameDependencies,
  directory,
} from "./audit-test-support";

describe("listAuditLogQuerySchema", () => {
  test("accepts one action or several, always yielding a list", () => {
    expect(
      listAuditLogQuerySchema.parse({ action: "PATCH /registrations/:id" })
        .action,
    ).toEqual(["PATCH /registrations/:id"]);
    expect(
      listAuditLogQuerySchema.parse({
        action: ["POST /a", "DELETE /b"],
      }).action,
    ).toEqual(["POST /a", "DELETE /b"]);
  });

  test("rejects an action that isn't `METHOD /route`", () => {
    expect(
      listAuditLogQuerySchema.safeParse({ action: "GET /registrations" })
        .success,
    ).toBe(false);
  });
});

describe("listAuditLogQuerySchema: no-event and module filters", () => {
  test("noEvent is a boolean query flag", () => {
    expect(listAuditLogQuerySchema.parse({ noEvent: "true" }).noEvent).toBe(true);
    expect(listAuditLogQuerySchema.parse({ noEvent: "false" }).noEvent).toBe(
      false,
    );
  });

  test("noEvent excludes an eventId", () => {
    expect(
      listAuditLogQuerySchema.safeParse({
        noEvent: "true",
        eventId: "00000000-0000-4000-8000-000000000001",
      }).success,
    ).toBe(false);
  });

  test("module must be a known module", () => {
    expect(listAuditLogQuerySchema.parse({ module: "system" }).module).toBe(
      "system",
    );
    expect(listAuditLogQuerySchema.safeParse({ module: "x" }).success).toBe(
      false,
    );
  });
});

describe("listAuditLogFn", () => {
  const listWith = async (query: object) => {
    let filter: Record<string, unknown> | undefined;
    const page = await listAuditLogFn(listAuditLogQuerySchema.parse(query), {
      ...auditNameDependencies().dependencies,
      auditLogRepository: {
        list: async (f: Record<string, unknown>) => {
          filter = f;
          return [];
        },
      } as never,
    });
    return { filter, page };
  };

  test("passes the no-event filter on", async () => {
    expect((await listWith({ noEvent: "true" })).filter).toMatchObject({
      noEvent: true,
    });
  });

  test("turns the module into the actions of that module", async () => {
    const { filter } = await listWith({ module: "system" });
    expect(filter?.actions).toContain("POST /schools");
    expect(filter?.actions).not.toContain("POST /events");
  });

  test("an action outside the module matches nothing", async () => {
    const { filter, page } = await listWith({
      module: "system",
      action: "POST /events",
    });
    expect(filter).toBeUndefined();
    expect(page).toEqual({ entries: [], nextBefore: null });
  });

  test("an action inside the module stays the filter", async () => {
    const { filter } = await listWith({
      module: "system",
      action: ["POST /schools", "POST /events"],
    });
    expect(filter?.actions).toEqual(["POST /schools"]);
  });

  test("entries carry module, event name and object name", async () => {
    const entry = auditEntry({
      eventId: "ev-1",
      method: "PATCH",
      route: "/events/:id",
      params: { id: "ev-1" },
    });
    const page = await listAuditLogFn(listAuditLogQuerySchema.parse({}), {
      ...auditNameDependencies({
        eventRepository: [{ id: "ev-1", name: "Конкурс 2026", shortName: "К26" }],
      }).dependencies,
      auditLogRepository: { list: async () => [entry] } as never,
    });
    expect(page.entries[0]).toMatchObject({
      module: "events",
      eventName: "К26",
      objectName: "К26",
      objects: ["К26"],
    });
  });

  test("passes the action and period filters to the repository", async () => {
    let filter: unknown;
    await listAuditLogFn(
      listAuditLogQuerySchema.parse({
        eventId: "00000000-0000-4000-8000-000000000001",
        action: "PATCH /registrations/:id",
        from: "2026-10-01T00:00:00+03:00",
        to: "2026-10-02T00:00:00+03:00",
      }),
      {
        ...auditNameDependencies().dependencies,
        auditLogRepository: {
          list: async (f: unknown) => {
            filter = f;
            return [];
          },
        } as never,
      },
    );

    expect(filter).toMatchObject({
      actions: ["PATCH /registrations/:id"],
      from: new Date("2026-09-30T21:00:00.000Z"),
      to: new Date("2026-10-01T21:00:00.000Z"),
    });
  });
});

describe("listAuditActorsFn", () => {
  test("resolves user names, leaves services unnamed, sorts by name", async () => {
    const { actors } = await listAuditActorsFn(
      { eventId: "00000000-0000-4000-8000-000000000001" },
      {
        auditLogRepository: {
          listActors: async () => [
            { actorSubject: "zeta", actorKind: "user" },
            { actorSubject: "m2m-client", actorKind: "service" },
            { actorSubject: "alpha", actorKind: "user" },
          ],
        } as never,
        participantDirectory: directory,
      },
    );

    expect(actors).toEqual([
      { subject: "m2m-client", kind: "service", name: null },
      { subject: "alpha", kind: "user", name: "Name alpha" },
      { subject: "zeta", kind: "user", name: "Name zeta" },
    ]);
  });
});
