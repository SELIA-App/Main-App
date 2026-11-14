import { sql } from "drizzle-orm";
import {
  bigserial,
  type AnyPgColumn,
  boolean,
  check,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  time,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

// ---------------------------------------------------------------------------
// Enums (registration-owned). Participant identity/profile enums (e.g. sex)
// live in Logto, not here.
// ---------------------------------------------------------------------------

export const eventStatus = pgEnum("event_status", ["draft", "open", "closed"]);

export const registrationStatus = pgEnum("registration_status", [
  "confirmed",
  "waitlisted",
  "cancelled_by_participant",
  "cancelled_by_admin",
]);

/** How a participant takes part in an event (mind-map "тип потребител"). */
export const participationRole = pgEnum("participation_role", [
  "student",
  "teacher",
  "director",
  "parent",
  "chaperone",
  "driver",
]);

export const diet = pgEnum("diet", ["omnivore", "no_pork", "vegetarian"]);

/**
 * A participation's certificate: not written yet, written, written by hand, or
 * not needed (none will be made).
 */
export const certificateStatus = pgEnum("certificate_status", [
  "not_written",
  "written",
  "handwritten",
  "not_needed",
]);

export const tshirtSize = pgEnum("tshirt_size", [
  "xs",
  "s",
  "m",
  "l",
  "xl",
  "xxl",
]);

export const tshirtGender = pgEnum("tshirt_gender", ["male", "female"]);

export const guardianType = pgEnum("guardian_type", [
  "standalone",
  "teacher",
  "parent",
  "other",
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
  /**
   * Short human-facing participant id (5 digits), **globally unique** across
   * participants and stable for a person across every event they enter.
   * Allocated once, on first registration (null until then).
   */
  code: text("code").unique(),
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
  /** ≤10 chars; backfilled from `name` for events that predate it (0019). */
  shortName: text("short_name").notNull(),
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
  currentPhaseId: uuid("current_scoring_phase_id").references(
    (): AnyPgColumn => phases.id,
    { onDelete: "set null" },
  ),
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
    // Scored by Participant group (ADR 0013); individual by default.
    isGroup: boolean("is_group").notNull().default(false),
    maxGroupSize: integer("max_group_size"),
    // Until when groups can be formed and changed; after it the scoring admin only.
    groupFormingDeadline: timestamp("group_forming_deadline", { withTimezone: true }),
    // Multi-category support (schema only for now, no entity or API exposure):
    // taken only as an additional category, never as the main one.
    additionalOnly: boolean("additional_only").notNull().default(false),
    // Not offered on the public registration form.
    hiddenFromPublic: boolean("hidden_from_public").notNull().default(false),
    // Roles allowed to take part; NULL means no restriction.
    allowedRoles: participationRole("allowed_roles").array(),
    // A participation here needs one in this category first.
    requiresCategoryId: uuid("requires_category_id").references(
      (): AnyPgColumn => categories.id,
      { onDelete: "set null" },
    ),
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
    uniqueIndex("categories_type_slug_unique").on(
      table.eventTypeId,
      table.slug,
    ),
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

/** School catalog (admin-managed reference data; extractable to a core service). */
export const schools = pgTable(
  "schools",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Institution code from the national school registry (НЕИСПУО). */
    instid: integer("instid").unique(),
    /** ЕИК / БУЛСТАТ. Not unique — the registry is not trusted to guarantee it. */
    eik: varchar("eik", { length: 16 }),
    fullName: text("full_name").notNull(),
    shortName: text("short_name"),
    region: text("region").notNull(),
    settlement: text("settlement").notNull(),
    ownership: schoolOwnership("ownership").notNull(),
    operationStatus: schoolOperationStatus("operation_status")
      .notNull()
      .default("active"),
    /** Седалище и адрес на управление (as one line of text). */
    registeredAddress: text("registered_address"),
    /** Основен адрес на дейността (as one line of text). */
    activityAddress: text("activity_address"),
    /** Institution kind as labelled by the МОН registry (e.g. "основно"). */
    type: varchar("type", { length: 128 }).notNull(),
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

export type PaymentInfo = {
  payerType?: "self" | "school" | "company" | "grant";
  grantSource?: string;
  transactionType?: "bank-transfer" | "cash";

  invoiceDetails?: {
    eik?: string;
    name?: string;
    address?: string;
    vat?: string;
    mol?: string;
  };
};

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
    /**
     * The participant's global 5-digit id (mirror of `participants.code`),
     * denormalized here so per-event listings/badges/scoring read it without a
     * join. Same value for a participant across every event they enter.
     */
    code: text("code").notNull(),
    logtoSubject: text("logto_subject").notNull(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    participationRole: participationRole("participation_role").notNull(),
    /**
     * @deprecated Moved to `participations` (main row). Never written and never
     * exposed on the entity; kept only until the separately approved drop
     * migration.
     */
    categoryId: uuid("category_id").references(() => categories.id, {
      onDelete: "set null",
    }),
    /** @deprecated Moved to `participations`; see `categoryId`. */
    subcategoryId: uuid("subcategory_id").references(() => subcategories.id, {
      onDelete: "set null",
    }),
    /** The student's school grade/class; the subcategory bracket is derived from it. */
    grade: integer("grade"),
    schoolId: uuid("school_id").references(() => schools.id, {
      onDelete: "set null",
    }),
    /** @deprecated Moved to `participations`; see `categoryId`. */
    participantGroupId: uuid("participant_group_id").references(
      () => participantGroups.id,
      { onDelete: "set null" },
    ),
    region: text("region"),
    settlement: text("settlement"),
    diet: diet("diet"),
    tshirtSize: tshirtSize("tshirt_size"),
    tshirtGender: tshirtGender("tshirt_gender"),
    guardianType: guardianType("guardian_type"),
    guardianName: text("guardian_name"),
    guardianPhoneNumber: text("guardian_phone_number"),
    parentName: text("parent_name"),
    parentPhoneNumber: text("parent_phone_number"),
    /** Logto subject of the guardian/chaperone, when applicable. */
    guardianSubject: text("guardian_subject"),
    transportationType: transportationType("transportation_type"),
    /** Answers to the event's transport option groups: group id → choice. */
    transportationOptions: jsonb("transportation_options").$type<
      Record<string, string>
    >(),
    accommodationType: accommodationType("accommodation_type"),
    payment:
      jsonb("payment").$type<
        Partial<Record<"all" | "transport" | "accommodation", PaymentInfo>>
      >(),
    /** @deprecated Moved to `participations`; see `categoryId`. */
    certificateWritten: boolean("certificate_written").notNull().default(false),
    /** @deprecated No longer read or written (the participation's `certificateStatus` replaces it); dropped by a later migration. */
    handwrittenCertificate: boolean("handwritten_certificate")
      .notNull()
      .default(false),
    /** @deprecated Moved to `participations`; see `categoryId`. */
    turnedInAt: timestamp("turned_in_at", { withTimezone: true }),
    status: registrationStatus("status").notNull().default("confirmed"),
    cancellationReason: text("cancellation_reason"),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    cancelledBySubject: text("cancelled_by_subject"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("registrations_active_event_subject_unique")
      .on(table.eventId, table.logtoSubject)
      .where(sql`${table.status} in ('confirmed', 'waitlisted')`),
    uniqueIndex("registrations_active_event_code_unique")
      .on(table.eventId, table.code)
      .where(sql`${table.status} in ('confirmed', 'waitlisted')`),
    index("registrations_subject_idx").on(table.logtoSubject),
    index("registrations_event_idx").on(table.eventId),
  ],
);

export const scoreSource = pgEnum("score_source", [
  "jury",
  "automatic",
  "moodle",
]);

/**
 * A single score: one jury member's (or external system's) value for one
 * criterion of one registration. Totals/rankings are derived by the scoring
 * engine — nothing aggregate is stored here.
 */
export const scores = pgTable(
  "scores",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    registrationId: uuid("registration_id")
      .notNull()
      .references(() => registrations.id, { onDelete: "cascade" }),
    criterionId: uuid("criterion_id")
      .notNull()
      .references(() => criteria.id, { onDelete: "cascade" }),
    /** Logto subject of the jury member, or a system subject for external scores. */
    jurySubject: text("jury_subject").notNull(),
    value: doublePrecision("value").notNull(),
    isFinished: boolean("is_finished").notNull().default(false),
    source: scoreSource("source").notNull().default("jury"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("scores_registration_criterion_jury_unique").on(
      table.registrationId,
      table.criterionId,
      table.jurySubject,
    ),
    index("scores_registration_finished_criterion_idx").on(
      table.registrationId,
      table.isFinished,
      table.criterionId,
    ),
  ],
);

// ---------------------------------------------------------------------------
// Scoring domain — configuration for jury/criteria scoring per event.
// An Event IS the edition (a competition run), so scoring config, criteria,
// phases and jury assignments all attach to an event.
// ---------------------------------------------------------------------------

export const participantGroupSource = pgEnum("participant_group_source", [
  "git_gate",
  "excel",
  "manual",
]);

/** A round within an event (e.g. "standard", "top-n"). Criteria belong to a phase. */
export const phases = pgTable(
  "phases",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    order: integer("order").notNull().default(0),
    topNOnly: boolean("top_n_only").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("phases_event_slug_unique").on(table.eventId, table.slug),
  ],
);

/**
 * A scored criterion, scoped to an event + category (optionally a subcategory
 * and/or phase). `isAutomatic` criteria are filled by external services
 * (Git Gate / Moodle) rather than jury.
 */
export const criteria = pgTable(
  "criteria",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    eventId: uuid("event_id")
      .references(() => events.id, { onDelete: "cascade" }),
    categoryId: uuid("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "cascade" }),
    subcategoryId: uuid("subcategory_id").references(() => subcategories.id, {
      onDelete: "set null",
    }),
    phaseId: uuid("phase_id").references(() => phases.id, {
      onDelete: "set null",
    }),
    name: text("name").notNull(),
    maxPoints: doublePrecision("max_points").notNull(),
    isAutomatic: boolean("is_automatic").notNull().default(false),
    position: integer("position").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("criteria_event_category_idx").on(table.eventId, table.categoryId),
    // A name is taken once per category + age group, across phases. The
    // migration adds NULLS NOT DISTINCT (drizzle can't express it on an
    // index), so a null event (template) or age group still collides. Keep
    // the migration SQL and this declaration in step.
    uniqueIndex("criteria_name_unique").on(
      table.eventId,
      table.categoryId,
      table.subcategoryId,
      sql`lower(btrim(${table.name}))`,
    ),
  ],
);

/**
 * Per-(event, category[, subcategory]) scoring settings. Typed columns (not a
 * JSON blob) — how the score is bounded and how many jury make a result official.
 */
export const eventScoringConfigs = pgTable(
  "event_scoring_configs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    categoryId: uuid("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "cascade" }),
    subcategoryId: uuid("subcategory_id").references(() => subcategories.id, {
      onDelete: "set null",
    }),
    pointStep: doublePrecision("point_step").notNull().default(0.5),
    maxExaminers: integer("max_examiners").notNull().default(2),
    topN: integer("top_n"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("event_scoring_configs_scope_unique").on(
      table.eventId,
      table.categoryId,
      table.subcategoryId,
    ),
  ],
);

/** Assigns a jury member to a scope; a null phase covers all event phases. */
export const juryAssignments = pgTable(
  "jury_assignments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    categoryId: uuid("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "cascade" }),
    subcategoryId: uuid("subcategory_id").references(() => subcategories.id, {
      onDelete: "set null",
    }),
    phaseId: uuid("phase_id").references(() => phases.id, {
      // Deleting a phase must not broaden a phase-specific assignment to all phases.
      onDelete: "cascade",
    }),
    jurySubject: text("jury_subject").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("jury_assignments_event_subject_idx").on(
      table.eventId,
      table.jurySubject,
    ),
  ],
);

