import { afterEach, describe, expect, mock, test } from "bun:test";
import { createLogtoParticipantDirectory } from "../../src/infrastructure/logto/participant-directory";

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe("Logto participant directory profile cache", () => {
  test("fresh lookup bypasses cached data changed through Logto Account API", async () => {
    let profileReadCount = 0;
    globalThis.fetch = mock(async () => {
      profileReadCount += 1;
      return Response.json({
        id: "participant-1",
        username: null,
        primaryEmail: null,
        primaryPhone: null,
        name: null,
        avatar: null,
        profile: { givenName: "Мария" },
        customData:
          profileReadCount === 1 ? {} : { teacherSubject: "Математика" },
      });
    }) as unknown as typeof fetch;

    const directory = createLogtoParticipantDirectory({
      endpoint: "https://logto.example.com",
      tokenProvider: { getToken: async () => "token" },
      cacheTtlMs: 60_000,
    });

    expect(
      (await directory.findById("participant-1"))?.customData.teacherSubject,
    ).toBeUndefined();
    expect(
      (await directory.findByIdFresh?.("participant-1"))?.customData
        .teacherSubject,
    ).toBe("Математика");
    expect(profileReadCount).toBe(2);
  });

  test("invalidates a cached profile after patching it", async () => {
    let profileReadCount = 0;
    let patchedBody: unknown;
    let patchedUrl: string | undefined;
    globalThis.fetch = mock(async (input, init) => {
      if (init?.method === "PATCH") {
        patchedUrl = String(input);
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
    }) as unknown as typeof fetch;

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

    // The /profile endpoint merges; PATCH /users/:id would replace the whole
    // profile and drop the fields that were not sent.
    expect(patchedUrl).toBe(
      "https://logto.example.com/api/users/participant-1/profile",
    );
    expect(patchedBody).toEqual({
      profile: { givenName: "Ново", gender: "female" },
    });

    expect((await directory.findById("participant-1"))?.givenName).toBe("Ново");
    expect(profileReadCount).toBe(2);
  });

  test("merges customData through the custom-data endpoint and drops the cached profile", async () => {
    let profileReadCount = 0;
    let patch: { url: string; body: unknown } | undefined;
    globalThis.fetch = mock(async (input: any, init: any) => {
      if (init?.method === "PATCH") {
        patch = { url: String(input), body: JSON.parse(String(init.body)) };
        return Response.json({ participantCode: "24001" });
      }

      profileReadCount += 1;
      return Response.json({
        id: "participant-1",
        username: null,
        primaryEmail: "participant@example.com",
        primaryPhone: null,
        name: null,
        avatar: null,
        customData: profileReadCount === 1 ? {} : { participantCode: "24001" },
      });
    }) as unknown as typeof fetch;

    const directory = createLogtoParticipantDirectory({
      endpoint: "https://logto.example.com",
      tokenProvider: { getToken: async () => "token" },
      cacheTtlMs: 60_000,
    });

    expect((await directory.findById("participant-1"))?.customData).toEqual({});
    expect(
      await directory.mergeCustomData("participant-1", { participantCode: "24001" }),
    ).toBe(true);

    expect(patch).toEqual({
      url: "https://logto.example.com/api/users/participant-1/custom-data",
      body: { customData: { participantCode: "24001" } },
    });
    expect((await directory.findById("participant-1"))?.customData).toEqual({
      participantCode: "24001",
    });
    expect(profileReadCount).toBe(2);
  });

  test("lists paged accounts with creation times and only user-role membership", async () => {
    const firstPage = Array.from({ length: 100 }, (_, index) => ({
      id: `account-${index}`,
      createdAt: Date.UTC(2025, 0, 1) + index,
      username: null,
      primaryEmail: `account-${index}@example.com`,
      primaryPhone: null,
      name: null,
      avatar: null,
    }));
    const requestedUrls: string[] = [];
    globalThis.fetch = mock(async (input) => {
      const url = new URL(String(input));
      requestedUrls.push(url.pathname + url.search);
      if (url.pathname === "/api/users") {
        return Response.json(
          url.searchParams.get("page") === "1"
            ? firstPage
            : [
                {
                  id: "account-100",
                  createdAt: 1735689600100,
                  username: null,
                  primaryEmail: "account-100@example.com",
                  primaryPhone: null,
                  name: null,
                  avatar: null,
                },
              ],
        );
      }
      if (url.pathname === "/api/roles") {
        return Response.json([
          { id: "organizer", name: "Organizer", type: "User" },
          { id: "m2m", name: "Service", type: "MachineToMachine" },
        ]);
      }
      if (url.pathname === "/api/roles/organizer/users") {
        return Response.json([{ id: "account-0" }]);
      }
      throw new Error(`Unexpected Logto request: ${url}`);
    }) as unknown as typeof fetch;

    const directory = createLogtoParticipantDirectory({
      endpoint: "https://logto.example.com",
      tokenProvider: { getToken: async () => "token" },
      cacheTtlMs: 60_000,
    });
    const accounts = await directory.listAccounts();

    expect(accounts).toHaveLength(101);
    expect(accounts[0]?.createdAt).toEqual(new Date(Date.UTC(2025, 0, 1)));
    expect(accounts[0]?.hasRole).toBe(true);
    expect(accounts[1]?.hasRole).toBe(false);
    expect(requestedUrls).toContain("/api/users?page=1&page_size=100");
    expect(requestedUrls).toContain("/api/users?page=2&page_size=100");
    expect(requestedUrls).toContain(
      "/api/roles/organizer/users?page=1&page_size=100",
    );
    expect(requestedUrls.some((url) => url.includes("/roles/m2m/users"))).toBe(
      false,
    );
  });
});

describe("Logto participant directory roles", () => {
  const user = (id: string) => ({
    id,
    username: null,
    primaryEmail: null,
    primaryPhone: null,
    name: id,
    avatar: null,
  });

  function serve(posted: { url: string; body: unknown }[] = []) {
    globalThis.fetch = mock(async (input, init) => {
      const url = String(input);
      if (init?.method === "POST") {
        posted.push({ url, body: JSON.parse(String(init.body)) });
        return new Response(null, { status: 201 });
      }
      if (init?.method === "DELETE") {
        posted.push({ url, body: "DELETE" });
        return new Response(null, { status: 204 });
      }
      const path = new URL(url).pathname;
      if (path === "/api/roles") {
        return Response.json([
          { id: "r1", name: "Админ програма", type: "User" },
          { id: "r2", name: "Чужда", type: "User" },
          { id: "r3", name: "Service consumer", type: "MachineToMachine" },
        ]);
      }
      if (path === "/api/roles/r1/scopes") {
        return Response.json([
          { id: "s1", name: "schedule:admin", resource: { indicator: "https://api.ours" } },
          { id: "s2", name: "other:thing", resource: { indicator: "https://api.other" } },
        ]);
      }
      if (path === "/api/roles/r2/scopes") {
        return Response.json([
          { id: "s3", name: "schedule:admin", resource: { indicator: "https://api.other" } },
        ]);
      }
      if (path === "/api/roles/r3/scopes") return Response.json([]);
      if (path === "/api/roles/r1/users") return Response.json([user("u1")]);
      if (path === "/api/roles/r2/users") return Response.json([user("u2")]);
      return new Response("unexpected", { status: 500 });
    }) as unknown as typeof fetch;
  }

  const directory = () =>
    createLogtoParticipantDirectory({
      endpoint: "https://logto.example.com",
      tokenProvider: { getToken: async () => "token" },
      apiResource: "https://api.ours",
      cacheTtlMs: 60_000,
    });

  test("lists only User roles with permissions of our API resource", async () => {
    serve();
    expect(await directory().listRoles()).toEqual([
      { id: "r1", name: "Админ програма", permissions: ["schedule:admin"], subjects: ["u1"] },
    ]);
  });

  test("a same-named permission of another resource does not make someone Staff", async () => {
    serve();
    const users = await directory().listByAnyScope(["schedule:admin"]);
    expect(users.map((u) => u.id)).toEqual(["u1"]);
  });

  test("assigns a role by id", async () => {
    const posted: { url: string; body: unknown }[] = [];
    serve(posted);
    await directory().assignRole("u2", "r1");
    expect(posted).toEqual([
      { url: "https://logto.example.com/api/users/u2/roles", body: { roleIds: ["r1"] } },
    ]);
  });

  test("takes a role by id", async () => {
    const posted: { url: string; body: unknown }[] = [];
    serve(posted);
    await directory().removeRole("u2", "r1");
    expect(posted).toEqual([
      { url: "https://logto.example.com/api/users/u2/roles/r1", body: "DELETE" },
    ]);
  });
});

describe("Logto participant directory sign-in accounts", () => {
  const directory = () =>
    createLogtoParticipantDirectory({
      endpoint: "https://logto.example.com",
      tokenProvider: { getToken: async () => "token" },
      cacheTtlMs: 60_000,
    });

  test("creates the account with the password, names and normalised phone", async () => {
    let sent: Record<string, unknown> | undefined;
    globalThis.fetch = mock(async (_input, init) => {
      sent = JSON.parse(String(init?.body));
      return Response.json({
        id: "new-1",
        username: null,
        primaryEmail: "ana@example.com",
        primaryPhone: "359888123456",
        name: "Ана Петрова",
        profile: { givenName: "Ана", familyName: "Петрова" },
      });
    }) as unknown as typeof fetch;

    const profile = await directory().createSignInAccount({
      email: " Ana@Example.com ",
      phone: "0888 123 456",
      givenName: " Ана ",
      familyName: "Петрова",
      password: "Ab3_cdefghkm",
    });
    expect(sent).toEqual({
      primaryEmail: "ana@example.com",
      primaryPhone: "359888123456",
      password: "Ab3_cdefghkm",
      name: "Ана Петрова",
      profile: { givenName: "Ана", familyName: "Петрова" },
    });
    expect(profile.id).toBe("new-1");
  });

  test("a taken e-mail or phone is refused, never reused", async () => {
    globalThis.fetch = mock(async () => new Response("{}", { status: 422 })) as unknown as typeof fetch;
    await expect(
      directory().createSignInAccount({
        email: "ana@example.com",
        phone: "0888123456",
        givenName: "Ана",
        familyName: "Петрова",
        password: "Ab3_cdefghkm",
      }),
    ).rejects.toThrow("Вече има профил с този имейл или телефон");
  });

  test("finds every account holding the e-mail or the phone", async () => {
    globalThis.fetch = mock(async (input) => {
      const url = new URL(String(input));
      const user = url.searchParams.has("search.primaryEmail")
        ? { id: "a", primaryEmail: "ana@example.com", primaryPhone: null }
        : { id: "b", primaryEmail: null, primaryPhone: "359888123456" };
      return Response.json([{ username: null, name: null, profile: {}, ...user }]);
    }) as unknown as typeof fetch;
    const found = await directory().findByIdentifiers({
      email: "ana@example.com",
      phone: "0888123456",
    });
    expect(found.map((p) => p.id)).toEqual(["a", "b"]);
  });
});
