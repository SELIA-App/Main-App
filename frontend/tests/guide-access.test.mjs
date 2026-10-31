import assert from "node:assert/strict";
import test from "node:test";
import {
  canReadGuide,
  filterGuideArticles,
  soleOperationalModule,
} from "../src/ui/lib/guideAccess.ts";
import { loadGuideCatalog } from "../tooling/guide-content.ts";
import { fileURLToPath } from "node:url";
const catalog = loadGuideCatalog(
  fileURLToPath(new URL("../content/guides", import.meta.url)),
);
// These access checks target the two permanent guides, independently of preview content.
const readableGuideArticles = (scopes) => filterGuideArticles(catalog, scopes).filter(
  (article) => ["participant-substitution", "personal-data"].includes(article.slug),
);

test("replacement guide follows effective permissions, including combined roles", () => {
  for (const scopes of [
    ["logistics:boarding"],
    ["logistics:admin"],
    ["scoring:jury", "logistics:boarding"],
  ]) {
    assert.deepEqual(
      readableGuideArticles(scopes).map((article) => article.slug),
      ["participant-substitution"],
    );
  }
});

test("unrelated staff, machine accounts and anonymous callers cannot resolve the guide", () => {
  for (const scopes of [
    [],
    ["system:admin"],
    ["scoring:jury"],
    ["service:read"],
  ]) {
    const articles = readableGuideArticles(scopes);
    assert.equal(articles.length, 0);
    assert.equal(
      articles.find((article) => article.slug === "participant-substitution"),
      undefined,
    );
  }
  assert.equal(canReadGuide(["logistics:admin"], []), false);
});

test("registry and event staff can read the replacement guide", () => {
  for (const scope of [
    "accommodation:arrivals",
    "accommodation:admin",
    "events:admin",
  ]) {
    assert.deepEqual(
      readableGuideArticles([scope]).map((article) => article.slug),
      scope === "events:admin"
        ? ["participant-substitution", "personal-data"]
        : ["participant-substitution"],
    );
  }
  assert.equal(readableGuideArticles(["accommodation:rooms"]).length, 0);
});

test("personal-data guidance is available only to event administrators", () => {
  assert.ok(
    readableGuideArticles(["events:admin"]).some(
      (article) => article.slug === "personal-data",
    ),
  );
  for (const scope of [
    "logistics:admin",
    "accommodation:admin",
    "accommodation:arrivals",
    "events:delete",
    "system:admin",
  ]) {
    assert.equal(
      readableGuideArticles([scope]).find(
        (article) => article.slug === "personal-data",
      ),
      undefined,
    );
  }
});

test("adding guidance preserves a sole operational landing page", () => {
  const logistics = { id: "logistics", entry: "/logistics" };
  assert.equal(soleOperationalModule([logistics]), logistics);
  assert.equal(soleOperationalModule([{ id: "guide" }, logistics]), logistics);
  assert.equal(soleOperationalModule([{ id: "guide" }]), undefined);
  assert.equal(soleOperationalModule([]), undefined);
  assert.equal(
    soleOperationalModule([{ id: "guide" }, logistics, { id: "schedule" }]),
    undefined,
  );
});