/**
 * A team/group of registrations (e.g. an IT project team from Git Gate).
 *
 * NOT the accommodation domain's travel group — this is a **scoring** team,
 * scoped to one category. School travel groups are {@link travelGroups}.
 */
export const participantGroups = pgTable(
  "participant_groups",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    categoryId: uuid("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "cascade" }),
    externalId: text("external_id"),
    name: text("name").notNull(),
    source: participantGroupSource("source").notNull().default("manual"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("participant_groups_event_category_idx").on(
      table.eventId,
      table.categoryId,
    ),
  ],
);

/**
 * A category's labels („Етикет“): the choices a participant makes at
 * registration (game-dev: design or concept). Only help the jury form groups.
 */
export const categoryLabels = pgTable(
  "category_labels",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    categoryId: uuid("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("category_labels_category_name_unique").on(
      table.categoryId,
      table.name,
    ),
  ],
);

/**
 * One registration's taking part in one category. Every registration has exactly
 * one main participation (`isMain`, possibly without a category: a non-student,
 * or a substitute before completion). Scoring state that belongs to the work
 * (turn-in, group, certificate) lives here, not on the registration.
 */
export const participations = pgTable(
  "participations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    registrationId: uuid("registration_id")
      .notNull()
      .references(() => registrations.id, { onDelete: "cascade" }),
    isMain: boolean("is_main").notNull(),
    categoryId: uuid("category_id").references(() => categories.id, {
      onDelete: "set null",
    }),
    subcategoryId: uuid("subcategory_id").references(() => subcategories.id, {
      onDelete: "set null",
    }),
    /** Scoring team the participation belongs to (e.g. an IT project team). */
    participantGroupId: uuid("participant_group_id").references(
      () => participantGroups.id,
      { onDelete: "set null" },
    ),
    categoryLabelId: uuid("category_label_id").references(
      () => categoryLabels.id,
      { onDelete: "set null" },
    ),
    /** When staff confirmed that the participant submitted their work. */
    turnedInAt: timestamp("turned_in_at", { withTimezone: true }),
    /** Who recorded the turn-in (Logto subject). */
    turnedInBySubject: text("turned_in_by_subject"),
    /** The certificate's state: not written yet, written, or written by hand. */
    certificateStatus: certificateStatus("certificate_status")
      .notNull()
      .default("not_written"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("participations_registration_main_unique")
      .on(table.registrationId)
      .where(sql`${table.isMain}`),
    uniqueIndex("participations_registration_category_unique").on(
      table.registrationId,
      table.categoryId,
    ),
    check(
      "participations_main_or_category",
      sql`${table.isMain} or ${table.categoryId} is not null`,
    ),
    index("participations_category_idx").on(table.categoryId),
    index("participations_group_idx").on(table.participantGroupId),
  ],
);

