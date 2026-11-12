import { sanitizeSheetName } from "../excel-generator";

const MAX = 31;

/** A juror's short mark for a sheet name: the family name when there are several words. */
export function shortJurorName(name: string): string {
  const words = name.trim().split(/\s+/);
  const word = words.length > 1 ? words[words.length - 1]! : words[0]!;
  return word.slice(0, 12);
}

/** Excel does not allow a name to start or end with an apostrophe. */
const clean = (name: string) =>
  sanitizeSheetName(name).replace(/^'+|'+$/g, "").trim() || "Протокол";

/**
 * Sheet names for the plans in order, each `<kind> <scope>`: shortened to
 * Excel's 31 characters (the scope's end is what gives way), free of forbidden
 * characters and unique whatever the case.
 */
export function buildSheetNames(entries: { prefix: string; label: string }[]): string[] {
  const used = new Set<string>();
  return entries.map(({ prefix, label }) => {
    const fixed = prefix.slice(0, 20);
    const base = clean(`${fixed} ${label.slice(0, Math.max(MAX - fixed.length - 1, 0))}`);
    let name = base;
    for (let n = 2; used.has(name.toLowerCase()); n++) {
      const suffix = ` (${n})`;
      name = clean(base.slice(0, MAX - suffix.length)) + suffix;
    }
    used.add(name.toLowerCase());
    return name;
  });
}
