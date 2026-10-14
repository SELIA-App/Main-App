import { z } from "zod";

export const EVENT_SHORT_NAME_MAX = 10;

/**
 * An event's short name for tight spots (the accommodation console's top bar).
 * Mirrors `eventShortNameSchema` in backend/src/core/entities/event.ts — keep
 * the two in sync.
 */
export const eventShortNameSchema = z
  .string()
  .trim()
  .min(1, "Краткото име е задължително")
  .max(
    EVENT_SHORT_NAME_MAX,
    `Краткото име може да е най-много ${EVENT_SHORT_NAME_MAX} символа`,
  );
