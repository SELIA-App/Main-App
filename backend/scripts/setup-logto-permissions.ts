/**
 * Create the permissions and roles of `docs/logto-setup.md` §2 and §3 on the
 * registration API resource: steps 1, 2 and the M2M grants of step 4 of
 * "Switching an environment from the old scopes".
 *
 * Additive only: a missing permission or role is created, a role missing a
 * permission gets it; nothing is removed, renamed or reassigned. Moving users
 * to the new roles and deleting the old ones stay manual.
 *
 * Reads from env (Bun auto-loads a `.env` in this directory):
 *   LOGTO_ENDPOINT                    required
 *   LOGTO_API_RESOURCE                required — the registration API indicator
 *   LOGTO_API_RESOURCE_NAME           optional — the registration API name (defaults to "Registration API")
 *   LOGTO_ROLE_PREFIX                 optional — prefix added to all role names (e.g. "Dev - ")
 *   LOGTO_M2M_CLIENT_ID               required
 *   LOGTO_M2M_CLIENT_SECRET           required
 *   LOGTO_MANAGEMENT_API_RESOURCE     optional — defaults to `${LOGTO_ENDPOINT}/api`
 *
 * Idempotent. Run: `bun run logto:permissions`.
 */
import { PERMISSIONS, type Permission } from "../src/core/permissions";
import { createManagementTokenProvider } from "../src/infrastructure/logto/management-token-provider";

const endpoint = process.env.LOGTO_ENDPOINT;
const apiResource = process.env.LOGTO_API_RESOURCE;
const apiResourceName = process.env.LOGTO_API_RESOURCE_NAME ?? "Registration API";
const rolePrefix = process.env.LOGTO_ROLE_PREFIX ?? "";
const clientId = process.env.LOGTO_M2M_CLIENT_ID;
const clientSecret = process.env.LOGTO_M2M_CLIENT_SECRET;

if (!endpoint || !apiResource || !clientId || !clientSecret) {
  console.error(
    "Missing required env: LOGTO_ENDPOINT, LOGTO_API_RESOURCE, LOGTO_M2M_CLIENT_ID, LOGTO_M2M_CLIENT_SECRET.",
  );
  process.exit(1);
}

const base = endpoint.replace(/\/+$/, "");

/** One line per permission, shown in the Logto console. */
const DESCRIPTIONS: Record<Permission, string> = {
  "events:admin": "Events module: events, categories, participants, export, event history",
  "events:delete": "Delete an empty event",
  "system:admin": "System module: schools, event types, hotel catalog, empty accounts, work declarations, global history, Logto notifications",
  "accommodation:admin": "Accommodation module: hotels, travel groups, placement, every desk",
  "accommodation:rooms": "Reception desk: rooms and who sleeps in them",
  "accommodation:arrivals": "Registry desk: arrivals and badges",
  "logistics:admin": "Logistics module: coaches, escorts, seating, boarding",
  "logistics:boarding": "Bus escort: boarding on their own coach",
  "scoring:admin": "Scoring module: phases, criteria, jury, results, certificates",
  "scoring:jury": "Juror: score assigned categories",
  "scoring:coordinator": "Scoring coordinator: groups, boards, results, turn-in",
  "scoring:turn-in": "Turn-in desk: mark works turned in",
  "scoring:certificates": "Certificates: certificate flags",
  "schedule:admin": "Schedule module: edit the event programme",
  "service:read-registrations": "M2M: read registrations",
  "service:read-scores": "M2M: read results",
  "service:read-accommodation": "M2M: read the participant list with travel and accommodation",
  "service:ingest-scores": "M2M: ingest automatic scores (Git Gate)",
};

const ORGANIZER: Permission[] = [
  "events:admin",
  "system:admin",
  "accommodation:admin",
  "logistics:admin",
  "scoring:admin",
  "schedule:admin",
];

