import { describe, expect, test } from "bun:test";
import { listLogtoNotificationsFn } from "../../src/app/system/listLogtoNotificationsFn";
import {
  LogtoNotificationsNotConfiguredError,
  LogtoNotificationsUnavailableError,
  listLogtoNotificationsQuerySchema,
  type ListLogtoNotificationsQuery,
  type LogtoNotification,
  type LogtoNotificationLog,
} from "../../src/core";

const FIRST_PAGE = { page: 1, size: 50 } as const;
const EMPTY = { entries: [], total: 0, page: 1, size: 50 };

function entry(overrides: Partial<LogtoNotification> = {}): LogtoNotification {
  return {
    id: 1,
    receivedAt: "2026-10-28T08:00:00.000Z",
    surface: "connector",
    handler: "email",
    trigger: "SignIn",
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
  const filters: ListLogtoNotificationsQuery[] = [];
  const dependencies = {
    logtoNotificationLog: {
      search: async (filter: ListLogtoNotificationsQuery) => {
        filters.push(filter);
        return log.search!(filter);
      },
    },
    participantDirectory: {
      ensureAllIds: async () => {},
      findById: async (id: string) =>
        names[id] ? { name: names[id] } : null,
    } as never,
  };
  const queries = () => filters.map((f) => f.q);
  return { dependencies, filters, queries };
}

describe("listLogtoNotificationsFn", () => {
  test("not configured: the error propagates (503)", async () => {
    const { dependencies } = setup({
      search: async () => {
        throw new LogtoNotificationsNotConfiguredError();
      },
    });
    const error = await listLogtoNotificationsFn(FIRST_PAGE, dependencies).catch((e) => e);
    expect(error).toBeInstanceOf(LogtoNotificationsNotConfiguredError);
    expect(error.status).toBe(503);
  });

  test("upstream failure: the error propagates (502)", async () => {
    const { dependencies } = setup({
      search: async () => {
        throw new LogtoNotificationsUnavailableError();
      },
    });
    const error = await listLogtoNotificationsFn({ ...FIRST_PAGE, q: "abc" }, dependencies).catch((e) => e);
    expect(error).toBeInstanceOf(LogtoNotificationsUnavailableError);
    expect(error.status).toBe(502);
  });

  test("no query is forwarded as undefined", async () => {
    const { dependencies, queries } = setup({
      search: async () => EMPTY,
    });
    await listLogtoNotificationsFn(FIRST_PAGE, dependencies);
    expect(queries()).toEqual([undefined]);
  });

  test("filters and paging are forwarded as given", async () => {
    const { dependencies, filters } = setup({ search: async () => EMPTY });
    const filter: ListLogtoNotificationsQuery = {
      page: 3,
      size: 20,
      surface: "connector",
      handler: ["sms"],
      trigger: ["SignIn", "Register"],
      outcome: ["failed", "rejected"],
      from: "2026-11-02T22:00:00.000Z",
      to: "2026-11-03T22:00:00.000Z",
    };
    await listLogtoNotificationsFn(filter, dependencies);
    expect(filters).toEqual([{ ...filter, q: undefined }]);
  });

  test("phone-like queries are reduced to digits; emails and ids are not", async () => {
    const { dependencies, queries } = setup({
      search: async () => EMPTY,
    });
    await listLogtoNotificationsFn({ ...FIRST_PAGE, q: "+359 (888) 123-456" }, dependencies);
    await listLogtoNotificationsFn({ ...FIRST_PAGE, q: "a.b+c@example.com" }, dependencies);
    await listLogtoNotificationsFn({ ...FIRST_PAGE, q: "k3j2h1g0" }, dependencies);
    expect(queries()).toEqual(["359888123456", "a.b+c@example.com", "k3j2h1g0"]);
  });

  test("resolves names of user ids; unknown or missing ones are null; paging passes through", async () => {
    const { dependencies } = setup(
      {
        search: async () => ({
          total: 120,
          page: 2,
          size: 50,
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
    const page = await listLogtoNotificationsFn(FIRST_PAGE, dependencies);
    expect([page.total, page.page, page.size]).toEqual([120, 2, 50]);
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

  test("paging defaults to the first 50; size is capped at 100", () => {
    const parsed = listLogtoNotificationsQuerySchema.parse({});
    expect([parsed.page, parsed.size]).toEqual([1, 50]);
    expect(listLogtoNotificationsQuerySchema.safeParse({ size: "101" }).success).toBe(false);
    expect(listLogtoNotificationsQuerySchema.safeParse({ page: "0" }).success).toBe(false);
  });

  test("a single repeatable value is read as an array", () => {
    const parsed = listLogtoNotificationsQuerySchema.parse({
      outcome: "failed",
      trigger: ["SignIn", "Register"],
    });
    expect(parsed.outcome).toEqual(["failed"]);
    expect(parsed.trigger).toEqual(["SignIn", "Register"]);
    expect(listLogtoNotificationsQuerySchema.safeParse({ outcome: "bogus" }).success).toBe(false);
  });

  test("the period must end after it starts", () => {
    const from = "2026-11-03T00:00:00Z";
    expect(listLogtoNotificationsQuerySchema.safeParse({ from, to: from }).success).toBe(false);
    expect(
      listLogtoNotificationsQuerySchema.safeParse({ from, to: "2026-11-04T00:00:00+02:00" }).success,
    ).toBe(true);
  });
});
