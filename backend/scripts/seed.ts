/**
 * Seed the registration database from the legacy JSON exports at the repo root:
 *  - school types + schools (reference catalog)
 *  - event types + their categories (with score templates) + default grade
 *    subcategories (8–9, 10–12)
 *  - a sample open event (of the IT type) + one registration, for dev testing.
 *
 * Idempotent per section. Depends only on DATABASE_URL. Run: `bun run db:seed`.
 */
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { createDatabaseService } from "../src/infrastructure/db/database-service";
import * as schema from "../src/infrastructure/db/schema";
import { getCategoryRepository } from "../src/repositories/category-repository";
import { getEventRepository } from "../src/repositories/event-repository";
import { getRegistrationRepository } from "../src/repositories/registration-repository";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error("DATABASE_URL is required");
  process.exit(1);
}

const sql = postgres(databaseUrl, { onnotice: () => {} });
const db = drizzle(sql, { schema });
const databaseService = createDatabaseService(db);
const events = getEventRepository(databaseService);
const categories = getCategoryRepository(databaseService);
const registrations = getRegistrationRepository(databaseService);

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

// --- Event types + categories + subcategories ---------------------------------

const hasEventType = await db
  .select({ id: schema.eventTypes.id })
  .from(schema.eventTypes)
  .limit(1);

if (hasEventType.length === 0) {
  const typeJson = await rootJson("events_types.json");
  const catJson = await rootJson("categories.json");

  const typeRows = await db
    .insert(schema.eventTypes)
    .values(typeJson.map((t: { name: string }) => ({ name: t.name })))
    .returning();
  const nameToId = new Map(typeRows.map((r) => [r.name, r.id]));
  const legacyToId = new Map(
    typeJson.map((t: { id: number; name: string }) => [
      t.id,
      nameToId.get(t.name)!,
    ]),
  );

  const catRows = await db
    .insert(schema.categories)
    .values(
      catJson.map(
        (c: {
          id: number;
          name: string;
          type_id: number;
          json_score_template: Record<string, unknown> | null;
        }) => ({
          eventTypeId: legacyToId.get(c.type_id)!,
          name: c.name,
          slug: `cat-${c.id}`,
          scoreTemplate: c.json_score_template ?? null,
        }),
      ) as (typeof schema.categories.$inferInsert)[],
    )
    .returning();

  const subValues = catRows.flatMap((cat) => [
    { categoryId: cat.id, name: "8–9 клас", minGrade: 8, maxGrade: 9 },
    { categoryId: cat.id, name: "10–12 клас", minGrade: 10, maxGrade: 12 },
  ]);
  await db.insert(schema.subcategories).values(subValues);

  console.info(
    `Seeded ${typeRows.length} event types + ${catRows.length} categories + ${subValues.length} subcategories`,
  );
} else {
  console.info("Event types already present — skipping");
}

// --- Sample event + registration ----------------------------------------------

const [itType] = await db
  .select()
  .from(schema.eventTypes)
  .where(eq(schema.eventTypes.name, "IT"))
  .limit(1);

const slug = "selia-it-2026";
const event =
  (await events.findBySlug(slug)) ??
  (await events.create({
    name: "SELIA IT 2026",
    slug,
    eventTypeId: itType?.id ?? null,
    status: "open",
    startsAt: new Date("2026-09-01T09:00:00Z"),
    endsAt: new Date("2026-09-03T18:00:00Z"),
    registrationOpensAt: new Date("2026-07-01T00:00:00Z"),
    registrationClosesAt: new Date("2026-08-25T23:59:59Z"),
  }));
console.info(`Event: ${event.id} (${event.slug}, type=${event.eventTypeId})`);

const progCat = itType
  ? await categories.findByTypeAndSlug(itType.id, "cat-7")
  : null;
const [progSub] = progCat
  ? await db
      .select()
      .from(schema.subcategories)
      .where(eq(schema.subcategories.categoryId, progCat.id))
      .limit(1)
  : [];
const [sampleSchool] = await db.select().from(schema.schools).limit(1);

const subject = "seed|participant-1";
if (!(await registrations.findBySubjectAndEvent(subject, event.id))) {
  const reg = await registrations.create({
    logtoSubject: subject,
    eventId: event.id,
    participationRole: "student",
    categoryId: progCat?.id ?? null,
    subcategoryId: progSub?.id ?? null,
    schoolId: sampleSchool?.id ?? null,
    region: sampleSchool?.region ?? null,
    settlement: sampleSchool?.settlement ?? null,
    diet: "no_pork",
    tshirtSize: "l",
  });
  await registrations.updateStatus(reg.id, "confirmed");
  console.info("Registration: seeded sample participant");
}

await sql.end();
console.info("Seed complete.");
process.exit(0);
