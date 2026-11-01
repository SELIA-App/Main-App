import articles from "virtual:guide-articles";
import { filterGuideArticles } from "../../lib/guideAccess.ts";
export type { GuideArticle } from "./types.ts";

export const GUIDE_ARTICLES = articles;

export function readableGuideArticles(scopes: readonly string[]) {
  return filterGuideArticles(GUIDE_ARTICLES, scopes);
}
