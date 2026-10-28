import { z } from "zod";

const boolFromString = z
  .enum(["true", "false"])
  .default("false")
  .transform((value) => value === "true");

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(3000),

  // Deployment mode. Also decides the default log format (see LOG_FORMAT).
  NODE_ENV: z.string().optional(),

  // Logging. Level filters output (default info); format is `pretty` locally and
  // `json` in production unless overridden.
  LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).default("info"),
  LOG_FORMAT: z.enum(["json", "pretty"]).optional(),

  // Static SPA co-serving (production image). When true, non-/api routes serve
  // the built frontend from STATIC_DIR with SPA fallback to index.html.
  SERVE_STATIC: boolFromString,
  STATIC_DIR: z.string().default("./public"),

  // Run pending migrations on startup (used by the container entrypoint).
  MIGRATE_ON_STARTUP: boolFromString,

  // Postgres (registration-owned data)
  DATABASE_URL: z.url(),
  DATABASE_POOL_MAX: z.coerce.number().int().positive().default(10),

  // Logto (resource server): endpoint the backend uses to REACH Logto (JWKS,
  // token, Management API). JWKS URI is derived from it.
  LOGTO_ENDPOINT: z.url(),
  // Expected token issuer. Defaults to `${LOGTO_ENDPOINT}/oidc`. Override when
  // the backend reaches Logto at a different host than the public issuer
  // (e.g. in Docker: reach http://logto:3001 but tokens carry localhost:3001).
  LOGTO_ISSUER: z.url().optional(),
  LOGTO_API_RESOURCE: z.string().min(1),

  // Logto (M2M client): credentials this service uses to call the Management API
  // (ParticipantDirectory) via the client-credentials grant.
  LOGTO_M2M_CLIENT_ID: z.string().min(1),
  LOGTO_M2M_CLIENT_SECRET: z.string().min(1),
  // Management API resource indicator. Logto Cloud: `${LOGTO_ENDPOINT}/api`.
  // Self-hosted default: `https://default.logto.app/api`.
  LOGTO_MANAGEMENT_API_RESOURCE: z.string().min(1),

  // Logto notification log (webhooks-handler service, the Logto connectors'
  // host): base URL and the bearer token it calls `AUDIT_API_TOKEN`, for
  // `GET <url>/audit-log`. Optional — without both, the System
  // "Известия от Logto" screen reports the integration as not configured.
  // Empty strings (e.g. from docker-compose passthrough) count as unset.
  LOGTO_CONNECTORS_URL: z.preprocess((v) => v || undefined, z.url().optional()),
  LOGTO_CONNECTORS_TOKEN: z.preprocess(
    (v) => v || undefined,
    z.string().min(1).optional(),
  ),
});

export type Env = z.infer<typeof envSchema>;

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const issues = parsed.error.issues
    .map((issue) => `  - ${issue.path.join(".") || "(root)"}: ${issue.message}`)
    .join("\n");
  throw new Error(`Invalid environment configuration:\n${issues}`);
}

export const env: Env = parsed.data;
