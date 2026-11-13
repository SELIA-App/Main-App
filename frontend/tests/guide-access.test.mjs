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
const readableGuideArticles = (scopes) => filterGuideArticles(catalog, scopes);

test("the coach's guides follow effective permissions, including combined roles", () => {
  for (const scopes of [
    ["logistics:boarding"],
    ["logistics:admin"],
    ["scoring:jury", "logistics:boarding"],
  ]) {
    assert.deepEqual(
      readableGuideArticles(scopes).map((article) => article.slug),
      ["boarding", "participant-substitution"],
    );
  }
});

test("unrelated staff, machine accounts and anonymous callers cannot resolve the guide", () => {
  for (const scopes of [
    [],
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

test("the System's administrators read only the guide to its pages", () => {
  assert.deepEqual(
    readableGuideArticles(["system:admin"]).map((article) => article.slug),
    ["role-accounts", "work-declarations"],
  );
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
        ? ["participant-substitution", "categories", "personal-data", "expanded-participant-table", "event-team", "portal-schedule-link"]
        : ["participant-substitution", "registry-additional-categories"],
    );
  }
  assert.equal(readableGuideArticles(["accommodation:rooms"]).length, 0);
});

test("each category guide reaches those who can do what it describes", () => {
  const reads = (scope, slug) =>
    readableGuideArticles([scope]).some((article) => article.slug === slug);
  for (const scope of ["events:admin", "scoring:admin", "scoring:coordinator"]) {
    assert.equal(reads(scope, "categories"), true, scope);
  }
  for (const scope of ["accommodation:arrivals", "accommodation:admin"]) {
    assert.equal(reads(scope, "registry-additional-categories"), true, scope);
    assert.equal(reads(scope, "categories"), false, scope);
  }
  for (const scope of ["accommodation:rooms", "scoring:turn-in", "scoring:jury"]) {
    assert.equal(reads(scope, "categories"), false, scope);
    assert.equal(reads(scope, "registry-additional-categories"), false, scope);
  }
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

test("schedule and event admins can read the Portal schedule link guide", () => {
  for (const scope of ["schedule:admin", "events:admin"]) {
    assert.equal(
      readableGuideArticles([scope]).some((article) => article.slug === "portal-schedule-link"),
      true,
      scope,
    );
  }
});
