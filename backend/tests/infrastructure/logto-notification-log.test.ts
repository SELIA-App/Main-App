import { afterEach, describe, expect, mock, test } from "bun:test";
import {
  LogtoNotificationsNotConfiguredError,
  LogtoNotificationsUnavailableError,
} from "../../src/core";
import { createHttpLogtoNotificationLog } from "../../src/infrastructure/logto/notification-log";

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

const log = createHttpLogtoNotificationLog({
  baseUrl: "https://hooks.example.com/",
  token: "secret",
});

const upstreamEntry = {
  id: 7,
  received_at: "2026-11-03T08:15:00.123Z",
  surface: "connector",
  handler: "sms",
  trigger: "SignIn",
  subject: "359888123456",
  logto_user_id: "ab12cd34",
  outcome: "success",
  detail: null,
  duration_ms: 420,
  status_code: 200,
  app_sha: "2a4b614",
};

describe("HTTP Logto notification log", () => {
  test("sends the filters as upstream parameters, repeated ones once per value", async () => {
    let requested: URL | undefined;
    let authorization = null as string | null;
    globalThis.fetch = mock(async (input, init) => {
      requested = new URL(String(input));
      authorization = new Headers(init?.headers).get("Authorization");
      return Response.json({ entries: [], total: 0, page: 2, size: 25 });
    }) as unknown as typeof fetch;

    await log.search({
      page: 2,
      size: 25,
      q: "359888",
      surface: "connector",
      outcome: ["failed", "rejected"],
      trigger: ["SignIn"],
      from: "2026-11-02T22:00:00.000Z",
      to: "2026-11-03T22:00:00.000Z",
    });

    expect(requested?.origin + requested!.pathname).toBe(
      "https://hooks.example.com/audit-log",
    );
    expect(authorization).toBe("Bearer secret");
    const params = requested!.searchParams;
    expect(params.get("q")).toBe("359888");
    expect(params.get("surface")).toBe("connector");
    expect(params.getAll("outcome")).toEqual(["failed", "rejected"]);
    expect(params.getAll("trigger")).toEqual(["SignIn"]);
    expect(params.has("handler")).toBe(false);
    expect(params.get("from")).toBe("2026-11-02T22:00:00.000Z");
    expect(params.get("to")).toBe("2026-11-03T22:00:00.000Z");
    expect(params.get("page")).toBe("2");
    expect(params.get("size")).toBe("25");
  });

  test("maps the page to camelCase", async () => {
    globalThis.fetch = mock(async () =>
      Response.json({ entries: [upstreamEntry], total: 51, page: 1, size: 50 }),
    ) as unknown as typeof fetch;

    expect(await log.search({ page: 1, size: 50 })).toEqual({
      total: 51,
      page: 1,
      size: 50,
      entries: [
        {
          id: 7,
          receivedAt: "2026-11-03T08:15:00.123Z",
          surface: "connector",
          handler: "sms",
          trigger: "SignIn",
          subject: "359888123456",
          logtoUserId: "ab12cd34",
          outcome: "success",
          detail: null,
          durationMs: 420,
          statusCode: 200,
          appSha: "2a4b614",
        },
      ],
    });
  });

  test("an upstream error or an unexpected answer is unavailable", async () => {
    globalThis.fetch = mock(async () =>
      Response.json({ error: "size must be between 1 and 100" }, { status: 400 }),
    ) as unknown as typeof fetch;
    await expect(log.search({ page: 1, size: 50 })).rejects.toBeInstanceOf(
      LogtoNotificationsUnavailableError,
    );

    globalThis.fetch = mock(async () =>
      Response.json({ entries: [], truncated: false }),
    ) as unknown as typeof fetch;
    await expect(log.search({ page: 1, size: 50 })).rejects.toBeInstanceOf(
      LogtoNotificationsUnavailableError,
    );
  });

  test("without a URL or token it is not configured", async () => {
    await expect(
      createHttpLogtoNotificationLog({ token: "secret" }).search({ page: 1, size: 50 }),
    ).rejects.toBeInstanceOf(LogtoNotificationsNotConfiguredError);
  });
});
