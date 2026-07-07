import type { ParticipantDirectory, ParticipantProfile } from "../../core";
import type { ManagementTokenProvider } from "./management-token-provider";

export interface LogtoParticipantDirectoryConfig {
  /** Logto tenant endpoint; users are read from `${endpoint}/api/users/:id`. */
  endpoint: string;
  tokenProvider: ManagementTokenProvider;
}

interface LogtoIdentity {
  userId?: string;
  details?: Record<string, unknown>;
}

interface LogtoUser {
  id: string;
  username: string | null;
  primaryEmail: string | null;
  primaryPhone: string | null;
  name: string | null;
  avatar: string | null;
  profile?: {
    givenName?: string | null;
    middleName?: string | null;
    familyName?: string | null;
    birthdate?: string | null;
    gender?: string | null;
  };
  identities?: Record<string, LogtoIdentity>;
  customData?: Record<string, unknown>;
}

function normalizeEndpoint(endpoint: string): string {
  return endpoint.replace(/\/+$/, "");
}

function identityDetail(
  identity: LogtoIdentity | undefined,
  ...keys: string[]
): string | null {
  if (!identity?.details) return null;
  for (const key of keys) {
    const value = identity.details[key];
    if (typeof value === "string" && value) return value;
  }
  return null;
}

function toProfile(user: LogtoUser): ParticipantProfile {
  const github = user.identities?.github;
  const discord = user.identities?.discord;
  return {
    id: user.id,
    username: user.username ?? null,
    email: user.primaryEmail ?? null,
    phone: user.primaryPhone ?? null,
    name: user.name ?? null,
    givenName: user.profile?.givenName ?? null,
    middleName: user.profile?.middleName ?? null,
    familyName: user.profile?.familyName ?? null,
    birthdate: user.profile?.birthdate ?? null,
    gender: user.profile?.gender ?? null,
    githubUsername: identityDetail(github, "login", "username", "name"),
    discordId: discord?.userId ?? null,
    avatar: user.avatar ?? null,
    customData: user.customData ?? {},
  };
}

/**
 * ParticipantDirectory backed by Logto's Management API, authenticated with the
 * service's own M2M token. Reads are on demand — nothing is persisted here.
 */
interface LogtoRole {
  id: string;
  name: string;
}

interface LogtoScope {
  id: string;
  name: string;
}

export function createLogtoParticipantDirectory(
  config: LogtoParticipantDirectoryConfig,
): ParticipantDirectory {
  const base = normalizeEndpoint(config.endpoint);
  const usersEndpoint = `${base}/api/users`;

  async function getJson<T>(path: string): Promise<T> {
    const token = await config.tokenProvider.getToken();
    const response = await fetch(`${base}${path}`, {
      headers: { authorization: `Bearer ${token}` },
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      throw new Error(
        `Logto Management API error (${response.status}): ${detail}`,
      );
    }
    return (await response.json()) as T;
  }

  // Logto caps page_size at 100 and validates the page params, so page through
  // explicitly (page is 1-based) until a short page signals the end.
  async function getAllPaged<T>(path: string): Promise<T[]> {
    const pageSize = 100;
    const out: T[] = [];
    for (let page = 1; ; page += 1) {
      const batch = await getJson<T[]>(
        `${path}?page=${page}&page_size=${pageSize}`,
      );
      out.push(...batch);
      if (batch.length < pageSize) break;
    }
    return out;
  }

  return {
    async findById(subject: string): Promise<ParticipantProfile | null> {
      const token = await config.tokenProvider.getToken();
      const response = await fetch(
        `${usersEndpoint}/${encodeURIComponent(subject)}`,
        { headers: { authorization: `Bearer ${token}` } },
      );

      if (response.status === 404) {
        return null;
      }
      if (!response.ok) {
        const detail = await response.text().catch(() => "");
        throw new Error(
          `Logto Management API error (${response.status}): ${detail}`,
        );
      }

      const user = (await response.json()) as LogtoUser;
      return toProfile(user);
    },

    async listByScope(scopeName: string): Promise<ParticipantProfile[]> {
      // Roles → their scopes → the roles that grant this scope → their users.
      const roles = await getAllPaged<LogtoRole>("/api/roles");
      const granting: string[] = [];
      for (const role of roles) {
        const scopes = await getAllPaged<LogtoScope>(
          `/api/roles/${encodeURIComponent(role.id)}/scopes`,
        );
        if (scopes.some((s) => s.name === scopeName)) granting.push(role.id);
      }

      const byId = new Map<string, ParticipantProfile>();
      for (const roleId of granting) {
        const users = await getAllPaged<LogtoUser>(
          `/api/roles/${encodeURIComponent(roleId)}/users`,
        );
        for (const user of users) byId.set(user.id, toProfile(user));
      }
      return [...byId.values()];
    },
  };
}
