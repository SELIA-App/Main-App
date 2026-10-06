import { describe, expect, test } from "bun:test";
import { Hono } from "hono";
import { openAPIRouteHandler } from "hono-openapi";
import type { ServerDependencies } from "../../src/bootstrap/create-server-dependencies";
import { isDomainError, type DirectoryAccount, type LoggerService } from "../../src/core";
import {
  createAuthentication,
  createAuthGate,
} from "../../src/http/middleware/auth-middleware";
import { requestContextMiddleware } from "../../src/http/middleware/request-context-middleware";
import { accountRoutes } from "../../src/http/routes/account-routes";
import type { AppEnv } from "../../src/http/types";

const noopLogger: LoggerService = {
  debug: () => {},
  info: () => {},
  warn: () => {},
  error: () => {},
};

const bunTestEnv = {
  requestIP: () => ({ address: "127.0.0.1", family: "IPv4", port: 12345 }),
};

function createTestApp() {
  const account: DirectoryAccount = {
    id: "account-1",
    username: "account-1",
    email: "account@example.com",
    phone: "+359123456",
    name: "Account One",
    givenName: "Account",
    middleName: null,
    familyName: "One",
    birthdate: null,
    gender: null,
    githubUsername: "private-github",
    discordId: "private-discord",
    avatar: "https://example.com/avatar.png",
    customData: { private: true },
    createdAt: new Date("2025-02-03T04:05:06.000Z"),
    hasRole: false,
  };
  const dependencies = {
    loggerService: noopLogger,
    tokenVerifier: {
      verify: async (token: string) => ({
        type: "user" as const,
        subject: "admin",
        scopes:
          token === "registrations"
            ? ["manage:registrations"]
            : token === "events"
              ? ["manage:events"]
              : [],
      }),
    },
    participantDirectory: { listAccounts: async () => [account], ensureAllIds: async () => {} },
    registrationRepository: { listSubjectsWithRegistrations: async () => [] },
  } as unknown as ServerDependencies;

  const api = new Hono<AppEnv>()
    .use("*", requestContextMiddleware)
    .use(
      "*",
      createAuthentication({
        tokenVerifier: dependencies.tokenVerifier,
        loggerService: dependencies.loggerService,
      }),
    )
    .use("*", createAuthGate())
    .onError((error, c) => {
      if (isDomainError(error)) {
        return c.json({ message: error.message }, error.status);
      }
      return c.json({ message: "Възникна неочаквана грешка. Опитайте отново" }, 500);
    })
    .route("/", accountRoutes(dependencies));

  api.get("/openapi.json", openAPIRouteHandler(api));
  return new Hono<AppEnv>().route("/api", api);
}

function request(app: ReturnType<typeof createTestApp>, token?: string) {
  return app.request(
    "/api/accounts/empty",
    token ? { headers: { authorization: `Bearer ${token}` } } : undefined,
    bunTestEnv as never,
  );
}

describe("GET /api/accounts/empty", () => {
  test("requires authentication and either admin scope", async () => {
    const app = createTestApp();

    expect((await request(app)).status).toBe(401);
    expect((await request(app, "no-scopes")).status).toBe(403);
    expect((await request(app, "registrations")).status).toBe(200);
    expect((await request(app, "events")).status).toBe(200);
  });

  test("returns the accounts envelope with ISO creation times and no extra profile data", async () => {
    const response = await request(createTestApp(), "registrations");

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      accounts: [
        {
          id: "account-1",
          email: "account@example.com",
          phone: "+359123456",
          name: "Account One",
          givenName: "Account",
          middleName: null,
          familyName: "One",
          createdAt: "2025-02-03T04:05:06.000Z",
        },
      ],
    });
  });

  test("publishes the protected endpoint in OpenAPI", async () => {
    const app = createTestApp();
    const response = await app.request("/api/openapi.json", undefined, bunTestEnv as never);
    const document = await response.json();
    const operation = document.paths["/accounts/empty"]?.get;

    expect(response.status).toBe(200);
    expect(operation).toBeDefined();
    expect(operation.security).toEqual([{ bearerAuth: [] }]);
    expect(operation.responses["200"].content["application/json"].schema.properties.accounts.items.properties.createdAt.format).toBe("date-time");
  });
});
