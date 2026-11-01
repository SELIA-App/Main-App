import assert from "node:assert/strict";
import test from "node:test";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build, createServer } from "vite";
import { guideArticlesPlugin } from "../tooling/guide-plugin.ts";

const source =
  "---\nslug: example\nmoduleId: events\ntitle: Пример\nsummary: Описание\naudience: [events:admin]\norder: 1\n---\n\n## Пример\n\nТекст.";

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), "selia-guides-"));
  const directory = join(root, "content/guides");
  mkdirSync(directory, { recursive: true });
  writeFileSync(
    join(root, "entry.js"),
    'import articles from "virtual:guide-articles"; console.log(articles);',
  );
  writeFileSync(join(directory, "example.md"), source);
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return { root, directory };
}

test("the production build fails when article frontmatter has an invalid permission", async (t) => {
  const { root, directory } = fixture(t);
  writeFileSync(
    join(directory, "example.md"),
    source.replace("events:admin", "events:typo"),
  );
  await assert.rejects(
    () =>
      build({
        root,
        configFile: false,
        logLevel: "silent",
        plugins: [guideArticlesPlugin()],
        build: {
          write: false,
          lib: { entry: join(root, "entry.js"), formats: ["es"] },
        },
      }),
    /Invalid option/,
  );
});

test("development discovers article additions, changes and removals without a registry edit", async (t) => {
  const { root, directory } = fixture(t);
  const server = await createServer({
    root,
    configFile: false,
    logLevel: "silent",
    plugins: [guideArticlesPlugin()],
    server: { middlewareMode: true, watch: null, hmr: false },
  });
  try {
    let output = await server.transformRequest("virtual:guide-articles");
    assert.ok(output.code.includes('"slug":"example"'));
    let reloads = 0;
    server.ws.send = () => {
      reloads++;
    };
    const filename = join(directory, "second.md");
    writeFileSync(filename, source.replace("slug: example", "slug: second"));
    server.watcher.emit("add", filename);
    output = await server.transformRequest("virtual:guide-articles");
    assert.ok(output.code.includes('"slug":"second"'));
    writeFileSync(filename, source.replace("slug: example", "slug: changed"));
    server.watcher.emit("change", filename);
    output = await server.transformRequest("virtual:guide-articles");
    assert.ok(output.code.includes('"slug":"changed"'));
    rmSync(filename);
    server.watcher.emit("unlink", filename);
    output = await server.transformRequest("virtual:guide-articles");
    assert.equal(output.code.includes('"slug":"changed"'), false);
    assert.ok(reloads >= 3);
  } finally {
    await server.close();
  }
});
