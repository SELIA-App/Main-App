/**
 * Create staff test accounts in Logto, one batch per role of
 * `docs/logto-setup.md` §3, with predictable e-mails and random passwords:
 *
 *   jury01.<env>.test@example.org, jury02.<env>.test@example.org, …
 *
 * Each account is named after its role and number — profile givenName "Жури",
 * familyName "I" (Roman numerals), name "Жури I" — and gets its role (honouring LOGTO_ROLE_PREFIX, like
 * `logto:permissions`) and, with `--org-id`, membership in that Logto
 * organization. An account that already exists is reused: its password is
 * reset, its name is set again and a missing role or membership is added, so the credentials file
 * is always complete. Nothing is removed.
 *
 * Writes the credentials to `.test-users/<env>-users.csv` (gitignored) and,
 * with `--vaultwarden`, a Bitwarden/Vaultwarden JSON import to
 * `.test-users/<env>-vaultwarden.json`.
 *
 * Usage:
 *   bun run logto:test-users --env dev
 *   bun run logto:test-users --env staging --org-id <id> --vaultwarden \
 *     --url https://backoffice.example.org --count jury=10 --only jury,escort
 *
 *   --env <name>        required — goes into every e-mail (lowercase, digits, -)
 *   --org-id <id>       optional — Logto organization to add every account to
 *   --vaultwarden       optional — also write the Vaultwarden import file
 *   --url <url>         optional — login URL stored in the Vaultwarden items
 *   --count <key>=<n>   optional, repeatable — accounts per role (see ACCOUNTS)
 *   --only <key,…>      optional — create only these roles
 *
 * Reads from env (Bun auto-loads a `.env` in this directory):
 *   LOGTO_ENDPOINT, LOGTO_M2M_CLIENT_ID, LOGTO_M2M_CLIENT_SECRET   required
 *   LOGTO_MANAGEMENT_API_RESOURCE   optional — defaults to `${LOGTO_ENDPOINT}/api`
 *   LOGTO_ROLE_PREFIX               optional — prefix of the role names
 */
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { createManagementTokenProvider } from "../src/infrastructure/logto/management-token-provider";

/** E-mail key → Logto role (`docs/logto-setup.md` §3) and default count. */
const ACCOUNTS: { key: string; role: string; label: string; count: number }[] = [
  { key: "organizer", role: "Организатор", label: "Организатор", count: 1 },
  { key: "deleter", role: "Организатор (изтриване)", label: "Организатор (изтриване)", count: 0 },
  { key: "accommodation", role: "Админ настаняване", label: "Админ настаняване", count: 1 },
  { key: "reception", role: "Рецепция", label: "Рецепция", count: 1 },
  { key: "registry", role: "Регистратура", label: "Регистратура", count: 1 },
  { key: "logistics", role: "Админ логистика", label: "Админ логистика", count: 1 },
  { key: "escort", role: "Придружител автобус", label: "Придружител", count: 2 },
  { key: "scoring", role: "Админ оценяване", label: "Админ оценяване", count: 1 },
  { key: "jury", role: "Жури", label: "Жури", count: 5 },
  { key: "coordinator", role: "Координатор", label: "Координатор", count: 1 },
  { key: "turnin", role: "Предадени работи", label: "Предадени работи", count: 1 },
  { key: "certificates", role: "Сертификати", label: "Сертификати", count: 1 },
  { key: "schedule", role: "Админ програма", label: "Админ програма", count: 1 },
];
const EMAIL_DOMAIN = "example.org";
const OUTPUT_DIR = join(import.meta.dir, "..", ".test-users");

const { values: args } = parseArgs({
  args: Bun.argv.slice(2),
  options: {
    env: { type: "string" },
    "org-id": { type: "string" },
    vaultwarden: { type: "boolean", default: false },
    url: { type: "string" },
    count: { type: "string", multiple: true, default: [] },
    only: { type: "string" },
  },
});

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

const envName = args.env?.trim().toLowerCase();
if (!envName || !/^[a-z0-9-]+$/.test(envName)) {
  fail("Pass --env <name> (lowercase letters, digits and -), e.g. --env dev.");
}
const counts = new Map(ACCOUNTS.map((a) => [a.key, a.count]));
for (const entry of args.count) {
  const [key, n] = entry.split("=");
  if (!counts.has(key) || !/^\d+$/.test(n ?? "")) {
    fail(`Bad --count ${entry}; expected <key>=<n> with key one of ${[...counts.keys()].join(", ")}.`);
  }
  counts.set(key, Number(n));
}
const only = args.only?.split(",").map((k) => k.trim()).filter(Boolean);
for (const key of only ?? []) {
  if (!counts.has(key)) fail(`Unknown --only key ${key}.`);
}

const endpoint = process.env.LOGTO_ENDPOINT;
const clientId = process.env.LOGTO_M2M_CLIENT_ID;
const clientSecret = process.env.LOGTO_M2M_CLIENT_SECRET;
const rolePrefix = process.env.LOGTO_ROLE_PREFIX ?? "";
if (!endpoint || !clientId || !clientSecret) {
  fail("Missing required env: LOGTO_ENDPOINT, LOGTO_M2M_CLIENT_ID, LOGTO_M2M_CLIENT_SECRET.");
}
const base = endpoint.replace(/\/+$/, "");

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
    fail(`${method} ${path} failed (${response.status}): ${await response.text().catch(() => "")}`);
  }
  // Some writes (role and member assignment) answer with an empty body.
  const text = await response.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

