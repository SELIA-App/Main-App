import type { CaptureResult } from "posthog-js";

/**
 * Exceptions that are browser noise, not bugs. "ResizeObserver loop completed
 * with undelivered notifications" fires when a ResizeObserver callback (Radix
 * popovers/selects, floating-ui positioning, cmdk) changes layout and the
 * browser defers the rest to the next frame. It has no stack and no effect.
 */
const IGNORED_EXCEPTION_MESSAGES = [/^ResizeObserver loop/];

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
