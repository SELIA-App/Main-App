import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PERMISSIONS } from "../../src/core";

const doc = readFileSync(join(import.meta.dir, "../../docs/logto-setup.md"), "utf8");

/** The `Permission` column of "## 2. Define permissions on the API resource". */
function documentedPermissions(): string[] {
  const section = doc.split("## 2. Define permissions")[1]?.split("\n## ")[0] ?? "";
  return [...section.matchAll(/^\| `([a-z-]+:[a-z-]+)` \|/gm)].map((m) => m[1]!);
}

describe("logto-setup.md", () => {
  test("its permission table equals the permissions the code enforces", () => {
    expect(documentedPermissions().sort()).toEqual([...PERMISSIONS].sort());
  });
});
