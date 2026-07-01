/**
 * Seed sample registration-owned data (school type + school, an open event with
 * categories, and one registration) so the read endpoints return something.
 * Depends only on DATABASE_URL — not on Logto config. Idempotent on natural keys.
 *
 *   bun run db:seed
 */
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { createDatabaseService } from "../src/infrastructure/db/database-service";
import * as schema from "../src/infrastructure/db/schema";
import { getCategoryRepository } from "../src/repositories/category-repository";
import { getEventRepository } from "../src/repositories/event-repository";
import { getRegistrationRepository } from "../src/repositories/registration-repository";
import {
  getSchoolRepository,
  getSchoolTypeRepository,
} from "../src/repositories/school-repository";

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
const schools = getSchoolRepository(databaseService);
const schoolTypes = getSchoolTypeRepository(databaseService);

// School type + school
const schoolType =
  (await schoolTypes.findByName("СУ")) ??
  (await schoolTypes.create({ name: "СУ" }));
let school = (await schools.listByRegion("Бургас"))[0];
if (!school) {
  school = await schools.create({
    fullName: 'СУ "Христо Ботев"',
    shortName: "Ботев",
    region: "Бургас",
    settlement: "Айтос",
    ownership: "state",
    operationStatus: "active",
    typeId: schoolType.id,
  });
}
console.info(`School: ${school.id} (${school.fullName})`);

// Event + categories
const slug = "selia-2026";
const event =
  (await events.findBySlug(slug)) ??
  (await events.create({
    name: "SELIA 2026",
    slug,
    status: "open",
    startsAt: new Date("2026-09-01T09:00:00Z"),
    endsAt: new Date("2026-09-03T18:00:00Z"),
    registrationOpensAt: new Date("2026-07-01T00:00:00Z"),
    registrationClosesAt: new Date("2026-08-25T23:59:59Z"),
  }));
console.info(`Event: ${event.id} (${event.slug}, ${event.status})`);

const categoryDefs = [
  { name: "Programming", slug: "programming" },
  { name: "Front-end Development", slug: "front-end" },
  { name: "Photography", slug: "photography" },
];
let frontEnd = await categories.findByEventAndSlug(event.id, "front-end");
for (const def of categoryDefs) {
  const existing = await categories.findByEventAndSlug(event.id, def.slug);
  const category = existing ?? (await categories.create({ eventId: event.id, ...def }));
  if (def.slug === "front-end") frontEnd = category;
}
console.info(`Categories: ${(await categories.listByEvent(event.id)).length}`);

// Registration
const subject = "seed|participant-1";
if (!(await registrations.findBySubjectAndEvent(subject, event.id))) {
  const reg = await registrations.create({
    logtoSubject: subject,
    eventId: event.id,
    participationRole: "student",
    categoryId: frontEnd?.id ?? null,
    schoolId: school.id,
    grade: "11",
    region: "Бургас",
    settlement: "Айтос",
    diet: "no_pork",
    tshirtSize: "l",
    transportationType: "organized_plovdiv",
    transportationDetails: "15:00",
    accommodationType: "organized",
    benefactorType: "school",
    status: "confirmed",
  });
  console.info(`Registration: ${reg.id} (subject=${reg.logtoSubject}, role=${reg.participationRole})`);
} else {
  console.info("Registration already present for seed subject");
}

await sql.end();
console.info("Seed complete.");
process.exit(0);
