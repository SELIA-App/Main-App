import { describe, expect, test } from "bun:test";
import type { DirectoryAccount } from "../../src/core";
import { listEmptyAccountsFn } from "../../src/app/participant/listEmptyAccountsFn";

function account(
  id: string,
  createdAt: string,
  hasRole = false,
): DirectoryAccount {
  return {
    id,
    username: `user-${id}`,
    email: `${id}@example.com`,
    phone: null,
    name: `Name ${id}`,
    givenName: `Given ${id}`,
    middleName: null,
    familyName: `Family ${id}`,
    birthdate: null,
    gender: null,
    githubUsername: null,
    discordId: null,
    avatar: null,
    customData: { secret: "not exposed" },
    createdAt: new Date(createdAt),
    hasRole,
  };
}

describe("listEmptyAccountsFn", () => {
  test("excludes participants, guardians, and staff, and returns safe newest-first projections", async () => {
    const result = await listEmptyAccountsFn({
      participantDirectory: {
        listAccounts: async () => [
          account("oldest", "2024-01-01T00:00:00.000Z"),
          account("own-registration", "2024-03-01T00:00:00.000Z"),
          account("staff", "2024-04-01T00:00:00.000Z", true),
          account("newest", "2024-06-01T00:00:00.000Z"),
          account("guardian-registration", "2024-05-01T00:00:00.000Z"),
        ],
        ensureAllIds: async () => {}
      } as never,
      registrationRepository: {
        listSubjectsWithRegistrations: async () => [
          "own-registration",
          "guardian-registration",
        ],
      } as never,
    });

    expect(result.map(({ id }) => id)).toEqual(["newest", "oldest"]);
    expect(Object.keys(result[0]!).sort()).toEqual(
      [
        "createdAt",
        "email",
        "familyName",
        "givenName",
        "id",
        "middleName",
        "name",
        "phone",
      ].sort(),
    );
    expect(result[0]).toEqual({
      id: "newest",
      email: "newest@example.com",
      phone: null,
      name: "Name newest",
      givenName: "Given newest",
      middleName: null,
      familyName: "Family newest",
      createdAt: new Date("2024-06-01T00:00:00.000Z"),
    });
  });
});
