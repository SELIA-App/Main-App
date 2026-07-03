/**
 * Configure the Logto sign-in experience so that user registration REQUIRES an
 * email address (verified email + password sign-up), and email sign-in is
 * available for returning users.
 *
 * Uses the service's own M2M client to call the Logto Management API
 * (`PATCH /api/sign-in-experience`). Reads from env (Bun auto-loads a `.env` in
 * this directory):
 *   LOGTO_ENDPOINT                    required
 *   LOGTO_M2M_CLIENT_ID               required
 *   LOGTO_M2M_CLIENT_SECRET           required
 *   LOGTO_MANAGEMENT_API_RESOURCE     optional — defaults to `${LOGTO_ENDPOINT}/api`
 *
 * Idempotent. Run: `bun run logto:setup`.
 */
import { createManagementTokenProvider } from "../src/infrastructure/logto/management-token-provider";

const endpoint = process.env.LOGTO_ENDPOINT;
const clientId = process.env.LOGTO_M2M_CLIENT_ID;
const clientSecret = process.env.LOGTO_M2M_CLIENT_SECRET;

if (!endpoint || !clientId || !clientSecret) {
  console.error(
    "Missing required env: LOGTO_ENDPOINT, LOGTO_M2M_CLIENT_ID, LOGTO_M2M_CLIENT_SECRET.",
  );
  process.exit(1);
}

const base = endpoint.replace(/\/+$/, "");
const resource =
  process.env.LOGTO_MANAGEMENT_API_RESOURCE ?? `${base}/api`;

const tokenProvider = createManagementTokenProvider({
  endpoint,
  clientId,
  clientSecret,
  resource,
});

interface SignInMethod {
  identifier: "username" | "email" | "phone";
  password: boolean;
  verificationCode: boolean;
  isPasswordPrimary: boolean;
}

interface SignInExperience {
  signUp?: {
    identifiers?: string[];
    password?: boolean;
    verify?: boolean;
  };
  signIn?: { methods?: SignInMethod[] };
}

const token = await tokenProvider.getToken();
const authHeaders = {
  authorization: `Bearer ${token}`,
  "content-type": "application/json",
};

// Read current config so we merge rather than clobber unrelated settings.
const getResponse = await fetch(`${base}/api/sign-in-experience`, {
  headers: authHeaders,
});
if (!getResponse.ok) {
  console.error(
    `Failed to read sign-in experience (${getResponse.status}): ${await getResponse
      .text()
      .catch(() => "")}`,
  );
  process.exit(1);
}
const current = (await getResponse.json()) as SignInExperience;

// Require a verified email + password at sign-up.
const signUp = {
  identifiers: ["email"],
  password: current.signUp?.password ?? true,
  verify: true,
};

// Ensure returning users can sign in with their email.
const methods = current.signIn?.methods ?? [];
const signInMethods = methods.some((m) => m.identifier === "email")
  ? methods
  : [
      ...methods,
      {
        identifier: "email" as const,
        password: true,
        verificationCode: true,
        isPasswordPrimary: true,
      },
    ];

const patchResponse = await fetch(`${base}/api/sign-in-experience`, {
  method: "PATCH",
  headers: authHeaders,
  body: JSON.stringify({ signUp, signIn: { methods: signInMethods } }),
});

if (!patchResponse.ok) {
  console.error(
    `Failed to update sign-in experience (${patchResponse.status}): ${await patchResponse
      .text()
      .catch(() => "")}`,
  );
  process.exit(1);
}

console.info("Sign-in experience updated: registration now requires email.");
process.exit(0);
