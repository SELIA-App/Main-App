/** Case-, quote- and whitespace-insensitive form used for searching. */
export function normalizeSearchText(text: string): string {
  return text
    .toLocaleLowerCase('bg')
    .replace(/["'„“”«»`]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}
