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
export function createLogtoParticipantDirectory(
  config: LogtoParticipantDirectoryConfig,
): ParticipantDirectory {
  const usersEndpoint = `${normalizeEndpoint(config.endpoint)}/api/users`;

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
  };
}