// ---------------------------------------------------------------------------
// Accommodation & logistics domain — hotels/rooms, travel groups, placement,
// buses/boarding, presence/badges, payment state.
//
// Placement works on **travel groups** (a school's people), never on individual
// participants: a group is placed into one hotel as a unit. Rooms inside a hotel
// are created and filled by hand — the algorithm does not assign them.
// See docs/accommodation-phase0.md for the decisions behind this shape.
// ---------------------------------------------------------------------------

/** Who set a placement: the algorithm, or a human overriding it. */
export const placementSource = pgEnum("placement_source", [
  "algorithm",
  "manual",
]);

/** Lifecycle of a placement run: proposed (a dry run) → committed | discarded. */
export const placementRunStatus = pgEnum("placement_run_status", [
  "proposed",
  "committed",
  "discarded",
]);

/**
 * How a run treats existing placements. `incremental` (the default) keeps
 * manual/pinned placements as fixed input and only (re)assigns the rest;
 * `reset` additionally clears pins — destructive, always explicit.
 */
export const placementRunMode = pgEnum("placement_run_mode", [
  "incremental",
  "reset",
]);

/**
 * How a participant settled a fee. Mirrors the legacy dropdown; a NULL column
 * means "not set" (the legacy "Изберете статус"). `paid_outbound`/`paid_return`
 * are only meaningful for transport (a one-way traveller).
 *
 * Payment is tracked here because the bus and hotel views need it, but it is
 * finance state, not accommodation state — kept in its own table
 * ({@link participantPayments}) so it can be extracted if a finance domain
 * ever appears.
 */
