import assert from "node:assert/strict";
import test from "node:test";
import {
  canReadGuide,
  soleOperationalModule,
} from "../src/ui/lib/guideAccess.ts";
import { readableGuideArticles } from "../src/ui/pages/guide/articles.ts";

test("bus task guides follow effective permissions, including combined roles", () => {
  for (const scopes of [
    ["logistics:boarding"],
    ["logistics:admin"],
    ["scoring:jury", "logistics:boarding"],
  ]) {
    assert.deepEqual(
      readableGuideArticles(scopes).map((article) => article.slug),
      ["bus-boarding", "bus-payments", "participant-substitution"],
    );
  }
});

test("other staff, machine accounts and anonymous callers cannot resolve bus articles", () => {
  for (const scopes of [
    [],
    ["system:admin"],
    ["scoring:jury"],
    ["service:read"],
  ]) {
    const articles = readableGuideArticles(scopes);
    assert.equal(articles.length, 0);
    assert.equal(
      articles.find((article) => article.slug === "bus-payments"),
      undefined,
    );
  }
  assert.equal(canReadGuide(["logistics:admin"], []), false);
});

test("replacement guidance follows substitution access without granting bus guides", () => {
  for (const scope of [
    "accommodation:arrivals",
    "accommodation:admin",
    "events:admin",
  ]) {
    assert.deepEqual(
      readableGuideArticles([scope]).map((article) => article.slug),
      ["participant-substitution"],
    );
  }
  assert.equal(readableGuideArticles(["accommodation:rooms"]).length, 0);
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
