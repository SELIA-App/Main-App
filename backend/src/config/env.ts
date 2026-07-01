import { z } from "zod";

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(3000),

  // Postgres (registration-owned data)
  DATABASE_URL: z.url(),
  DATABASE_POOL_MAX: z.coerce.number().int().positive().default(10),

  // Logto (resource server): tenant endpoint + this API's resource indicator.
  // Issuer and JWKS URI are derived from the endpoint.
  LOGTO_ENDPOINT: z.url(),
  LOGTO_API_RESOURCE: z.string().min(1),

  // Logto (M2M client): credentials this service uses to call the Management API
  // (ParticipantDirectory) via the client-credentials grant.
  LOGTO_M2M_CLIENT_ID: z.string().min(1),
  LOGTO_M2M_CLIENT_SECRET: z.string().min(1),
  // Management API resource indicator. Logto Cloud: `${LOGTO_ENDPOINT}/api`.
  // Self-hosted default: `https://default.logto.app/api`.
  LOGTO_MANAGEMENT_API_RESOURCE: z.string().min(1),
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
