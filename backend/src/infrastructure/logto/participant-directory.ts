import { z } from "zod";
import {
  DirectoryIdentifierConflictError,
  InvalidDirectoryInputError,
  normalizeLogtoPhone,
  participantRegistrationProfileSchema,
} from "../../core";
import type {
  CreateParticipantAccountInput,
  CreateSignInAccountInput,
  DirectoryAccount,
  DirectoryRole,
  ExactParticipantIdentifier,
  ParticipantDirectory,
  ParticipantProfile,
  PatchParticipantProfileFields,
} from "../../core";
import type { ManagementTokenProvider } from "./management-token-provider";

export interface LogtoParticipantDirectoryConfig {
  /** Logto tenant endpoint; users are read from `${endpoint}/api/users/:id`. */
  endpoint: string;
  tokenProvider: ManagementTokenProvider;
  /**
   * Our API resource indicator: only roles and permissions of this resource are
   * ours. Unset (tests), a permission is ours by its name alone.
   */
  apiResource?: string;
  /**
   * How long resolved lookups are cached (ms). Collapses the per-registration
   * N+1 of the admin participant list into far fewer Management API calls and
   * dedupes concurrent lookups of the same key. Trade-off: a profile edited in
   * Logto can read stale for up to this long. Default 30s; set 0 to disable.
   */
  cacheTtlMs?: number;
}

const DEFAULT_CACHE_TTL_MS = 30_000;
/** Prune expired entries once a cache grows past this many keys. */
const CACHE_PRUNE_THRESHOLD = 1000;

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

/**
 * A tiny time-bounded memoizer with single-flight: concurrent misses for the
 * same key share one in-flight load, and expired entries are pruned lazily so
 * the map cannot grow without bound.
 */
function createTtlCache<T>(ttlMs: number) {
  const entries = new Map<string, CacheEntry<T>>();
  const inFlight = new Map<string, Promise<T>>();

  function prune(now: number): void {
    for (const [key, entry] of entries) {
      if (entry.expiresAt <= now) entries.delete(key);
    }
  }

  return {
    clear(): void {
      entries.clear();
    },
    delete(key: string): void {
      entries.delete(key);
    },
    has(key: string): boolean {
      if (inFlight.has(key)) return true;
      const entry = entries.get(key);
      return entry != null && entry.expiresAt > Date.now();
    },
    set(key: string, value: T): void {
      if (inFlight.has(key)) return;
      entries.set(key, { value, expiresAt: Date.now() + ttlMs });
    },
    resolve(key: string, load: () => Promise<T>): Promise<T> {
      if (ttlMs <= 0) return load();

      const now = Date.now();
      const cached = entries.get(key);
      if (cached && cached.expiresAt > now) return Promise.resolve(cached.value);

      const pending = inFlight.get(key);
      if (pending) return pending;

      const promise = load()
        .then((value) => {
          if (entries.size >= CACHE_PRUNE_THRESHOLD) prune(Date.now());
          entries.set(key, { value, expiresAt: Date.now() + ttlMs });
          return value;
        })
        .finally(() => inFlight.delete(key));
      inFlight.set(key, promise);
      return promise;
    },
  };
}

interface LogtoIdentity {
  userId?: string;
  details?: Record<string, unknown>;
}

interface LogtoUser {
  id: string;
  createdAt: number;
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
  type?: string;
}

interface LogtoScope {
  id: string;
  name: string;
  resource?: { indicator?: string };
}