export const paymentStatus = pgEnum("payment_status", [
  "cash",
  "cash_invoice",
  "bank_transfer",
  "proforma",
  "scholarship",
  "paid_outbound",
  "paid_return",
]);

/** Phone outreach before the event (legacy `is_called` 0/1/2). */
export const callStatus = pgEnum("call_status", [
  "not_called",
  "call_again",
  "called",
]);

/** Hotel catalog (admin-managed reference data, reused across editions). */
export const hotels = pgTable("hotels", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull().unique(),
  shortName: text("short_name"),
  address: text("address"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/**
 * A hotel's allotment for one event. `capacity` is the single number the
 * placement algorithm respects (NULL = unbounded, as the legacy tool treated
 * Alpha); a *manual* placement may exceed it, so an operator can deliberately
 * overbook. Room capacities are separate and advisory.
 */
export const eventHotels = pgTable(
  "event_hotels",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    // Restrict: removing a hotel that still holds placements must be deliberate.
    hotelId: uuid("hotel_id")
      .notNull()
      .references(() => hotels.id, { onDelete: "restrict" }),
    capacity: integer("capacity"),
    /** Display order in the hotel pickers/columns. */
    position: integer("position").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("event_hotels_event_hotel_unique").on(
      table.eventId,
      table.hotelId,
    ),
  ],
);

/**
 * A room in a hotel, for one event. Created by hand (labels are ad-hoc and
 * change year to year: "210", "5//2", "Къща 11-хол"), so this hangs off the
 * per-event allotment rather than the hotel catalog. `capacity` is nullable and
 * advisory — exceeding it is a warning, never a rejection.
 */
export const rooms = pgTable(
  "rooms",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    eventHotelId: uuid("event_hotel_id")
      .notNull()
      .references(() => eventHotels.id, { onDelete: "cascade" }),
    label: text("label").notNull(),
    capacity: integer("capacity"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("rooms_event_hotel_label_unique").on(
      table.eventHotelId,
      table.label,
    ),
  ],
);

/**
 * A school's travelling party for one event — students, teachers, parents and
 * drivers together. **The unit of hotel and bus placement.**
 *
 * Membership is NOT stored: it is derived from `registrations.school_id` at read
 * time, so a participant editing their school can't leave a stale copy behind.
 * The only exception is {@link travelGroupOverrides}.
 *
 * A participant with no school gets a **singleton** group instead of being
 * lumped in with every other school-less registration (which would room
 * strangers together): `schoolId` NULL + `ownerRegistrationId` set. Postgres
 * treats NULLs as distinct, so the `(event_id, school_id)` unique index permits
 * many singletons per event while still allowing only one group per school.
 */
export const travelGroups = pgTable(
  "travel_groups",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    schoolId: uuid("school_id").references(() => schools.id, {
      onDelete: "set null",
    }),
    /** Set only for singleton (no-school) groups; NULL for school groups. */
    ownerRegistrationId: uuid("owner_registration_id").references(
      () => registrations.id,
      { onDelete: "cascade" },
    ),
    /** Display label, derived as "<school short name> - <settlement>". */
    name: text("name").notNull(),
    /** Staff-only note on the whole group, shown at the Registry. */
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("travel_groups_event_school_unique").on(
      table.eventId,
      table.schoolId,
    ),
    uniqueIndex("travel_groups_owner_registration_unique").on(
      table.ownerRegistrationId,
    ),
  ],
);

