/** Article audiences are effective operational permissions, never role names. */
export function canReadGuide(
  scopes: readonly string[],
  audience: readonly string[],
): boolean {
  return (
    audience.length > 0 &&
    audience.some((permission) => scopes.includes(permission))
  );
}

export function filterGuideArticles<T extends { audience: readonly string[] }>(
  articles: readonly T[],
  scopes: readonly string[],
): T[] {
  return articles.filter((article) => canReadGuide(scopes, article.audience));
}

/** Supporting guidance must not change the user's operational landing page. */
export function soleOperationalModule<T extends { id: string }>(
  modules: readonly T[],
): T | undefined {
  const operational = modules.filter((module) => module.id !== "guide");
  return operational.length === 1 ? operational[0] : undefined;
}