export function createLogtoParticipantDirectory(
  config: LogtoParticipantDirectoryConfig,
): ParticipantDirectory {
  const base = normalizeEndpoint(config.endpoint);
  const usersEndpoint = `${base}/api/users`;
  const ttlMs = config.cacheTtlMs ?? DEFAULT_CACHE_TTL_MS;
  const profileCache = createTtlCache<ParticipantProfile | null>(ttlMs);
  const scopeCache = createTtlCache<ParticipantProfile[]>(ttlMs);
  const accountsCache = createTtlCache<DirectoryAccount[]>(ttlMs);
  // Roles are shown on the team page, where someone may have just changed them
  // in the Logto console: keep them fresh for at most a minute.
  const rolesCache = createTtlCache<DirectoryRole[]>(Math.min(ttlMs, 60_000));

  /** A scope of our API resource (by name alone when the resource is not reported). */
  const isOurs = (scope: LogtoScope): boolean =>
    !config.apiResource ||
    !scope.resource?.indicator ||
    scope.resource.indicator === config.apiResource;

  function clearCaches(): void {
    scopeCache.clear();
    accountsCache.clear();
    rolesCache.clear();
  }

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

  async function ensureAllIds(subjects: string[], batchSize: number = 50): Promise<void> {
    subjects = subjects.filter(s => !profileCache.has(s));

    for (let i = 0; i < subjects.length; i += batchSize) {
      const params = new URLSearchParams({
        mode: 'exact',
        joint: 'or',
        isCaseSensitive: 'true',
        page: '1',
        page_size: batchSize.toString()
      });

      for (const subject of subjects.slice(i, i + batchSize)) params.append('search.id', subject);

      const batch = await getJson<LogtoUser[]>(`/api/users?${params}`);
      for (const user of batch) profileCache.set(user.id, toProfile(user));
    }
  }

  async function fetchById(
    subject: string,
  ): Promise<ParticipantProfile | null> {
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
  }

  async function fetchAccounts(): Promise<DirectoryAccount[]> {
    const [users, roles] = await Promise.all([
      getAllPaged<LogtoUser>("/api/users"),
      getAllPaged<LogtoRole>("/api/roles"),
    ]);
    const userRoles = roles.filter((role) => role.type !== "MachineToMachine");
    const roleUsers = await Promise.all(
      userRoles.map((role) =>
        getAllPaged<LogtoUser>(
          `/api/roles/${encodeURIComponent(role.id)}/users`,
        ),
      ),
    );
    const staffIds = new Set(
      roleUsers.flatMap((roleMembers) => roleMembers.map((user) => user.id)),
    );

    return users.map((user) => ({
      ...toProfile(user),
      createdAt: new Date(user.createdAt),
      hasRole: staffIds.has(user.id),
    }));
  }

  async function fetchByAnyScope(
    scopeNames: readonly string[],
  ): Promise<ParticipantProfile[]> {
    // Roles → their scopes → the roles that grant any of these scopes → their users.
    const wanted = new Set(scopeNames);
    const roles = await getAllPaged<LogtoRole>("/api/roles");
    const roleScopes = await Promise.all(
      roles.map((role) =>
        getAllPaged<LogtoScope>(`/api/roles/${encodeURIComponent(role.id)}/scopes`),
      ),
    );
    const granting = roles.filter((_, i) =>
      roleScopes[i]!.some((scope) => isOurs(scope) && wanted.has(scope.name)),
    );

    const byId = new Map<string, ParticipantProfile>();
    const roleUsers = await Promise.all(
      granting.map((role) =>
        getAllPaged<LogtoUser>(`/api/roles/${encodeURIComponent(role.id)}/users`),
      ),
    );
    for (const users of roleUsers) {
      for (const user of users) byId.set(user.id, toProfile(user));
    }
    return [...byId.values()];
  }

  async function fetchRoles(): Promise<DirectoryRole[]> {
    const roles = (await getAllPaged<LogtoRole>("/api/roles")).filter(
      (role) => role.type !== "MachineToMachine",
    );
    const roleScopes = await Promise.all(
      roles.map((role) =>
        getAllPaged<LogtoScope>(`/api/roles/${encodeURIComponent(role.id)}/scopes`),
      ),
    );
    const ours = roles
      .map((role, i) => ({
        role,
        permissions: roleScopes[i]!.filter(isOurs).map((scope) => scope.name),
      }))
      .filter(({ permissions }) => permissions.length > 0);
    const holders = await Promise.all(
      ours.map(({ role }) =>
        getAllPaged<LogtoUser>(`/api/roles/${encodeURIComponent(role.id)}/users`),
      ),
    );
    return ours.map(({ role, permissions }, i) => ({
      id: role.id,
      name: role.name,
      permissions: permissions.sort(),
      subjects: holders[i]!.map((user) => user.id),
    }));
  }

  async function assignRole(subject: string, roleId: string): Promise<void> {
    const token = await config.tokenProvider.getToken();
    const response = await fetch(
      `${usersEndpoint}/${encodeURIComponent(subject)}/roles`,
      {
        method: "POST",
        headers: {
          authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ roleIds: [roleId] }),
      },
    );
    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      throw new Error(
        `Logto Management API error (${response.status}): ${detail}`,
      );
    }
    await response.text();
    clearCaches();
  }

  async function removeRole(subject: string, roleId: string): Promise<void> {
    const token = await config.tokenProvider.getToken();
    const response = await fetch(
      `${usersEndpoint}/${encodeURIComponent(subject)}/roles/${encodeURIComponent(roleId)}`,
      {
        method: "DELETE",
        headers: { authorization: `Bearer ${token}` },
      },
    );
    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      throw new Error(
        `Logto Management API error (${response.status}): ${detail}`,
      );
    }
    await response.text();
    clearCaches();
  }

  async function searchAccounts(
    query: string,
    limit: number,
  ): Promise<ParticipantProfile[]> {
    // Logto's `search` matches name, username, e-mail, phone and id; `%` is
    // the wildcard of its default `like` mode.
    const params = new URLSearchParams({
      search: `%${query.trim()}%`,
      page: "1",
      page_size: String(Math.min(limit, 100)),
    });
    const users = await getJson<LogtoUser[]>(`/api/users?${params}`);
    return users.map(toProfile);
  }

  async function lookupByExactIdentifier(
    query: ExactParticipantIdentifier,
  ): Promise<ParticipantProfile | null> {
    const matches = await findByIdentifiers(query);
    if (matches.length > 1) throw new DirectoryIdentifierConflictError();
    return matches[0] ?? null;
  }

  async function findByIdentifiers(
    query: ExactParticipantIdentifier,
  ): Promise<ParticipantProfile[]> {
    const email = query.email?.trim().toLowerCase() || undefined;
    const phone = query.phone?.trim() ? normalizeLogtoPhone(query.phone) : undefined;
    if ((!email && !phone) || (email && !z.email().safeParse(email).success)) {
      throw new InvalidDirectoryInputError("Въведете валиден имейл или телефон");
    }
    const matches = new Map<string, ParticipantProfile>();
    for (const [field, value] of [
      ["primaryEmail", email],
      ["primaryPhone", phone],
    ] as const) {
      if (!value) continue;
      const params = new URLSearchParams({
        mode: "exact",
        isCaseSensitive: "false",
        page: "1",
        page_size: "100",
        [`search.${field}`]: value,
      });
      for (const user of await getJson<LogtoUser[]>(`/api/users?${params}`)) {
        // Never adopt an unrelated account if the upstream search misbehaves.
        if (user[field]?.toLowerCase() === value) {
          matches.set(user.id, toProfile(user));
        }
      }
    }
    return [...matches.values()];
  }

  async function createSignInAccount(
    input: CreateSignInAccountInput,
  ): Promise<ParticipantProfile> {
    const email = input.email.trim().toLowerCase();
    if (!z.email().safeParse(email).success) {
      throw new InvalidDirectoryInputError("Имейлът е невалиден");
    }
    const phone = normalizeLogtoPhone(input.phone);
    const givenName = input.givenName.trim();
    const familyName = input.familyName.trim();
    const token = await config.tokenProvider.getToken();
    const response = await fetch(usersEndpoint, {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        primaryEmail: email,
        primaryPhone: phone,
        password: input.password,
        name: `${givenName} ${familyName}`,
        profile: { givenName, familyName },
      }),
    });
    if (response.status === 422) {
      throw new InvalidDirectoryInputError(
        "Вече има профил с този имейл или телефон",
      );
    }
    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      throw new Error(
        `Logto Management API error (${response.status}): ${detail}`,
      );
    }
    const profile = toProfile((await response.json()) as LogtoUser);
    profileCache.delete(profile.id);
    clearCaches();
    return profile;
  }

  async function createUser(
    input: CreateParticipantAccountInput,
  ): Promise<{ profile: ParticipantProfile; created: boolean }> {
    const email = input.email.trim().toLowerCase();
    if (!z.email().safeParse(email).success) {
      throw new InvalidDirectoryInputError("Имейлът е невалиден");
    }
    const phone = normalizeLogtoPhone(input.phone);
    const parsed = participantRegistrationProfileSchema
      .omit({ customData: true })
      .partial()
      .required({ givenName: true, familyName: true })
      .safeParse(input.profile);
    if (!parsed.success) {
      throw new InvalidDirectoryInputError("Попълнете валидни имена");
    }
    const fields = parsed.data;
    const token = await config.tokenProvider.getToken();
    const response = await fetch(usersEndpoint, {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        primaryEmail: email,
        primaryPhone: phone,
        name: [fields.givenName, fields.middleName, fields.familyName]
          .filter(Boolean)
          .join(" "),
        profile: fields,
      }),
    });
    if (response.status === 422) {
      // The e-mail or phone is taken: adopt that account when it is the one
      // person (an existing sign-in), never when the two point at different ones.
      const existing = await lookupByExactIdentifier({ email, phone });
      if (existing && (await directory.patchById(existing.id, fields))) {
        const profile = await directory.findByIdFresh!(existing.id);
        if (profile) return { profile, created: false };
      }
      throw new InvalidDirectoryInputError("Профилът не може да бъде създаден");
    }
    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      throw new Error(
        `Logto Management API error (${response.status}): ${detail}`,
      );
    }
    const profile = toProfile((await response.json()) as LogtoUser);
    profileCache.delete(profile.id);
    clearCaches();
    return { profile, created: true };
  }

  const directory: ParticipantDirectory = {
    lookupByExactIdentifier,
    findByIdentifiers,
    createSignInAccount,
    createUser,
    ensureAllIds,
    findById(subject: string): Promise<ParticipantProfile | null> {
      return profileCache.resolve(subject, () => fetchById(subject));
    },
    async findByIdFresh(subject: string): Promise<ParticipantProfile | null> {
      profileCache.delete(subject);
      return profileCache.resolve(subject, () => fetchById(subject));
    },
    listByScope(scopeName: string): Promise<ParticipantProfile[]> {
      return scopeCache.resolve(scopeName, () => fetchByAnyScope([scopeName]));
    },
    listByAnyScope(scopeNames: readonly string[]): Promise<ParticipantProfile[]> {
      const names = [...new Set(scopeNames)].sort();
      return scopeCache.resolve(`any:${names.join(",")}`, () =>
        fetchByAnyScope(names),
      );
    },
    listRoles(): Promise<DirectoryRole[]> {
      return rolesCache.resolve("all", fetchRoles);
    },
    assignRole,
    removeRole,
    searchAccounts,
    listAccounts(): Promise<DirectoryAccount[]> {
      return accountsCache.resolve("all", fetchAccounts);
    },
    async mergeCustomData(
      subject: string,
      data: Record<string, unknown>,
    ): Promise<boolean> {
      const token = await config.tokenProvider.getToken();
      // This endpoint merges top-level keys instead of replacing the object.
      const response = await fetch(
        `${usersEndpoint}/${encodeURIComponent(subject)}/custom-data`,
        {
          method: "PATCH",
          headers: {
            authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ customData: data }),
        },
      );

      if (response.status === 404) {
        return false;
      }

      if (!response.ok) {
        const detail = await response.text().catch(() => "");
        throw new Error(
          `Logto Management API error (${response.status}): ${detail}`,
        );
      }

      await response.text();
      profileCache.delete(subject);
      clearCaches();
      return true;
    },
    async patchById(subject: string, fields: PatchParticipantProfileFields): Promise<boolean> {
      const token = await config.tokenProvider.getToken();
      // The /profile endpoint merges the given fields into the stored profile.
      // PATCH /users/:id would replace the whole profile object and wipe every
      // field not sent (e.g. the names, when only the birthdate is filled in).
      const response = await fetch(
        `${usersEndpoint}/${encodeURIComponent(subject)}/profile`,
        {
          method: 'PATCH',
          headers: {
            authorization: `Bearer ${token}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ profile: fields })
        },
      );

      if (response.status === 404) {
        return false;
      }

      if (!response.ok) {
        const detail = await response.text().catch(() => "");
        throw new Error(
          `Logto Management API error (${response.status}): ${detail}`,
        );
      }

      await response.text();
      profileCache.delete(subject);
      clearCaches();
      return true;
    },
    async renameById(
      subject: string,
      { name, givenName, familyName }: { name: string; givenName: string; familyName: string },
    ): Promise<boolean> {
      const token = await config.tokenProvider.getToken();
      const user = `${usersEndpoint}/${encodeURIComponent(subject)}`;
      // The display name lives on the user, the two names in the profile, which
      // its own endpoint merges (see patchById).
      for (const [url, body] of [
        [user, { name }],
        [`${user}/profile`, { profile: { givenName, familyName } }],
      ] as const) {
        const response = await fetch(url, {
          method: "PATCH",
          headers: {
            authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(body),
        });
        if (response.status === 404) return false;
        if (!response.ok) {
          const detail = await response.text().catch(() => "");
          throw new Error(
            `Logto Management API error (${response.status}): ${detail}`,
          );
        }
        await response.text();
      }
      profileCache.delete(subject);
      clearCaches();
      return true;
    }
  };
  return directory;
}
