/**
 * Seed the registration database with reference data only:
 *  - school types + schools (reference catalog)
 *
 * Event types, categories, events, and participants are NOT seeded — those are
 * created through the app (admin console / registration flow).
 *
 * Idempotent. Depends only on DATABASE_URL. Run: `bun run db:seed`.
 */
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "../src/infrastructure/db/schema";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error("DATABASE_URL is required");
  process.exit(1);
}

const sql = postgres(databaseUrl, { onnotice: () => {} });
const db = drizzle(sql, { schema });

const rootJson = (name: string) =>
  Bun.file(new URL(`../../${name}`, import.meta.url)).json();

// --- School types + schools ----------------------------------------------------

const hasSchoolType = await db
  .select({ id: schema.schoolTypes.id })
  .from(schema.schoolTypes)
  .limit(1);

if (hasSchoolType.length === 0) {
  const typeJson = await rootJson("school_types.json");
  const schoolJson = await rootJson("schools.json");

  const typeRows = await db
    .insert(schema.schoolTypes)
    .values(typeJson.map((t: { name: string }) => ({ name: t.name })))
    .returning();
  const nameToId = new Map(typeRows.map((r) => [r.name, r.id]));
  const legacyToId = new Map(
    typeJson.map((t: { id: number; name: string }) => [
      t.id,
      nameToId.get(t.name)!,
    ]),
  );

  const schoolValues = schoolJson.map((s: Record<string, string>) => ({
    fullName: s.full_name,
    shortName: s.short_name ?? null,
    region: s.state,
    settlement: s.settlement,
    ownership: s.ownership.toLowerCase(),
    operationStatus: s.operation_status.toLowerCase(),
    typeId: legacyToId.get(s.type_id as unknown as number)!,
  })) as (typeof schema.schools.$inferInsert)[];

  for (let i = 0; i < schoolValues.length; i += 500) {
    await db.insert(schema.schools).values(schoolValues.slice(i, i + 500));
  }
  console.info(
    `Seeded ${typeRows.length} school types + ${schoolValues.length} schools`,
  );
} else {
  console.info("School catalog already present — skipping");
}

await sql.end();
console.info("Seed complete.");
process.exit(0);
