/**
 * Fetch a Logto machine-to-machine (client-credentials) access token, for
 * testing the M2M-secured endpoints from the command line.
 *
 * Reads from env (a `.env` in this directory is auto-loaded by Bun):
 *   LOGTO_ENDPOINT                              required
 *   M2M_CLIENT_ID     (or LOGTO_M2M_CLIENT_ID)  required
 *   M2M_CLIENT_SECRET (or LOGTO_M2M_CLIENT_SECRET) required
 *   M2M_RESOURCE      (or LOGTO_API_RESOURCE)   required  — the target API resource
 *   M2M_SCOPE                                   optional  — space-separated scopes
 *
 * Prints ONLY the access token to stdout, e.g.:
 *   TOKEN=$(M2M_SCOPE="service:read-registrations service:read-scores" bun run scripts/get-m2m-token.ts)
 */
function fromEnv(...keys: string[]): string | undefined {
  for (const key of keys) {
    const value = process.env[key];
    if (value) return value;
  }
  return undefined;
}

const endpoint = fromEnv("LOGTO_ENDPOINT");
const clientId = fromEnv("M2M_CLIENT_ID", "LOGTO_M2M_CLIENT_ID");
const clientSecret = fromEnv("M2M_CLIENT_SECRET", "LOGTO_M2M_CLIENT_SECRET");
const resource = fromEnv("M2M_RESOURCE", "LOGTO_API_RESOURCE");
const scope = process.env.M2M_SCOPE ?? "";

if (!endpoint || !clientId || !clientSecret || !resource) {
  console.error(
    "Missing required env: LOGTO_ENDPOINT, M2M_CLIENT_ID, M2M_CLIENT_SECRET, M2M_RESOURCE (or LOGTO_API_RESOURCE).",
  );
  process.exit(1);
}

const response = await fetch(`${endpoint.replace(/\/+$/, "")}/oidc/token`, {
  method: "POST",
  headers: {
    "content-type": "application/x-www-form-urlencoded",
    authorization: `Basic ${btoa(`${clientId}:${clientSecret}`)}`,
  },
  body: new URLSearchParams({
    grant_type: "client_credentials",
    resource,
    scope,
  }),
});

if (!response.ok) {
  console.error(`Token request failed (${response.status}):`);
  console.error(await response.text());
  process.exit(1);
}

const json = (await response.json()) as { access_token: string };
console.log(json.access_token);
