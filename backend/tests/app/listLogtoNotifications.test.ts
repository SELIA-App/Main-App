import { describe, expect, test } from "bun:test";
import { listLogtoNotificationsFn } from "../../src/app/system/listLogtoNotificationsFn";
import {
  LogtoNotificationsNotConfiguredError,
  LogtoNotificationsUnavailableError,
  listLogtoNotificationsQuerySchema,
  type LogtoNotification,
  type LogtoNotificationLog,
} from "../../src/core";

function entry(overrides: Partial<LogtoNotification> = {}): LogtoNotification {
  return {
    id: 1,
    receivedAt: "2026-10-28T08:00:00.000Z",
    surface: "connector",
    handler: "email",
    event: "SignIn",
    subject: "a@example.com",
    logtoUserId: null,
    outcome: "success",
    detail: null,
    durationMs: 120,
    statusCode: 200,
    appSha: "abc123",
    ...overrides,
  };
}

function setup(log: Partial<LogtoNotificationLog>, names: Record<string, string> = {}) {
  const queries: Array<string | undefined> = [];
  const dependencies = {
    logtoNotificationLog: {
      search: async (q?: string) => {
        queries.push(q);
        return log.search!(q);
      },
    },
    participantDirectory: {
      ensureAllIds: async () => {},
      findById: async (id: string) =>
        names[id] ? { name: names[id] } : null,
    } as never,
  };
  return { dependencies, queries };
}

describe("listLogtoNotificationsFn", () => {
  test("not configured: the error propagates (503)", async () => {
    const { dependencies } = setup({
      search: async () => {
        throw new LogtoNotificationsNotConfiguredError();
      },
    });
    const error = await listLogtoNotificationsFn({}, dependencies).catch((e) => e);
    expect(error).toBeInstanceOf(LogtoNotificationsNotConfiguredError);
    expect(error.status).toBe(503);
  });

  test("upstream failure: the error propagates (502)", async () => {
    const { dependencies } = setup({
      search: async () => {
        throw new LogtoNotificationsUnavailableError();
      },
    });
    const error = await listLogtoNotificationsFn({ q: "abc" }, dependencies).catch((e) => e);
    expect(error).toBeInstanceOf(LogtoNotificationsUnavailableError);
    expect(error.status).toBe(502);
  });

  test("no query is forwarded as undefined", async () => {
    const { dependencies, queries } = setup({
      search: async () => ({ entries: [], truncated: false }),
    });
    await listLogtoNotificationsFn({}, dependencies);
    expect(queries).toEqual([undefined]);
  });

  test("phone-like queries are reduced to digits; emails and ids are not", async () => {
    const { dependencies, queries } = setup({
      search: async () => ({ entries: [], truncated: false }),
    });
    await listLogtoNotificationsFn({ q: "+359 (888) 123-456" }, dependencies);
    await listLogtoNotificationsFn({ q: "a.b+c@example.com" }, dependencies);
    await listLogtoNotificationsFn({ q: "k3j2h1g0" }, dependencies);
    expect(queries).toEqual(["359888123456", "a.b+c@example.com", "k3j2h1g0"]);
  });

  test("resolves names of distinct user ids; unknown or missing ones are null", async () => {
    const { dependencies } = setup(
      {
        search: async () => ({
          truncated: true,
          entries: [
            entry({ id: 1, logtoUserId: "u1" }),
            entry({ id: 2, logtoUserId: "u1" }),
            entry({ id: 3, logtoUserId: "ghost" }),
            entry({ id: 4, logtoUserId: null }),
          ],
        }),
      },
      { u1: "Иван Петров" },
    );
    const page = await listLogtoNotificationsFn({}, dependencies);
    expect(page.truncated).toBe(true);
    expect(page.entries.map((e) => e.userName)).toEqual([
      "Иван Петров",
      "Иван Петров",
      null,
      null,
    ]);
  });
});

describe("listLogtoNotificationsQuerySchema", () => {
  test("a phone-like query needs at least 3 digits", () => {
    expect(listLogtoNotificationsQuerySchema.safeParse({ q: "+1 2" }).success).toBe(false);
    expect(listLogtoNotificationsQuerySchema.safeParse({ q: "(12)" }).success).toBe(false);
    expect(listLogtoNotificationsQuerySchema.safeParse({ q: "+123" }).success).toBe(true);
    expect(listLogtoNotificationsQuerySchema.safeParse({ q: "abc" }).success).toBe(true);
  });
});