/**
 * Moves one registration out of its derived (school-based) group into another.
 * The single place to look for "why isn't this person with their school" — e.g.
 * a parent with no school of their own joining their child's group.
 */
export const travelGroupOverrides = pgTable(
  "travel_group_overrides",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    registrationId: uuid("registration_id")
      .notNull()
      .references(() => registrations.id, { onDelete: "cascade" }),
    travelGroupId: uuid("travel_group_id")
      .notNull()
      .references(() => travelGroups.id, { onDelete: "cascade" }),
    /** Logto subject of the staff member who moved them. */
    assignedBy: text("assigned_by"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("travel_group_overrides_registration_unique").on(
      table.registrationId,
    ),
  ],
);

/**
 * An algorithm run over one event's placements. A run is first a **dry run**:
 * it stores its `params` and the resulting `diff` with status `proposed` and
 * writes no placements. Committing it applies the diff; discarding drops it.
 * This is what makes re-running safe, and it doubles as the audit trail.
 */
export const placementRuns = pgTable(
  "placement_runs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    status: placementRunStatus("status").notNull().default("proposed"),
    mode: placementRunMode("mode").notNull().default("incremental"),
    /** `PlacementRunParams` — src/core/entities/accommodation/placement.ts */
    params: jsonb("params").$type<Record<string, unknown>>(),
    /** `PlacementDiff` — src/core/entities/accommodation/placement.ts */
    diff: jsonb("diff").$type<Record<string, unknown>>(),
    /** Logto subject of the operator who started the run. */
    createdBy: text("created_by"),
    committedAt: timestamp("committed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("placement_runs_event_status_idx").on(table.eventId, table.status),
  ],
);

/**
 * Which hotel a travel group is staying in. One row per group (a group is never
 * split across hotels). `source = "manual"` and/or `pinned` mark it as
 * operator-owned, so an `incremental` re-run treats it as fixed input that
 * still consumes the hotel's capacity.
 */
export const groupPlacements = pgTable(
  "group_placements",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    travelGroupId: uuid("travel_group_id")
      .notNull()
      .references(() => travelGroups.id, { onDelete: "cascade" }),
    // Restrict: dropping a hotel from an event would silently unplace everyone
    // in it, so its placements must be cleared deliberately first. Deleting the
    // whole EVENT still works — this row cascades away via `eventId` before the
    // restrict on `eventHotelId` can bite. That relies on Postgres firing the
    // cascade first; if event deletion ever starts failing here, clear
    // accommodation rows explicitly in the delete-event use-case.
    eventHotelId: uuid("event_hotel_id")
      .notNull()
      .references(() => eventHotels.id, { onDelete: "restrict" }),
    source: placementSource("source").notNull().default("algorithm"),
    pinned: boolean("pinned").notNull().default(false),
    /** The run that produced this placement, when it wasn't set by hand. */
    runId: uuid("run_id").references(() => placementRuns.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("group_placements_travel_group_unique").on(table.travelGroupId),
    index("group_placements_event_hotel_idx").on(
      table.eventId,
      table.eventHotelId,
    ),
  ],
);

/**
 * Which room a participant sleeps in — set by hand in the hotel view, one room
 * per registration. Deleting a room frees its occupants (cascade). A group
 * moved to a different hotel has these cleared on commit, since they point at
 * rooms in the old hotel; the count is surfaced in the run diff beforehand.
 */
export const roomAssignments = pgTable(
  "room_assignments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    roomId: uuid("room_id")
      .notNull()
      .references(() => rooms.id, { onDelete: "cascade" }),
    registrationId: uuid("registration_id")
      .notNull()
      .references(() => registrations.id, { onDelete: "cascade" }),
    /** Logto subject of the staff member who placed them. */
    assignedBy: text("assigned_by"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("room_assignments_registration_unique").on(
      table.registrationId,
    ),
    index("room_assignments_room_idx").on(table.roomId),
  ],
);

