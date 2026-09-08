/** Textarea → trimmed, non-empty, de-duplicated lines (order kept). */
export function parseChoices(raw: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const line of raw.split("\n")) {
    const choice = line.trim();
    if (!choice || seen.has(choice)) continue;
    seen.add(choice);
    out.push(choice);
  }
  return out;
}
