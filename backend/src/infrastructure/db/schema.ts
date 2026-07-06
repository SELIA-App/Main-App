import {
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

// ---------------------------------------------------------------------------
// Enums (registration-owned). Participant identity/profile enums (e.g. sex)
// live in Logto, not here.
// ---------------------------------------------------------------------------

export const eventStatus = pgEnum("event_status", ["draft", "open", "closed"]);

export const registrationStatus = pgEnum("registration_status", [
  "confirmed",
  "cancelled",
  "waitlisted",
]);

/** How a participant takes part in an event (mind-map "тип потребител"). */
export const participationRole = pgEnum("participation_role", [
  "student",
  "teacher",
  "director",
  "parent",
  "chaperone",
]);

export const diet = pgEnum("diet", ["omnivore", "no_pork", "vegetarian"]);

export const tshirtSize = pgEnum("tshirt_size", [
  "xs",
  "s",
  "m",
  "l",
  "xl",
  "xxl",
]);

export const transportationType = pgEnum("transportation_type", [
  "personal",
  "organized_sofia",
  "organized_plovdiv",
]);

export const accommodationType = pgEnum("accommodation_type", [
  "personal",
  "organized",
]);

export const benefactorType = pgEnum("benefactor_type", [
  "school",
  "organization",
  "personal",
  "none",
]);

export const schoolOwnership = pgEnum("school_ownership", [
  "municipal",
  "state",
  "private",
  "spiritual",
  "international_contract",
]);

export const schoolOperationStatus = pgEnum("school_operation_status", [
  "active",
  "temporarily_inactive",
  "inactive",
]);

// ---------------------------------------------------------------------------
// Tables
// ---------------------------------------------------------------------------

/**
 * Non-authoritative onboarding reference: records that a Logto subject is known
 * to this domain. Holds ONLY the subject — no participant profile data (owned by
 * Logto). Written by lazy provisioning on first authenticated request.
 */
export const participants = pgTable("participants", {
  logtoSubject: text("logto_subject").primaryKey(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/** Discipline an event belongs to (e.g. Езиково, IT). Categories hang off this. */
export const eventTypes = pgTable("event_types", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/** A competition edition (e.g. SELIA 2026) of a given event type. */
export const events = pgTable("events", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  eventTypeId: uuid("event_type_id").references(() => eventTypes.id, {
    onDelete: "set null",
  }),
  status: eventStatus("status").notNull().default("draft"),
  startsAt: timestamp("starts_at", { withTimezone: true }),
  endsAt: timestamp("ends_at", { withTimezone: true }),
  registrationOpensAt: timestamp("registration_opens_at", {
    withTimezone: true,
  }),
  registrationClosesAt: timestamp("registration_closes_at", {
    withTimezone: true,
  }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/**
 * Competition category within an event type (Programming, Photography …).
 * Reusable across editions. `score_template` is an opaque config blob consumed
 * by the scoring service — this service does not interpret it.
 */
/**
 * A category is owned by EITHER an event type (a reusable **default/template**,
 * `eventTypeId` set, `eventId` null) OR a single event (a per-event copy,
 * `eventId` set, `eventTypeId` null). An event with no own categories falls back
 * to its type's templates; "customizing" copies the templates into event-owned
 * rows. Exactly one owner is set (enforced in the app layer).
 */
export const categories = pgTable(
  "categories",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    eventTypeId: uuid("event_type_id").references(() => eventTypes.id, {
      onDelete: "cascade",
    }),
    eventId: uuid("event_id").references(() => events.id, {
      onDelete: "cascade",
    }),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    scoreTemplate: jsonb("score_template").$type<Record<string, unknown>>(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    // Templates unique per type; event copies unique per event. NULL owners are
    // excluded from the other index by Postgres's default NULL-distinct rule.
    uniqueIndex("categories_type_slug_unique").on(table.eventTypeId, table.slug),
    uniqueIndex("categories_event_slug_unique").on(table.eventId, table.slug),
  ],
);

/** Grade bracket within a category (e.g. "8–9 клас"). Predefined by admins. */
export const subcategories = pgTable(
  "subcategories",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    categoryId: uuid("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    minGrade: integer("min_grade"),
    maxGrade: integer("max_grade"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("subcategories_category_name_unique").on(
      table.categoryId,
      table.name,
    ),
  ],
);

/** School classification (e.g. "училище, средно"). Reference data. */
export const schoolTypes = pgTable("school_types", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/** School catalog (admin-managed reference data; extractable to a core service). */
export const schools = pgTable(
  "schools",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    fullName: text("full_name").notNull(),
    shortName: text("short_name"),
    region: text("region").notNull(),
    settlement: text("settlement").notNull(),
    ownership: schoolOwnership("ownership").notNull(),
    operationStatus: schoolOperationStatus("operation_status")
      .notNull()
      .default("active"),
    typeId: uuid("type_id")
      .notNull()
      .references(() => schoolTypes.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("schools_region_settlement_idx").on(table.region, table.settlement),
  ],
);

/**
 * Enrollment record (legacy EventProfile): links a Logto subject to an event
 * with a participation role and registration-local attributes. `logto_subject`
 * and `guardian_subject` are foreign references to Logto users — there is no
 * participant profile stored here.
 */
export const registrations = pgTable(
  "registrations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Short human-facing participant code (5 digits), unique within an event. */
    code: text("code").notNull(),
    logtoSubject: text("logto_subject").notNull(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    participationRole: participationRole("participation_role").notNull(),
    categoryId: uuid("category_id").references(() => categories.id, {
      onDelete: "set null",
    }),
    subcategoryId: uuid("subcategory_id").references(() => subcategories.id, {
      onDelete: "set null",
    }),
    /** The student's school grade/class; the subcategory bracket is derived from it. */
    grade: integer("grade"),
    schoolId: uuid("school_id").references(() => schools.id, {
      onDelete: "set null",
    }),
    region: text("region"),
    settlement: text("settlement"),
    diet: diet("diet"),
    tshirtSize: tshirtSize("tshirt_size"),
    transportationType: transportationType("transportation_type"),
    transportationDetails: text("transportation_details"),
    accommodationType: accommodationType("accommodation_type"),
    benefactorType: benefactorType("benefactor_type"),
    benefactorDetails: text("benefactor_details"),
    /** Invoice details, captured only when benefactorType = "school". */
    benefactorEik: text("benefactor_eik"),
    benefactorCompanyName: text("benefactor_company_name"),
    /** Logto subject of the guardian/chaperone, when applicable. */
    guardianSubject: text("guardian_subject"),
    attended: boolean("attended").notNull().default(false),
    status: registrationStatus("status").notNull().default("confirmed"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("registrations_event_subject_unique").on(
      table.eventId,
      table.logtoSubject,
    ),
    uniqueIndex("registrations_event_code_unique").on(
      table.eventId,
      table.code,
    ),
    index("registrations_subject_idx").on(table.logtoSubject),
    index("registrations_event_idx").on(table.eventId),
  ],
);

/**
 * A score for a registration (one-per-registration; enforced by the unique
 * index). SKELETON shape — see `core/entities/score.ts`. Extend with a rubric /
 * judge / lifecycle when the scoring domain is fleshed out.
 */
export const scores = pgTable(
  "scores",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    registrationId: uuid("registration_id")
      .notNull()
      .references(() => registrations.id, { onDelete: "cascade" }),
    points: integer("points").notNull(),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [uniqueIndex("scores_registration_unique").on(table.registrationId)],
);
