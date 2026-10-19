/** Case-, quote- and whitespace-insensitive form used for searching. */
export function normalizeSearchText(text: string): string {
  return text
    .toLocaleLowerCase('bg')
    .replace(/["'„“”«»`]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Builds a matcher over `items` that normalizes each item's texts once, so a
 * search per keystroke is just substring checks. An empty query matches all.
 */
export function createSearchIndex<T>(items: readonly T[], texts: (item: T) => string[]) {
  const haystacks = items.map(item => texts(item).map(normalizeSearchText));
  return (search: string): T[] => {
    const query = normalizeSearchText(search);
    if (query.length === 0) return [...items];
    return items.filter((_, i) => haystacks[i].some(text => text.includes(query)));
  };
}
