import { contactLinks, parseHelpVideos } from "@/lib/deploymentContent";

function required(value: string | undefined, name: string): string {
  if (!value) {
    throw new Error(`Missing required env var ${name}. See .env.example.`);
  }
  return value;
}

export const env = {
  logtoEndpoint: required(
    import.meta.env.VITE_LOGTO_ENDPOINT,
    "VITE_LOGTO_ENDPOINT",
  ),
  logtoAppId: required(import.meta.env.VITE_LOGTO_APP_ID, "VITE_LOGTO_APP_ID"),
  apiResource: required(
    import.meta.env.VITE_LOGTO_API_RESOURCE,
    "VITE_LOGTO_API_RESOURCE",
  ),
  // PostHog is opt-in per deployment: off unless a key is set and
  // SELIA_POSTHOG_DISABLE isn't "true" (staging sets it to "true").
  posthog: {
    disabled: import.meta.env.SELIA_POSTHOG_DISABLE === "true",
    apiKey: import.meta.env.SELIA_POSTHOG_API_KEY || undefined,
    apiHost: import.meta.env.SELIA_POSTHOG_API_HOST || undefined,
  },
  // Optional per-deployment content; each block is hidden when its var is unset.
  contacts: contactLinks({
    phone: import.meta.env.VITE_CONTACT_PHONE,
    email: import.meta.env.VITE_CONTACT_EMAIL,
  }),
  helpVideos: parseHelpVideos(import.meta.env.VITE_HELP_VIDEOS),
};