/** 1 → "I", 4 → "IV", 12 → "XII". */
function toRoman(n: number): string {
  const numerals: [number, string][] = [
    [1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"],
    [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"],
  ];
  let result = "";
  for (const [value, numeral] of numerals) {
    for (; n >= value; n -= value) result += numeral;
  }
  return result;
}

/** 20 characters, at least one of each class, no look-alikes (0/O, 1/l/I). */
function generatePassword(): string {
  const classes = ["ABCDEFGHJKLMNPQRSTUVWXYZ", "abcdefghijkmnopqrstuvwxyz", "23456789", "!#$%*+-=?@_"];
  const all = classes.join("");
  const pick = (alphabet: string) => alphabet[crypto.getRandomValues(new Uint32Array(1))[0] % alphabet.length];
  const chars = [...classes.map(pick), ...Array.from({ length: 16 }, () => pick(all))];
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}

interface Named {
  id: string;
  name: string;
}

interface User {
  id: string;
  primaryEmail: string | null;
}

const selected = ACCOUNTS.filter((a) => (!only || only.includes(a.key)) && counts.get(a.key)! > 0);
if (selected.length === 0) fail("Nothing to create: every selected role has a count of 0.");

const roles = await api<Named[]>("GET", "/roles?page_size=100");
const roleIds = new Map<string, string>();
for (const account of selected) {
  const name = `${rolePrefix}${account.role}`;
  const role = roles.find((r) => r.name === name);
  if (!role) fail(`Role "${name}" does not exist in Logto; run \`bun run logto:permissions\` first.`);
  roleIds.set(account.key, role.id);
}

const orgId = args["org-id"]?.trim();
if (orgId) {
  const org = await api<Named>("GET", `/organizations/${encodeURIComponent(orgId)}`);
  console.info(`Adding every account to organization ${org.name} (${org.id}).`);
}

interface Credential {
  role: string;
  name: string;
  email: string;
  username: string;
  password: string;
}
const credentials: Credential[] = [];

for (const account of selected) {
  const roleId = roleIds.get(account.key)!;
  for (let n = 1; n <= counts.get(account.key)!; n++) {
    const number = String(n).padStart(2, "0");
    const email = `${account.key}${number}.${envName}.test@${EMAIL_DOMAIN}`;
    // Logto usernames allow only letters, digits and _.
    const username = `${account.key}${number}_${envName.replaceAll("-", "_")}`;
    const profile = { givenName: account.label, familyName: toRoman(n) };
    const name = `${profile.givenName} ${profile.familyName}`;
    const password = generatePassword();

    const params = new URLSearchParams({
      mode: "exact",
      isCaseSensitive: "false",
      "search.primaryEmail": email,
    });
    const existing = (await api<User[]>("GET", `/users?${params}`))
      .find((u) => u.primaryEmail?.toLowerCase() === email);
    let userId: string;
    if (existing) {
      userId = existing.id;
      await api("PATCH", `/users/${userId}/password`, { password });
      await api("PATCH", `/users/${userId}`, { name });
      // The profile endpoint merges; PATCH /users/:id would replace the whole profile.
      await api("PATCH", `/users/${userId}/profile`, { profile });
      console.info(`~ ${email}: password reset, name set`);
    } else {
      userId = (await api<User>("POST", "/users", { primaryEmail: email, username, name, profile, password })).id;
      console.info(`+ ${email}`);
    }

    const held = await api<Named[]>("GET", `/users/${userId}/roles?page_size=100`);
    if (!held.some((r) => r.id === roleId)) {
      await api("POST", `/users/${userId}/roles`, { roleIds: [roleId] });
      console.info(`  + role ${rolePrefix}${account.role}`);
    }
    if (orgId) {
      const orgs = await api<Named[]>("GET", `/users/${userId}/organizations`);
      if (!orgs.some((o) => o.id === orgId)) {
        await api("POST", `/organizations/${encodeURIComponent(orgId)}/users`, { userIds: [userId] });
        console.info("  + organization");
      }
    }
    credentials.push({ role: `${rolePrefix}${account.role}`, name, email, username, password });
  }
}

await mkdir(OUTPUT_DIR, { recursive: true });
const csvCell = (value: string) => (/[",\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value);
const csvPath = join(OUTPUT_DIR, `${envName}-users.csv`);
await writeFile(
  csvPath,
  [
    "role,name,email,username,password",
    ...credentials.map((c) => [c.role, c.name, c.email, c.username, c.password].map(csvCell).join(",")),
  ].join("\n") + "\n",
  { mode: 0o600 },
);
console.info(`Credentials: ${csvPath}`);

if (args.vaultwarden) {
  // Bitwarden's unencrypted JSON export format, which Vaultwarden imports
  // (Tools → Import data → "Bitwarden (json)"); one folder per environment.
  const folderId = crypto.randomUUID();
  const vaultPath = join(OUTPUT_DIR, `${envName}-vaultwarden.json`);
  await writeFile(
    vaultPath,
    JSON.stringify(
      {
        encrypted: false,
        folders: [{ id: folderId, name: `SELIA ${envName} test users` }],
        items: credentials.map((c) => ({
          id: crypto.randomUUID(),
          organizationId: null,
          folderId,
          type: 1,
          reprompt: 0,
          name: `SELIA ${envName} — ${c.name}`,
          notes: `Logto role: ${c.role}\nUsername: ${c.username}`,
          favorite: false,
          login: {
            uris: args.url ? [{ match: null, uri: args.url }] : [],
            username: c.email,
            password: c.password,
            totp: null,
          },
          collectionIds: null,
        })),
      },
      null,
      2,
    ) + "\n",
    { mode: 0o600 },
  );
  console.info(`Vaultwarden import: ${vaultPath}`);
}

console.info(`${credentials.length} account(s) ready. Sign in with the e-mail (or username) and password.`);
process.exit(0);