/** `docs/logto-setup.md` §3. */
const ROLES: {
  name: string;
  type: "User" | "MachineToMachine";
  permissions: Permission[];
}[] = [
  { name: "Организатор", type: "User", permissions: ORGANIZER },
  {
    name: "Организатор (изтриване)",
    type: "User",
    permissions: [...ORGANIZER, "events:delete"],
  },
  { name: "Админ настаняване", type: "User", permissions: ["accommodation:admin"] },
  { name: "Рецепция", type: "User", permissions: ["accommodation:rooms"] },
  { name: "Регистратура", type: "User", permissions: ["accommodation:arrivals"] },
  { name: "Админ логистика", type: "User", permissions: ["logistics:admin"] },
  { name: "Придружител автобус", type: "User", permissions: ["logistics:boarding"] },
  { name: "Админ оценяване", type: "User", permissions: ["scoring:admin"] },
  { name: "Жури", type: "User", permissions: ["scoring:jury"] },
  { name: "Координатор", type: "User", permissions: ["scoring:coordinator"] },
  { name: "Предадени работи", type: "User", permissions: ["scoring:turn-in"] },
  { name: "Сертификати", type: "User", permissions: ["scoring:certificates"] },
  { name: "Админ програма", type: "User", permissions: ["schedule:admin"] },
  {
    name: "Service consumer",
    type: "MachineToMachine",
    permissions: [
      "service:read-registrations",
      "service:read-scores",
      "service:read-accommodation",
    ],
  },
  { name: "Git Gate", type: "MachineToMachine", permissions: ["service:ingest-scores"] },
];

const token = await createManagementTokenProvider({
  endpoint,
  clientId,
  clientSecret,
  resource: process.env.LOGTO_MANAGEMENT_API_RESOURCE ?? `${base}/api`,
}).getToken();

async function api<T>(method: string, path: string, body?: unknown): Promise<T> {
  const response = await fetch(`${base}/api${path}`, {
    method,
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) {
    console.error(
      `${method} ${path} failed (${response.status}): ${await response.text().catch(() => "")}`,
    );
    process.exit(1);
  }
  return response.status === 204 ? (undefined as T) : ((await response.json()) as T);
}

interface Named {
  id: string;
  name: string;
}

const resources = await api<(Named & { indicator: string })[]>("GET", "/resources");
let resource = resources.find((r) => r.indicator === apiResource);
if (!resource) {
  resource = await api<Named & { indicator: string }>("POST", "/resources", {
    name: apiResourceName,
    indicator: apiResource,
  });
  console.info(`+ API resource ${apiResourceName} (${apiResource})`);
}

const scopes = await api<Named[]>(
  "GET",
  `/resources/${resource.id}/scopes?page_size=100`,
);
const scopeIds = new Map(scopes.map((s) => [s.name, s.id]));
for (const permission of PERMISSIONS) {
  if (scopeIds.has(permission)) continue;
  const created = await api<Named>("POST", `/resources/${resource.id}/scopes`, {
    name: permission,
    description: DESCRIPTIONS[permission],
  });
  scopeIds.set(permission, created.id);
  console.info(`+ permission ${permission}`);
}

const roles = await api<(Named & { type: string })[]>("GET", "/roles?page_size=100");
for (const role of ROLES) {
  const targetRoleName = rolePrefix ? `${rolePrefix}${role.name}` : role.name;
  const wanted = role.permissions.map((p) => scopeIds.get(p)!);
  const existing = roles.find((r) => r.name === targetRoleName);
  
  if (!existing) {
    await api("POST", "/roles", {
      name: targetRoleName,
      description: role.permissions.join(", "),
      type: role.type,
      scopeIds: wanted,
    });
    console.info(`+ role ${targetRoleName}`);
    continue;
  }
  if (existing.type !== role.type) {
    console.error(`Role ${targetRoleName} exists as ${existing.type}, expected ${role.type}.`);
    process.exit(1);
  }
  const held = await api<Named[]>("GET", `/roles/${existing.id}/scopes?page_size=100`);
  const heldIds = new Set(held.map((s) => s.id));
  const missing = wanted.filter((id) => !heldIds.has(id));
  if (missing.length > 0) {
    await api("POST", `/roles/${existing.id}/scopes`, { scopeIds: missing });
    console.info(`~ role ${targetRoleName}: +${missing.length} permission(s)`);
  }
}

console.info("Permissions and roles are in place. Move users to the new roles by hand.");
process.exit(0);