import posthog from "posthog-js";
import { env } from "@/config/env";
import { dropNoiseExceptions } from "./exceptionFilter";

let enabled = false;
let identifiedAs: string | undefined;

/**
 * Starts PostHog session recording + exception capture (error tracking).
 * No-op unless the deployment enables it (see `env.posthog`), so dev and
 * staging never send data.
 */
export function initAnalytics() {
  const { disabled, apiKey, apiHost } = env.posthog;
  if (disabled || !apiKey) return;

  posthog.init(apiKey, {
    // Unset → posthog-js's default (US cloud).
    ...(apiHost && { api_host: apiHost }),
    defaults: "2025-05-24",
    // Session replay; inputs stay masked (attendee PII lives in forms).
    disable_session_recording: false,
    session_recording: { maskAllInputs: true },
    // Unhandled errors / rejections → PostHog error tracking.
    capture_exceptions: true,
    before_send: dropNoiseExceptions,
    person_profiles: "identified_only",
  });
  enabled = true;
}

/** Ties the session to the signed-in Logto user (by `sub`), or clears it. */
export function identifyUser(userId: string | undefined) {
  if (!enabled) return;
  if (userId === identifiedAs) return;
  if (userId) posthog.identify(userId);
  else posthog.reset();
  identifiedAs = userId;
}
