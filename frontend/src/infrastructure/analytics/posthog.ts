import posthog from "posthog-js";
import { env } from "@/config/env";
import { dropNoiseExceptions } from "./exceptionFilter";
import { maskReplayAttribute, maskReplayText, maskUrlSearch } from "./privacy";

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
    // Session replay keeps the layout and clicks but no personal data. The
    // backoffice shows attendees' and parents' names, contacts, IDs,
    // accommodation and invoices as plain text, so every text node goes
    // through `maskReplayText`, which leaves only interface labels readable.
    disable_session_recording: false,
    session_recording: {
      maskAllInputs: true,
      maskTextSelector: "*",
      maskTextFn: maskReplayText,
      maskAttributeFn: maskReplayAttribute,
      // Set here so the project's remote settings can't turn them on.
      recordHeaders: false,
      recordBody: false,
      // Network timings keep only the URL path: query strings can carry
      // search terms, and headers/bodies are dropped even if recorded.
      maskCapturedNetworkRequestFn: (request) => ({
        ...request,
        name: request.name.split("?")[0]!,
        requestHeaders: undefined,
        requestBody: undefined,
        responseHeaders: undefined,
        responseBody: undefined,
      }),
    },
    // Console output can include error payloads with personal data.
    enable_recording_console_log: false,
    // Autocapture (clicks, heatmaps) records an element's text and
    // attributes; drop both so a clicked row doesn't send a name.
    mask_all_text: true,
    mask_all_element_attributes: true,
    // Unhandled errors / rejections → PostHog error tracking.
    capture_exceptions: true,
    before_send: [dropNoiseExceptions, maskUrlSearch],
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
