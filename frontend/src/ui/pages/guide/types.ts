import type { Root } from "hast";

export const GUIDE_MODULES = [
  "events",
  "system",
  "accommodation",
  "logistics",
  "scoring",
  "schedule",
] as const;

export type GuideArticle = {
  slug: string;
  moduleId: (typeof GUIDE_MODULES)[number];
  title: string;
  summary: string;
  audience: readonly string[];
  order: number;
  headings: readonly { id: string; title: string }[];
  searchText: string;
  content: Root;
};
