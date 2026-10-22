import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const migration = (name: string) =>
  readFileSync(new URL(`../../drizzle/${name}.sql`, import.meta.url), "utf8");

describe("arrival merge migrations", () => {
  const backfill = migration("0025_backfill_arrived_from_attended");

  test("the backfill never overwrites an arrival that is already recorded", () => {
    expect(backfill).toContain('ON CONFLICT ("registration_id") DO UPDATE');
    expect(backfill).toContain('WHERE "participant_logistics"."arrived_at" IS NULL');
  });

  test("the backfill reads attended, which is dropped only afterwards", () => {
    expect(backfill).toContain('WHERE "attended" = true');
    expect(migration("0026_drop_registrations_attended")).toContain(
      'DROP COLUMN "attended"',
    );
  });
});
