import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseDocument } from "yaml";
import { z } from "zod";
import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkRehype from "remark-rehype";
import { sanitize } from "hast-util-sanitize";
import { toText } from "hast-util-to-text";
import type { Root, RootContent } from "hast";
import { STAFF_PERMISSIONS } from "../src/core/entities/staff-permissions.ts";
import {
  GUIDE_MODULES,
  type GuideArticle,
} from "../src/ui/pages/guide/types.ts";

const metadataSchema = z
  .object({
    slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
    moduleId: z.enum(GUIDE_MODULES),
    title: z.string().trim().min(1),
    summary: z.string().trim().min(1),
    audience: z.array(z.enum(STAFF_PERMISSIONS)).min(1),
    order: z.number().int().nonnegative(),
  })
  .strict();

const processor = unified().use(remarkParse).use(remarkRehype);

export function compileGuide(source: string, filename: string): GuideArticle {
  try {
    const frontmatter = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(source);
    if (!frontmatter) throw new Error("Missing YAML frontmatter");
    const yaml = parseDocument(frontmatter[1]);
    if (yaml.errors.length)
      throw new Error(yaml.errors.map((error) => error.message).join("; "));
    const metadata = metadataSchema.parse(yaml.toJS());
    const body = source.slice(frontmatter[0].length);
    if (!body.trim()) throw new Error("Article body is empty");
    const markdown = processor.parse(body);
    // Raw HTML is deliberately unsupported; never silently drop authored prose.
    function checkMarkdown(node: {
      type: string;
      depth?: number;
      children?: readonly unknown[];
    }) {
      if (node.type === "html")
        throw new Error("Use Markdown instead of raw HTML");
      if (node.type === "heading" && node.depth === 1)
        throw new Error(
          "Use level-two headings; the title comes from frontmatter",
        );
      node.children?.forEach((child) =>
        checkMarkdown(child as Parameters<typeof checkMarkdown>[0]),
      );
    }
    checkMarkdown(markdown);
    const content = sanitize(processor.runSync(markdown) as Root);
    if (content.type !== "root") throw new Error("Expected a document root");
    const headings: GuideArticle["headings"][number][] = [];
    function prepare(node: Root | RootContent) {
      delete node.position;
      if (node.type === "element" && node.tagName === "h2") {
        const id = `section-${headings.length}`;
        node.properties.id = id;
        headings.push({ id, title: toText(node) });
      }
      if ("children" in node) node.children.forEach(prepare);
    }
    prepare(content);
    if (!toText(content).trim())
      throw new Error("Article has no readable content");
    return { ...metadata, headings, content, searchText: toText(content) };
  } catch (error) {
    throw new Error(
      `${filename}: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

export function compileGuideCatalog(
  sources: readonly { filename: string; source: string }[],
): GuideArticle[] {
  const articles = sources.map(({ source, filename }) =>
    compileGuide(source, filename),
  );
  const slugs = new Set<string>();
  for (const article of articles) {
    if (slugs.has(article.slug))
      throw new Error(`Duplicate guide slug: ${article.slug}`);
    slugs.add(article.slug);
  }
  return articles.sort(
    (a, b) => a.order - b.order || a.slug.localeCompare(b.slug),
  );
}

export function guideFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true })
    .flatMap((entry) => {
      const filename = join(directory, entry.name);
      return entry.isDirectory()
        ? guideFiles(filename)
        : entry.name.endsWith(".md")
          ? [filename]
          : [];
    })
    .sort();
}

export function loadGuideCatalog(directory: string): GuideArticle[] {
  return compileGuideCatalog(
    guideFiles(directory).map((filename) => ({
      filename,
      source: readFileSync(filename, "utf8"),
    })),
  );
}