/**
 * An organised coach for one event. `transportationType` reuses the
 * registration enum so a bus is matched to the participants who chose that
 * route (only the `organized_*` values are meaningful here — `personal` means
 * the participant needs no coach at all).
 */
export const buses = pgTable(
  "buses",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    /** Operator/vehicle name as the staff know it, e.g. "ТрансКостя". */
    name: text("name").notNull(),
    operator: text("operator"),
    capacity: integer("capacity"),
    transportationType: transportationType("transportation_type").notNull(),
    departurePoint: text("departure_point"),
    departsAt: timestamp("departs_at", { withTimezone: true }),
    /**
     * Logto subjects of the coach's escorts (`logistics:boarding`). An account
     * escorts at most one coach per event; the use case enforces it.
     */
    escortSubjects: jsonb("escort_subjects")
      .$type<string[]>()
      .notNull()
      .default([]),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("buses_event_name_unique").on(table.eventId, table.name),
  ],
);

/**
 * An admin-configured question asked of participants who pick an organised
 * route (stops, departure times, directions …). Per event and per route, so
 * nothing about a route is hardcoded in the registration form. `choices` is the
 * ordered list of selectable answers; a registration stores the chosen one
 * verbatim under this row's id (`registrations.transportation_options`).
 */
export const transportOptionGroups = pgTable(
  "transport_option_groups",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    transportationType: transportationType("transportation_type").notNull(),
    label: text("label").notNull(),
    required: boolean("required").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
    choices: jsonb("choices").$type<string[]>().notNull().default([]),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("transport_option_groups_event_idx").on(table.eventId)],
);

/**
 * Which coach a participant travels on. Unlike hotel placement this is
 * per-participant (a group can legitimately split across coaches), but the
 * algorithm proposes it group-first so a school travels together where it can.
 */
export const busAssignments = pgTable(
  "bus_assignments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    registrationId: uuid("registration_id")
      .notNull()
      .references(() => registrations.id, { onDelete: "cascade" }),
    // Restrict, as for hotels: deleting a coach that still has passengers
    // must be a deliberate two-step.
    busId: uuid("bus_id")
      .notNull()
      .references(() => buses.id, { onDelete: "restrict" }),
    source: placementSource("source").notNull().default("algorithm"),
    pinned: boolean("pinned").notNull().default(false),
    runId: uuid("run_id").references(() => placementRuns.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("bus_assignments_registration_unique").on(table.registrationId),
    index("bus_assignments_event_bus_idx").on(table.eventId, table.busId),
  ],
);

/**
 * Day-of operational state for one registration: whether they're still
 * expected, whether they boarded, whether they arrived, whether they collected
 * a badge. These are **orthogonal facts, not one status enum** — a participant
 * on their own transport arrives without ever boarding, which a single enum
 * could not express.
 *
 * The legacy 4-state dropdown maps on as: `Няма да дойде` → `willAttend =
 * false`; `Качен` → `boardedAt` set; `Дошъл` → `arrivedAt` set; `Не е качен` →
 * neither. `willAttend = false` is a **staff-set logistics flag** and is
 * deliberately NOT either cancellation status on `registrations`: the participant did
 * not cancel, and they keep their group/room slot until that's confirmed.
 * `arrivedAt` is the single source of arrival: the event-level "attended"
 * flag the participant sees is derived from it.
 */
export const participantLogistics = pgTable(
  "participant_logistics",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    registrationId: uuid("registration_id")
      .notNull()
      .references(() => registrations.id, { onDelete: "cascade" }),
    willAttend: boolean("will_attend").notNull().default(true),
    boardedAt: timestamp("boarded_at", { withTimezone: true }),
    /** Logto subject of the bus staff who marked them aboard. */
    boardedBy: text("boarded_by"),
    arrivedAt: timestamp("arrived_at", { withTimezone: true }),
    /** Logto subject of the admissioner who marked them present. */
    arrivedBy: text("arrived_by"),
    badgeIssuedAt: timestamp("badge_issued_at", { withTimezone: true }),
    /** Logto subject of the admissioner who handed over the badge. */
    badgeIssuedBy: text("badge_issued_by"),
    /** Accommodation's call (the desks'). */
    callStatus: callStatus("call_status").notNull().default("not_called"),
    /** Logistics' own call (the escorts'), independent of the desks' one. */
    logisticsCallStatus: callStatus("logistics_call_status")
      .notNull()
      .default("not_called"),
    /** Staff-only free text (rooming requests etc.). Never shown to the participant. */
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("participant_logistics_registration_unique").on(
      table.registrationId,
    ),
    index("participant_logistics_event_idx").on(table.eventId),
  ],
);

