import { describe, expect, test } from "bun:test";
import { listAuditActorsFn } from "../../src/app/audit/listAuditActorsFn";
import { listAuditLogFn } from "../../src/app/audit/listAuditLogFn";
import { listAuditLogQuerySchema } from "../../src/core";

const directory = {
  ensureAllIds: async () => {},
  findById: async (id: string) =>
    id === "nameless" ? null : { name: `Name ${id}` },
} as never;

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

describe("listAuditLogFn", () => {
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
        auditLogRepository: {
          list: async (f: unknown) => {
            filter = f;
            return [];
          },
        } as never,
        participantDirectory: directory,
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
