import { z } from "zod";

const UUID_SHAPE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * An event's slug: lowercase Latin letters, digits and single hyphens, no
 * hyphen at either end, not UUID-shaped. Mirrors `eventSlugSchema` in
 * backend/src/core/entities/event.ts — keep the two in sync.
 */
export const eventSlugSchema = z
  .string()
  .trim()
  .min(1, "Краткият адрес е задължителен")
  .max(80, "Краткият адрес може да е най-много 80 символа")
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    "Краткият адрес може да съдържа само малки латински букви, цифри и единични тирета (без тире в началото и края)",
  )
  .refine((slug) => !UUID_SHAPE.test(slug), "Краткият адрес не може да е UUID");

/** Shown as the slug field's placeholder and hint: the `година-тип` convention. */
export const EVENT_SLUG_EXAMPLE = "2026-informatika";

// Bulgarian Cyrillic → Latin, as in backend/src/utils/slug.ts.
const TRANSLITERATION: Record<string, string> = {
  а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ж: "zh", з: "z",
  и: "i", й: "y", к: "k", л: "l", м: "m", н: "n", о: "o", п: "p",
  р: "r", с: "s", т: "t", у: "u", ф: "f", х: "h", ц: "ts", ч: "ch",
  ш: "sh", щ: "sht", ъ: "a", ь: "y", ю: "yu", я: "ya",
};

/**
 * A slug suggestion for a display name: transliterated, lowercased,
 * non-alphanumerics collapsed to single hyphens. Only pre-fills the field —
 * the admin can change it, and the server never derives one.
 */
export function suggestSlug(name: string): string {
  let out = "";
  for (const char of name.toLowerCase()) {
    out += TRANSLITERATION[char] ?? char;
  }
  return out
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/, "");
}