/**
 * How a participant settled their accommodation and transport fees, as recorded
 * by the staff collecting them (the bus conductor, the hotel desk). NULL means
 * "not set". See {@link paymentStatus} on why this lives in its own table.
 */
export const participantPayments = pgTable(
  "participant_payments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    registrationId: uuid("registration_id")
      .notNull()
      .references(() => registrations.id, { onDelete: "cascade" }),
    accommodationStatus: paymentStatus("accommodation_status"),
    /** Transport, paid in advance at the desks or on the bus. */
    transportStatus: paymentStatus("transport_status"),
    /** Logto subject of the staff member who last recorded a payment. */
    recordedBy: text("recorded_by"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("participant_payments_registration_unique").on(
      table.registrationId,
    ),
    index("participant_payments_event_idx").on(table.eventId),
  ],
);

/**
 * Append-only trail of successful write requests (legacy "Дневник на
 * действията"). Recorded by one global middleware for every mutating API
 * request, so a new route is audited by default — nobody has to remember to
 * call a logger.
 *
 * Stores **references, not people**: `actorSubject` is a Logto subject and
 * `params` holds ids. The request `body` is kept for staff writes (it is the
 * "new value") but omitted for self-service routes, whose bodies can carry the
 * participant's own profile data that belongs in Logto, not here.
 *
 * Deliberately **no foreign keys**: the trail must outlive the rows it
 * describes (a deleted registration or event is exactly what it should show).
 */
export const auditLog = pgTable(
  "audit_log",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /**
     * Insertion order, and the paging cursor. `created_at` can't be: Postgres
     * keeps microseconds but a JS `Date` only milliseconds, so a timestamp
     * cursor would skip entries written within the same millisecond.
     */
    seq: bigserial("seq", { mode: "number" }).notNull().unique(),
    /** Null when the route isn't event-scoped (e.g. `PATCH /rooms/:roomId`). */
    eventId: uuid("event_id"),
    /** Set when the route targets one registration. */
    registrationId: uuid("registration_id"),
    actorSubject: text("actor_subject").notNull(),
    /** `user` or `service` (M2M). */
    actorKind: text("actor_kind").notNull(),
    method: text("method").notNull(),
    /** The matched route pattern, e.g. `/events/:eventId/participants/:registrationId/payment`. */
    route: text("route").notNull(),
    params: jsonb("params").$type<Record<string, string>>().notNull(),
    body: jsonb("body").$type<unknown>(),
    status: integer("status").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("audit_log_event_seq_idx").on(table.eventId, table.seq),
    index("audit_log_registration_seq_idx").on(table.registrationId, table.seq),
  ],
);

// ---------------------------------------------------------------------------
// Schedule — the event programme (ADR 0004). One per event, edited live.
// The CHECKs mirror the limits in `core/entities/schedule.ts`.
// ---------------------------------------------------------------------------

/** Who a schedule entry is for; an empty set means everyone. */
export const scheduleAudience = pgEnum("schedule_audience", [
  "students",
  "teachers",
  "parents",
  "chaperones",
  "jury",
  "staff",
]);

