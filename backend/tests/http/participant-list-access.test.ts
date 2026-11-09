import { describe, expect, test } from "bun:test";
import { Hono } from "hono";
import {
  isDomainError,
  type LoggerService,
  type ParticipantProfile,
  type Principal,
  type TokenVerifier,
} from "../../src/core";
import {
  createAuthentication,
  createAuthGate,
} from "../../src/http/middleware/auth-middleware";
import { registrationRoutes } from "../../src/http/routes/registration-routes";
import type { AppEnv } from "../../src/http/types";
import { makeAccommodationDeps, registration } from "../accommodation/fakes";

// The data behind the event participant page and its expanded table.

const EVENT = "event-1";

const noopLogger: LoggerService = {
  debug: () => {},
  info: () => {},
  warn: () => {},
  error: () => {},
};

const SCOPES_BY_TOKEN: Record<string, string[]> = {
  participant: [],
  jury: ["scoring:jury"],
  "system-admin": ["system:admin"],
  organizer: ["events:admin"],
  logistics: ["logistics:admin"],
};

const tokenVerifier: TokenVerifier = {
  async verify(token: string): Promise<Principal> {
    const scopes = SCOPES_BY_TOKEN[token];
    if (!scopes) throw new Error("Invalid token");
    return { type: "user", subject: `${token}-1`, scopes };
  },
};

const profile = (id: string, name: string): ParticipantProfile => ({
  id,
  username: null,
  email: `${id}@example.com`,
  phone: "0888123456",
  name,
  givenName: name,
  middleName: null,
  familyName: null,
  birthdate: "2010-01-01",
  gender: "female",
  githubUsername: null,
  discordId: null,
  avatar: null,
  customData: {},
});

function buildApp() {
  const { dependencies } = makeAccommodationDeps({
    schools: [{ id: "s1", fullName: "School One", shortName: "S1", settlement: "Sofia" }],
    registrations: [
      registration({ id: "r1", schoolId: "s1" }),
      registration({ id: "r2", schoolId: "s1", status: "waitlisted" }),
      registration({ id: "r3", status: "cancelled_by_participant" }),
    ],
  });
  const profiles = new Map([
    ["sub-r1", profile("sub-r1", "Мария")],
    ["sub-r2", profile("sub-r2", "Иван")],
    ["sub-r3", profile("sub-r3", "Анна")],
  ]);
  const deps = {
    ...(dependencies as object),
    participantDirectory: {
      findById: async (id: string) => profiles.get(id) ?? null,
      listByScope: async () => [],
      ensureAllIds: async () => {},
    },
    categoryRepository: { get: async () => null, listByEvent: async () => [] },
    criterionRepository: { listByEventCategory: async () => [] },
    scoreRepository: { listByRegistrationIds: async () => [] },
    eventScoringConfigRepository: { findScope: async () => null },
    subcategoryRepository: { get: async () => null, listByEvent: async () => [] },
    eventRepository: { get: async () => ({ currentPhaseId: null }) },
    phaseRepository: { get: async () => null, listByEvent: async () => [] },
    eventTeamRepository: { listByEvent: async () => [] },
    juryAssignmentRepository: { listByEvent: async () => [] },
  } as never;

  return new Hono<AppEnv>()
    .use("*", createAuthentication({ tokenVerifier, loggerService: noopLogger }))
    .use("*", createAuthGate())
    .onError((error, c) =>
      isDomainError(error)
        ? c.json({ message: error.message }, error.status)
        : c.json({ message: String(error) }, 500),
    )
    .route("/", registrationRoutes(deps));
}

const app = buildApp();

const list = (token?: string, query = "") =>
  app.request(`/events/${EVENT}/participants${query}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });

describe("GET /events/:eventId/participants access", () => {
  test("anonymous and invalid-token requests get no participant data", async () => {
    for (const token of [undefined, "forged"]) {
      for (const query of ["", "?includeCancelled=true"]) {
        const response = await list(token, query);
        expect(response.status).toBe(401);
        expect(await response.text()).not.toContain("example.com");
      }
    }
  });

  test("accounts without a participant-list permission are refused", async () => {
    for (const token of ["participant", "jury", "system-admin"]) {
      const response = await list(token);
      expect(response.status).toBe(403);
      expect(await response.text()).not.toContain("example.com");
    }
  });

  test("an organizer gets every field group of the active registrations", async () => {
    const response = await list("organizer");
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      groups: string[];
      participants: { id: string; personal?: { email: string | null } }[];
    };
    expect(body.groups).toEqual([
      "basics",
      "travel",
      "accommodation",
      "personal",
      "certificates",
      "admin",
    ]);
    expect(body.participants.map((row) => row.id)).toEqual(["r1", "r2"]);
    expect(body.participants[0]!.personal?.email).toBe("sub-r1@example.com");
  });

  test("cancelled registrations are for organizers only", async () => {
    const organizer = (await (await list("organizer", "?includeCancelled=true")).json()) as {
      participants: { id: string }[];
    };
    expect(organizer.participants.map((row) => row.id)).toEqual(["r1", "r2", "r3"]);
    expect((await list("logistics", "?includeCancelled=true")).status).toBe(403);
  });

  test("query parameters cannot add field groups beyond the caller's permissions", async () => {
    const response = await list("logistics", "?groups=personal,admin&fields=email&scopes=events:admin");
    expect(response.status).toBe(200);
    const body = (await response.json()) as { groups: string[]; participants: object[] };
    expect(body.groups).toEqual(["basics", "travel"]);
    expect(Object.keys(body.participants[0]!).sort()).toEqual(["basics", "id", "travel"]);
    expect(JSON.stringify(body)).not.toContain("example.com");
  });
});
