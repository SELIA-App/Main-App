import type { CaptureResult } from "posthog-js";

/**
 * Exceptions that are browser noise, not bugs in this app:
 * - "ResizeObserver loop completed with undelivered notifications" fires when a
 *   ResizeObserver callback (Radix popovers/selects, floating-ui positioning,
 *   virtualized lists) changes layout and the browser defers the rest to the next frame. It
 *   has no stack and no effect.
 * - "window.ethereum…" errors come from scripts that crypto-wallet extensions
 *   and in-app (mostly iOS WebKit) browsers inject into every page; this app
 *   never touches `window.ethereum`.
 * - "Script error." is what browsers report for an error in a cross-origin
 *   script loaded without CORS, with the details hidden. Our bundle is
 *   same-origin and PostHog's scripts load with CORS, so these come from
 *   injected scripts (extensions, in-app browsers) and carry nothing to act on.
 * - "Error invoking postMessage: Java object is gone" is thrown by the
 *   performance logger an Android in-app browser (Facebook/Instagram,
 *   `iabjs://navigation_performance_logger_android`) injects, when it calls its
 *   native bridge after the WebView side is gone (`sendDataToNative`).
 */
const IGNORED_EXCEPTION_MESSAGES = [
  /^ResizeObserver loop/,
  /window\.ethereum/,
  /^Script error\.?$/,
  /Java object is gone/,
];

function exceptionMessages(event: CaptureResult): string[] {
  const list = event.properties?.$exception_list;
  const values = Array.isArray(list)
    ? list.map((exception: { value?: unknown }) => exception?.value)
    : [];
  return [...values, event.properties?.$exception_message].filter(
    (value): value is string => typeof value === "string",
  );
}

/** Drops ignored exceptions before they are sent; everything else passes. */
export function dropNoiseExceptions(
  event: CaptureResult | null,
): CaptureResult | null {
  if (event?.event !== "$exception") return event;
  const messages = exceptionMessages(event);
  const isNoise =
    messages.length > 0 &&
    messages.every((message) =>
      IGNORED_EXCEPTION_MESSAGES.some((pattern) => pattern.test(message)),
    );
  return isNoise ? null : event;
}