export const schedules = pgTable("schedules", {
  id: uuid("id").primaryKey().defaultRandom(),
  eventId: uuid("event_id")
    .notNull()
    .unique()
    .references(() => events.id, { onDelete: "cascade" }),
  visible: boolean("visible").notNull().default(false),
  timelineLocked: boolean("timeline_locked").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/** A named place entries can happen at; renaming it renames it everywhere. */
export const scheduleLocations = pgTable(
  "schedule_locations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    scheduleId: uuid("schedule_id")
      .notNull()
      .references(() => schedules.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("schedule_locations_name_unique").on(
      table.scheduleId,
      table.name,
    ),
    check(
      "schedule_locations_name_len",
      sql`char_length(${table.name}) between 1 and 100`,
    ),
  ],
);

export const scheduleEntries = pgTable(
  "schedule_entries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    scheduleId: uuid("schedule_id")
      .notNull()
      .references(() => schedules.id, { onDelete: "cascade" }),
    /** Calendar date, `YYYY-MM-DD`. */
    date: date("date", { mode: "string" }).notNull(),
    /** Wall-clock times (Europe/Sofia), no zone; null = untimed. */
    startTime: time("start_time"),
    endTime: time("end_time"),
    title: text("title").notNull(),
    // A Location in use cannot be deleted.
    locationId: uuid("location_id").references(() => scheduleLocations.id, {
      onDelete: "restrict",
    }),
    audiences: scheduleAudience("audiences")
      .array()
      .notNull()
      .default(sql`'{}'::schedule_audience[]`),
    description: text("description").notNull().default(""),
    /** Staff-only. */
    notes: text("notes").notNull().default(""),
    links: text("links")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    hidden: boolean("hidden").notNull().default(false),
    /** When the entry last became visible; null while it has never been. */
    shownAt: timestamp("shown_at", { withTimezone: true }),
    /** When a visible field last changed (= shownAt right after showing). */
    changedAt: timestamp("changed_at", { withTimezone: true }),
    withdrawnAt: timestamp("withdrawn_at", { withTimezone: true }),
    /** Logto subject of whoever wrote the entry last; null before it was tracked. */
    updatedBy: text("updated_by"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("schedule_entries_schedule_date_idx").on(
      table.scheduleId,
      table.date,
    ),
    index("schedule_entries_location_idx").on(table.locationId),
    check(
      "schedule_entries_title_len",
      sql`char_length(${table.title}) between 1 and 300`,
    ),
    check(
      "schedule_entries_description_len",
      sql`char_length(${table.description}) <= 4000`,
    ),
    check(
      "schedule_entries_notes_len",
      sql`char_length(${table.notes}) <= 4000`,
    ),
    check("schedule_entries_links_max", sql`cardinality(${table.links}) <= 20`),
    check(
      "schedule_entries_time_order",
      sql`${table.endTime} is null or (${table.startTime} is not null and ${table.endTime} > ${table.startTime})`,
    ),
  ],
);

/** What a write did to an entry, for its history. */
export const scheduleEntryChangeAction = pgEnum("schedule_entry_change_action", [
  "created",
  "copied",
  "updated",
  "moved",
  "hidden",
  "shown",
  "withdrawn",
  "restored",
  "owners",
]);

/**
 * One write to an entry: who, when, what, and the fields it changed. Goes with
 * the entry when it is purged.
 */
export const scheduleEntryChanges = pgTable(
  "schedule_entry_changes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    entryId: uuid("entry_id")
      .notNull()
      .references(() => scheduleEntries.id, { onDelete: "cascade" }),
    actorSubject: text("actor_subject").notNull(),
    action: scheduleEntryChangeAction("action").notNull(),
    /** `[{ field, from, to }]` for the fields that changed; empty otherwise. */
    changes: jsonb("changes").notNull().default(sql`'[]'::jsonb`),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("schedule_entry_changes_entry_idx").on(table.entryId, table.createdAt),
  ],
);

/** An Owner (a Staff member's Logto subject) with the task they have in an entry. */
export const scheduleEntryOwners = pgTable(
  "schedule_entry_owners",
  {
    entryId: uuid("entry_id")
      .notNull()
      .references(() => scheduleEntries.id, { onDelete: "cascade" }),
    ownerSubject: text("owner_subject").notNull(),
    task: text("task").notNull().default(""),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (table) => [
    primaryKey({ columns: [table.entryId, table.ownerSubject] }),
    check(
      "schedule_entry_owners_task_len",
      sql`char_length(${table.task}) <= 500`,
    ),
  ],
);

/** A Team member of an event: a Logto account added by hand (ADR 0009). */
export const eventTeamMembers = pgTable(
  "event_team_members",
  {
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    memberSubject: text("member_subject").notNull(),
    addedBy: text("added_by").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.eventId, table.memberSubject] })],
);

/**
 * Work declarations: the kinds of declaration people sign because they work on
 * our contests. They belong to no event. Limits mirror
 * `WORK_DECLARATION_LIMITS` in core.
 */
export const workDeclarations = pgTable(
  "work_declarations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    /** A signature expires this many days after it was signed; null: never. */
    validityDays: integer("validity_days"),
    /** Archived: can no longer be signed. */
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("work_declarations_name_unique").on(table.name),
    check(
      "work_declarations_name_len",
      sql`char_length(${table.name}) between 1 and 200`,
    ),
    check(
      "work_declarations_description_len",
      sql`char_length(${table.description}) <= 2000`,
    ),
    check(
      "work_declarations_validity_days_range",
      sql`${table.validityDays} is null or ${table.validityDays} between 1 and 36500`,
    ),
  ],
);

/**
 * Every signing of a Work declaration by one account, recorded by staff from
 * the paper. Signing again adds a row; the latest `signed_on` counts.
 */
export const workDeclarationSignatures = pgTable(
  "work_declaration_signatures",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    declarationId: uuid("declaration_id")
      .notNull()
      .references(() => workDeclarations.id, { onDelete: "restrict" }),
    subject: text("subject").notNull(),
    signedOn: date("signed_on", { mode: "string" }).notNull(),
    recordedBy: text("recorded_by").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("work_declaration_signatures_unique").on(
      table.declarationId,
      table.subject,
      table.signedOn,
    ),
    index("work_declaration_signatures_subject_idx").on(table.subject),
  ],
);
