import { afterEach, describe, expect, mock, test } from "bun:test";
import { createLogtoParticipantDirectory } from "../../src/infrastructure/logto/participant-directory";

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe("Logto participant directory profile cache", () => {
  test("invalidates a cached profile after patching it", async () => {
    let profileReadCount = 0;
    let patchedBody: unknown;
    globalThis.fetch = mock(async (_input, init) => {
      if (init?.method === "PATCH") {
        patchedBody = JSON.parse(String(init.body));
        return new Response(null, { status: 200 });
      }

      profileReadCount += 1;
      return Response.json({
        id: "participant-1",
        username: null,
        primaryEmail: "participant@example.com",
        primaryPhone: null,
        name: null,
        avatar: null,
        profile: { givenName: profileReadCount === 1 ? "Старо" : "Ново" },
      });
    }) as typeof fetch;

    const directory = createLogtoParticipantDirectory({
      endpoint: "https://logto.example.com",
      tokenProvider: { getToken: async () => "token" },
      cacheTtlMs: 60_000,
    });

    expect((await directory.findById("participant-1"))?.givenName).toBe(
      "Старо",
    );
    expect((await directory.findById("participant-1"))?.givenName).toBe(
      "Старо",
    );
    expect(profileReadCount).toBe(1);

    await directory.patchById("participant-1", {
      givenName: "Ново",
      gender: "female",
    });

    expect(patchedBody).toEqual({
      profile: { givenName: "Ново", gender: "female" },
    });

    expect((await directory.findById("participant-1"))?.givenName).toBe("Ново");
    expect(profileReadCount).toBe(2);
  });
});
