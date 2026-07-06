// Bulgarian Cyrillic → Latin, so names like "Творческо писане" yield readable
// slugs ("tvorchesko-pisane") rather than being stripped to nothing.
const TRANSLITERATION: Record<string, string> = {
  а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ж: "zh", з: "z",
  и: "i", й: "y", к: "k", л: "l", м: "m", н: "n", о: "o", п: "p",
  р: "r", с: "s", т: "t", у: "u", ф: "f", х: "h", ц: "ts", ч: "ch",
  ш: "sh", щ: "sht", ъ: "a", ь: "y", ю: "yu", я: "ya",
};

function transliterate(input: string): string {
  let out = "";
  for (const char of input.toLowerCase()) {
    out += TRANSLITERATION[char] ?? char;
  }
  return out;
}

/**
 * Turns a display name into a URL-safe slug: transliterated, lowercased,
 * non-alphanumerics collapsed to single hyphens. Falls back to "item" when the
 * name has no usable characters.
 */
export function slugify(name: string): string {
  const slug = transliterate(name)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug || "item";
}

/**
 * Returns `base`, or `base-2`, `base-3`, … — the first that `isTaken` reports
 * free. Used to keep generated slugs unique within their scope.
 */
export async function uniqueSlug(
  base: string,
  isTaken: (slug: string) => Promise<boolean>,
): Promise<string> {
  if (!(await isTaken(base))) return base;
  for (let n = 2; ; n++) {
    const candidate = `${base}-${n}`;
    if (!(await isTaken(candidate))) return candidate;
  }
}
