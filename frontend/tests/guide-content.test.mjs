import assert from "node:assert/strict";
import test from "node:test";
import { Fragment, jsx, jsxs } from "react/jsx-runtime";
import { renderToStaticMarkup } from "react-dom/server";
import { toJsxRuntime } from "hast-util-to-jsx-runtime";
import { compileGuide, compileGuideCatalog } from "../tooling/guide-content.ts";

function source(metadata = {}, body = "## Заглавие\n\nТекст.") {
  const fields = {
    slug: "example",
    moduleId: "events",
    title: "Пример",
    summary: "Кратко описание",
    audience: ["events:admin"],
    order: 10,
    ...metadata,
  };
  return `---\n${Object.entries(fields)
    .map(([key, value]) => `${key}: ${JSON.stringify(value)}`)
    .join("\n")}\n---\n\n${body}`;
}

function render(article) {
  return renderToStaticMarkup(
    toJsxRuntime(article.content, { Fragment, jsx, jsxs }),
  );
}

test("Markdown keeps prose, steps and emphasis in authored order; contents targets match the output", () => {
  const article = compileGuide(
    source(
      {},
      "## Една секция\n\nПреди списъка.\n\n1. Първа стъпка.\n2. Втора стъпка.\n\n**След списъка.**\n\n## Една секция\n\nПоследен абзац.",
    ),
    "example.md",
  );
  const html = render(article);
  assert.deepEqual(article.headings, [
    { id: "section-0", title: "Една секция" },
    { id: "section-1", title: "Една секция" },
  ]);
  for (const heading of article.headings)
    assert.ok(html.includes(`id="${heading.id}"`));
  assert.ok(html.indexOf("Преди списъка.") < html.indexOf("<ol>"));
  assert.ok(
    html.indexOf("</ol>") < html.indexOf("<strong>След списъка.</strong>"),
  );
  assert.ok(html.includes("<li>Втора стъпка.</li>"));
});

test("search uses readable prose without metadata, Markdown syntax or link destinations", () => {
  const article = compileGuide(
    source(
      {},
      "## Промяна\n\nПроверете **личните данни** и [профила](https://example.com/private-marker).",
    ),
    "example.md",
  );
  assert.match(article.searchText, /личните данни/);
  assert.match(article.searchText, /профила/);
  assert.doesNotMatch(article.searchText, /\*\*|events:admin|private-marker/);
});

test("malformed or missing frontmatter, unknown metadata, invalid audience and empty articles fail with a filename", () => {
  const invalid = [
    "Текст без метаданни.",
    "---\ntitle: [\n---\nТекст.",
    source({ slug: "Bad slug" }),
    source({ moduleId: "missing-module" }),
    source({ audience: [] }),
    source({ audience: ["events:typo"] }),
    source({ audience: ["service:read-registrations"] }),
    source({ title: " " }),
    source({ extra: true }),
    source({}, ""),
    source({}, "# Второ заглавие"),
    source({}, "<script>alert(1)</script>"),
  ];
  for (const content of invalid)
    assert.throws(() => compileGuide(content, "broken.md"), /broken\.md:/);
});

test("duplicate URLs fail even when files are in different module directories", () => {
  assert.throws(
    () =>
      compileGuideCatalog([
        { filename: "events/one.md", source: source() },
        { filename: "system/two.md", source: source({ moduleId: "system" }) },
      ]),
    /Duplicate guide slug: example/,
  );
});

test("ordering is explicit and independent of filenames", () => {
  const articles = compileGuideCatalog([
    { filename: "a.md", source: source({ slug: "later", order: 20 }) },
    { filename: "z.md", source: source({ slug: "first", order: 10 }) },
  ]);
  assert.deepEqual(
    articles.map((article) => article.slug),
    ["first", "later"],
  );
});

test("rendering removes executable link destinations while retaining normal and fragment links", () => {
  const html = render(
    compileGuide(
      source(
        {},
        "## Връзки\n\n[Лоша връзка](javascript:alert%281%29)\n\n[Вътре](#section-0)\n\n[Сайт](https://example.com)",
      ),
      "links.md",
    ),
  );
  assert.doesNotMatch(html, /javascript:/);
  assert.match(html, /href="#section-0"/);
  assert.match(html, /href="https:\/\/example.com"/);
});
