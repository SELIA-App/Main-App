// AUTO-GENERATED — do not edit by hand.
// Source: backend `bun run gen:api-types` (tsc --emitDeclarationOnly + rollup-plugin-dts).
// Regenerate whenever backend routes/schemas change; CI enforces freshness.

import * as hono_hono_base from 'hono/hono-base';
import * as hono_utils_types from 'hono/utils/types';
import * as hono_utils_http_status from 'hono/utils/http-status';
import * as hono_types from 'hono/types';
import { z } from 'zod';

declare const eventTypeSchema: z.ZodObject<{
    id: z.ZodString;
    createdAt: z.ZodDate;
    updatedAt: z.ZodDate;
    name: z.ZodString;
}, z.core.$strip>;
type EventType = z.infer<typeof eventTypeSchema>;
declare const createEventTypeInputSchema: z.ZodObject<{
    name: z.ZodString;
}, z.core.$strip>;
type CreateEventTypeInput = z.infer<typeof createEventTypeInputSchema>;

declare const eventSchema: z.ZodObject<{
    id: z.ZodString;
    createdAt: z.ZodDate;
    updatedAt: z.ZodDate;
    name: z.ZodString;
    slug: z.ZodString;
    eventTypeId: z.ZodNullable<z.ZodUUID>;
    status: z.ZodEnum<{
        draft: "draft";
        open: "open";
        closed: "closed";
    }>;
    startsAt: z.ZodNullable<z.ZodDate>;
    endsAt: z.ZodNullable<z.ZodDate>;
    registrationOpensAt: z.ZodNullable<z.ZodDate>;
    registrationClosesAt: z.ZodNullable<z.ZodDate>;
}, z.core.$strip>;
type Event = z.infer<typeof eventSchema>;
declare const createEventInputSchema: z.ZodObject<{
    name: z.ZodString;
    slug: z.ZodString;
    eventTypeId: z.ZodOptional<z.ZodNullable<z.ZodUUID>>;
    status: z.ZodOptional<z.ZodEnum<{
        draft: "draft";
        open: "open";
        closed: "closed";
    }>>;
    startsAt: z.ZodCoercedDate<unknown>;
    endsAt: z.ZodCoercedDate<unknown>;
    registrationOpensAt: z.ZodOptional<z.ZodNullable<z.ZodCoercedDate<unknown>>>;
    registrationClosesAt: z.ZodOptional<z.ZodNullable<z.ZodCoercedDate<unknown>>>;
}, z.core.$strip>;
type CreateEventInput = z.infer<typeof createEventInputSchema>;

declare const categorySchema: z.ZodObject<{
    id: z.ZodString;
    createdAt: z.ZodDate;
    updatedAt: z.ZodDate;
    eventTypeId: z.ZodNullable<z.ZodUUID>;
    eventId: z.ZodNullable<z.ZodUUID>;
    name: z.ZodString;
    slug: z.ZodString;
    scoreTemplate: z.ZodNullable<z.ZodObject<{
        criteria: z.ZodArray<z.ZodObject<{
            label: z.ZodString;
            maxPoints: z.ZodNumber;
            computed: z.ZodBoolean;
            minScore: z.ZodOptional<z.ZodNullable<z.ZodNumber>>;
        }, z.core.$strip>>;
    }, z.core.$strip>>;
}, z.core.$strip>;
type Category = z.infer<typeof categorySchema>;
declare const createCategoryInputSchema: z.ZodObject<{
    eventTypeId: z.ZodOptional<z.ZodNullable<z.ZodUUID>>;
    eventId: z.ZodOptional<z.ZodNullable<z.ZodUUID>>;
    name: z.ZodString;
    slug: z.ZodString;
    scoreTemplate: z.ZodOptional<z.ZodNullable<z.ZodObject<{
        criteria: z.ZodArray<z.ZodObject<{
            label: z.ZodString;
            maxPoints: z.ZodNumber;
            computed: z.ZodBoolean;
            minScore: z.ZodOptional<z.ZodNullable<z.ZodNumber>>;
        }, z.core.$strip>>;
    }, z.core.$strip>>>;
}, z.core.$strip>;
type CreateCategoryInput = z.infer<typeof createCategoryInputSchema>;

declare const subcategorySchema: z.ZodObject<{
    id: z.ZodString;
    createdAt: z.ZodDate;
    updatedAt: z.ZodDate;
    categoryId: z.ZodUUID;
    name: z.ZodString;
    minGrade: z.ZodNullable<z.ZodNumber>;
    maxGrade: z.ZodNullable<z.ZodNumber>;
}, z.core.$strip>;
type Subcategory = z.infer<typeof subcategorySchema>;
declare const createSubcategoryInputSchema: z.ZodObject<{
    categoryId: z.ZodUUID;
    name: z.ZodString;
    minGrade: z.ZodOptional<z.ZodNullable<z.ZodNumber>>;
    maxGrade: z.ZodOptional<z.ZodNullable<z.ZodNumber>>;
}, z.core.$strip>;
type CreateSubcategoryInput = z.infer<typeof createSubcategoryInputSchema>;

declare const schoolTypeSchema: z.ZodObject<{
    id: z.ZodString;
    createdAt: z.ZodDate;
    updatedAt: z.ZodDate;
    name: z.ZodString;
}, z.core.$strip>;
type SchoolType = z.infer<typeof schoolTypeSchema>;
declare const createSchoolTypeInputSchema: z.ZodObject<{
    name: z.ZodString;
}, z.core.$strip>;
type CreateSchoolTypeInput = z.infer<typeof createSchoolTypeInputSchema>;
declare const schoolSchema: z.ZodObject<{
    id: z.ZodString;
    createdAt: z.ZodDate;
    updatedAt: z.ZodDate;
    fullName: z.ZodString;
    shortName: z.ZodNullable<z.ZodString>;
    region: z.ZodString;
    settlement: z.ZodString;
    ownership: z.ZodEnum<{
        municipal: "municipal";
        state: "state";
        private: "private";
        spiritual: "spiritual";
        international_contract: "international_contract";
    }>;
    operationStatus: z.ZodEnum<{
        active: "active";
        temporarily_inactive: "temporarily_inactive";
        inactive: "inactive";
    }>;
    typeId: z.ZodUUID;
}, z.core.$strip>;
type School = z.infer<typeof schoolSchema>;
declare const createSchoolInputSchema: z.ZodObject<{
    fullName: z.ZodString;
    shortName: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    region: z.ZodString;
    settlement: z.ZodString;
    ownership: z.ZodEnum<{
        municipal: "municipal";
        state: "state";
        private: "private";
        spiritual: "spiritual";
        international_contract: "international_contract";
    }>;
    operationStatus: z.ZodOptional<z.ZodEnum<{
        active: "active";
        temporarily_inactive: "temporarily_inactive";
        inactive: "inactive";
    }>>;
    typeId: z.ZodUUID;
}, z.core.$strip>;
type CreateSchoolInput = z.infer<typeof createSchoolInputSchema>;

declare const registrationStatusSchema: z.ZodEnum<{
    confirmed: "confirmed";
    cancelled: "cancelled";
    waitlisted: "waitlisted";
}>;
type RegistrationStatus = z.infer<typeof registrationStatusSchema>;
declare const registrationSchema: z.ZodObject<{
    id: z.ZodString;
    createdAt: z.ZodDate;
    updatedAt: z.ZodDate;
    code: z.ZodString;
    logtoSubject: z.ZodString;
    eventId: z.ZodUUID;
    participationRole: z.ZodEnum<{
        student: "student";
        teacher: "teacher";
        director: "director";
        parent: "parent";
        chaperone: "chaperone";
    }>;
    categoryId: z.ZodNullable<z.ZodUUID>;
    subcategoryId: z.ZodNullable<z.ZodUUID>;
    grade: z.ZodNullable<z.ZodNumber>;
    schoolId: z.ZodNullable<z.ZodUUID>;
    participantGroupId: z.ZodNullable<z.ZodUUID>;
    region: z.ZodNullable<z.ZodString>;
    settlement: z.ZodNullable<z.ZodString>;
    diet: z.ZodNullable<z.ZodEnum<{
        omnivore: "omnivore";
        no_pork: "no_pork";
        vegetarian: "vegetarian";
    }>>;
    tshirtSize: z.ZodNullable<z.ZodEnum<{
        xs: "xs";
        s: "s";
        m: "m";
        l: "l";
        xl: "xl";
        xxl: "xxl";
    }>>;
    transportationType: z.ZodNullable<z.ZodEnum<{
        personal: "personal";
        organized_sofia: "organized_sofia";
        organized_plovdiv: "organized_plovdiv";
    }>>;
    transportationDetails: z.ZodNullable<z.ZodString>;
    accommodationType: z.ZodNullable<z.ZodEnum<{
        personal: "personal";
        organized: "organized";
    }>>;
    benefactorType: z.ZodNullable<z.ZodEnum<{
        personal: "personal";
        school: "school";
        organization: "organization";
        none: "none";
    }>>;
    benefactorDetails: z.ZodNullable<z.ZodString>;
    benefactorEik: z.ZodNullable<z.ZodString>;
    benefactorCompanyName: z.ZodNullable<z.ZodString>;
    guardianSubject: z.ZodNullable<z.ZodString>;
    attended: z.ZodBoolean;
    status: z.ZodEnum<{
        confirmed: "confirmed";
        cancelled: "cancelled";
        waitlisted: "waitlisted";
    }>;
}, z.core.$strip>;
type Registration = z.infer<typeof registrationSchema>;
declare const createRegistrationInputSchema: z.ZodObject<{
    participationRole: z.ZodEnum<{
        student: "student";
        teacher: "teacher";
        director: "director";
        parent: "parent";
        chaperone: "chaperone";
    }>;
    categoryId: z.ZodOptional<z.ZodNullable<z.ZodUUID>>;
    subcategoryId: z.ZodOptional<z.ZodNullable<z.ZodUUID>>;
    grade: z.ZodOptional<z.ZodNullable<z.ZodNumber>>;
    schoolId: z.ZodOptional<z.ZodNullable<z.ZodUUID>>;
    region: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    settlement: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    diet: z.ZodOptional<z.ZodNullable<z.ZodEnum<{
        omnivore: "omnivore";
        no_pork: "no_pork";
        vegetarian: "vegetarian";
    }>>>;
    tshirtSize: z.ZodOptional<z.ZodNullable<z.ZodEnum<{
        xs: "xs";
        s: "s";
        m: "m";
        l: "l";
        xl: "xl";
        xxl: "xxl";
    }>>>;
    transportationType: z.ZodOptional<z.ZodNullable<z.ZodEnum<{
        personal: "personal";
        organized_sofia: "organized_sofia";
        organized_plovdiv: "organized_plovdiv";
    }>>>;
    transportationDetails: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    accommodationType: z.ZodOptional<z.ZodNullable<z.ZodEnum<{
        personal: "personal";
        organized: "organized";
    }>>>;
    benefactorType: z.ZodOptional<z.ZodNullable<z.ZodEnum<{
        personal: "personal";
        school: "school";
        organization: "organization";
        none: "none";
    }>>>;
    benefactorDetails: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    benefactorEik: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    benefactorCompanyName: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    guardianSubject: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    logtoSubject: z.ZodString;
    eventId: z.ZodUUID;
    code: z.ZodString;
}, z.core.$strip>;
type CreateRegistrationInput = z.infer<typeof createRegistrationInputSchema>;

declare const scoreSchema: z.ZodObject<{
    id: z.ZodString;
    createdAt: z.ZodDate;
    updatedAt: z.ZodDate;
    registrationId: z.ZodUUID;
    criterionId: z.ZodUUID;
    jurySubject: z.ZodString;
    value: z.ZodNumber;
    isFinished: z.ZodBoolean;
    source: z.ZodEnum<{
        jury: "jury";
        automatic: "automatic";
        moodle: "moodle";
    }>;
}, z.core.$strip>;
type Score = z.infer<typeof scoreSchema>;
declare const createScoreInputSchema: z.ZodObject<{
    registrationId: z.ZodUUID;
    criterionId: z.ZodUUID;
    jurySubject: z.ZodString;
    value: z.ZodNumber;
    isFinished: z.ZodDefault<z.ZodBoolean>;
    source: z.ZodDefault<z.ZodEnum<{
        jury: "jury";
        automatic: "automatic";
        moodle: "moodle";
    }>>;
}, z.core.$strip>;
type CreateScoreInput = z.infer<typeof createScoreInputSchema>;

declare const criterionSchema: z.ZodObject<{
    id: z.ZodString;
    createdAt: z.ZodDate;
    updatedAt: z.ZodDate;
    eventId: z.ZodUUID;
    categoryId: z.ZodUUID;
    subcategoryId: z.ZodNullable<z.ZodUUID>;
    phaseId: z.ZodNullable<z.ZodUUID>;
    name: z.ZodString;
    maxPoints: z.ZodNumber;
    isAutomatic: z.ZodBoolean;
    position: z.ZodNumber;
}, z.core.$strip>;
type Criterion = z.infer<typeof criterionSchema>;
declare const createCriterionInputSchema: z.ZodObject<{
    eventId: z.ZodUUID;
    categoryId: z.ZodUUID;
    subcategoryId: z.ZodOptional<z.ZodNullable<z.ZodUUID>>;
    phaseId: z.ZodOptional<z.ZodNullable<z.ZodUUID>>;
    name: z.ZodString;
    maxPoints: z.ZodNumber;
    isAutomatic: z.ZodDefault<z.ZodBoolean>;
    position: z.ZodDefault<z.ZodNumber>;
}, z.core.$strip>;
type CreateCriterionInput = z.infer<typeof createCriterionInputSchema>;

declare const phaseSchema: z.ZodObject<{
    id: z.ZodString;
    createdAt: z.ZodDate;
    updatedAt: z.ZodDate;
    eventId: z.ZodUUID;
    slug: z.ZodString;
    name: z.ZodString;
    order: z.ZodNumber;
}, z.core.$strip>;
type Phase = z.infer<typeof phaseSchema>;
declare const createPhaseInputSchema: z.ZodObject<{
    eventId: z.ZodUUID;
    slug: z.ZodString;
    name: z.ZodString;
    order: z.ZodDefault<z.ZodNumber>;
}, z.core.$strip>;
type CreatePhaseInput = z.infer<typeof createPhaseInputSchema>;

declare const eventScoringConfigSchema: z.ZodObject<{
    id: z.ZodString;
    createdAt: z.ZodDate;
    updatedAt: z.ZodDate;
    eventId: z.ZodUUID;
    categoryId: z.ZodUUID;
    subcategoryId: z.ZodNullable<z.ZodUUID>;
    pointStep: z.ZodNumber;
    maxExaminers: z.ZodNumber;
    topN: z.ZodNullable<z.ZodNumber>;
}, z.core.$strip>;
type EventScoringConfig = z.infer<typeof eventScoringConfigSchema>;
declare const createEventScoringConfigInputSchema: z.ZodObject<{
    eventId: z.ZodUUID;
    categoryId: z.ZodUUID;
    subcategoryId: z.ZodOptional<z.ZodNullable<z.ZodUUID>>;
    pointStep: z.ZodDefault<z.ZodNumber>;
    maxExaminers: z.ZodDefault<z.ZodNumber>;
    topN: z.ZodOptional<z.ZodNullable<z.ZodNumber>>;
}, z.core.$strip>;
type CreateEventScoringConfigInput = z.infer<typeof createEventScoringConfigInputSchema>;

declare const juryAssignmentSchema: z.ZodObject<{
    id: z.ZodString;
    createdAt: z.ZodDate;
    updatedAt: z.ZodDate;
    eventId: z.ZodUUID;
    categoryId: z.ZodUUID;
    subcategoryId: z.ZodNullable<z.ZodUUID>;
    phaseId: z.ZodNullable<z.ZodUUID>;
    jurySubject: z.ZodString;
}, z.core.$strip>;
type JuryAssignment = z.infer<typeof juryAssignmentSchema>;
declare const createJuryAssignmentInputSchema: z.ZodObject<{
    eventId: z.ZodUUID;
    categoryId: z.ZodUUID;
    subcategoryId: z.ZodOptional<z.ZodNullable<z.ZodUUID>>;
    phaseId: z.ZodOptional<z.ZodNullable<z.ZodUUID>>;
    jurySubject: z.ZodString;
}, z.core.$strip>;
type CreateJuryAssignmentInput = z.infer<typeof createJuryAssignmentInputSchema>;

declare const participantGroupSchema: z.ZodObject<{
    id: z.ZodString;
    createdAt: z.ZodDate;
    updatedAt: z.ZodDate;
    eventId: z.ZodUUID;
    categoryId: z.ZodUUID;
    externalId: z.ZodNullable<z.ZodString>;
    name: z.ZodString;
    source: z.ZodEnum<{
        git_gate: "git_gate";
        excel: "excel";
        manual: "manual";
    }>;
}, z.core.$strip>;
type ParticipantGroup = z.infer<typeof participantGroupSchema>;
declare const createParticipantGroupInputSchema: z.ZodObject<{
    eventId: z.ZodUUID;
    categoryId: z.ZodUUID;
    externalId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    name: z.ZodString;
    source: z.ZodDefault<z.ZodEnum<{
        git_gate: "git_gate";
        excel: "excel";
        manual: "manual";
    }>>;
}, z.core.$strip>;
type CreateParticipantGroupInput = z.infer<typeof createParticipantGroupInputSchema>;

type ResultStatus = "official" | "pending";

/**
 * Generic, storage-agnostic data-access port. Inner layers depend only on this
 * interface and its plain types — never on a concrete driver (Postgres/Drizzle
 * live behind the implementation). The concrete adapter maps a logical table
 * name to its storage table.
 *
 * Field names in constraints/order refer to the ENTITY field names (the same
 * names used on domain entities); the adapter maps them to physical columns.
 */
type FilterOperator = "eq" | "ne" | "lt" | "lte" | "gt" | "gte" | "in";
interface QueryConstraint {
    field: string;
    operator: FilterOperator;
    value: unknown;
}
interface PaginationOptions {
    limit?: number;
    offset?: number;
}
interface OrderByOptions {
    field: string;
    direction: "asc" | "desc";
}
interface QueryOptions {
    constraints?: QueryConstraint[];
    pagination?: PaginationOptions;
    orderBy?: OrderByOptions;
}
/** Transaction isolation levels (a subset the underlying store supports). */
type IsolationLevel = "read committed" | "repeatable read" | "serializable";
interface TransactionOptions {
    /**
     * When "serializable", the adapter also transparently retries the unit of
     * work a few times on serialization failures — so callers can express a
     * "check-then-write" invariant safely without hand-rolling retry loops.
     */
    isolationLevel?: IsolationLevel;
}
interface DatabaseService {
    /** Fetch a single record by its primary key. */
    get<T>(table: string, id: string): Promise<T | null>;
    /** Fetch the first record matching the given constraints. */
    findOne<T>(table: string, constraints: QueryConstraint[]): Promise<T | null>;
    /** Fetch records matching the given options (constraints, order, paging). */
    getAll<T>(table: string, options?: QueryOptions): Promise<T[]>;
    /** Insert a record and return the stored row. */
    create<T>(table: string, data: Record<string, unknown>): Promise<T>;
    /** Update a record by primary key and return the stored row (or null). */
    update<T>(table: string, id: string, data: Record<string, unknown>): Promise<T | null>;
    /**
     * Insert a record, doing nothing on conflict against `conflictTarget`
     * (entity field names). Returns the inserted row, or null if it already
     * existed. Idempotent.
     */
    upsert<T>(table: string, data: Record<string, unknown>, conflictTarget: string[]): Promise<T | null>;
    /**
     * Insert a record, or — on conflict against `conflictTarget` (entity field
     * names) — UPDATE every other supplied field to the new values. A single
     * atomic statement (`INSERT … ON CONFLICT DO UPDATE`), so it is race-free
     * where a read-then-write would not be. Always returns the stored row.
     */
    upsertMerge<T>(table: string, data: Record<string, unknown>, conflictTarget: string[]): Promise<T>;
    /** Delete a record by primary key. */
    delete(table: string, id: string): Promise<void>;
    /**
     * Run `work` inside a database transaction: all writes commit together or
     * roll back together (including on a thrown error). The `tx` handed to `work`
     * is a {@link DatabaseService} bound to the transaction — use it (and repos
     * built on it) for every read/write that must be atomic.
     */
    transaction<T>(work: (tx: DatabaseService) => Promise<T>, options?: TransactionOptions): Promise<T>;
}

interface LoggerService {
    info(...args: any[]): void;
    warn(...args: any[]): void;
    error(...args: any[]): void;
    debug(...args: any[]): void;
}

interface RateLimitResult {
    allowed: boolean;
    limit: number;
    remaining: number;
    resetAt: number;
    retryAfterSeconds: number;
}
interface RateLimitService {
    consume(payload: {
        key: string;
        limit: number;
        windowMs: number;
    }): Promise<RateLimitResult>;
}

/**
 * The kind of caller behind a validated access token.
 * - "user": an end user (Logto authorization-code flow).
 * - "service": another microservice (Logto machine-to-machine, added in Phase 4).
 */
type PrincipalType = "user" | "service";
/**
 * A validated, framework-agnostic caller identity derived from a Logto access
 * token. Downstream authorization decisions are made against this — never
 * against a raw token.
 */
interface Principal {
    type: PrincipalType;
    /** Logto `sub`: the user id (user tokens) or application id (service tokens). */
    subject: string;
    /** Granted scopes from the token's `scope` claim. */
    scopes: string[];
    /** OAuth client id (`client_id`), when present. */
    clientId?: string;
}
/**
 * Validates a bearer access token and resolves it to a {@link Principal}.
 * Implementations are stateless (no session store) and validate signature via
 * the identity provider's JWKS. Throws {@link TokenVerificationError} on any
 * invalid token.
 */
interface TokenVerifier {
    verify(token: string): Promise<Principal>;
}

/**
 * A participant profile as owned by Logto (the source of truth). This is a
 * read-model fetched on demand — never persisted here as authoritative data.
 * Consumers needing participant data read it through this port (or from Logto
 * directly); the registration service must not proxy or duplicate it.
 *
 * Fields mirror the legacy `AccountMetadata` (now owned by Logto): phone is the
 * identifier, names/DOB/sex are profile data, and github/discord come from the
 * social connector identities.
 */
interface ParticipantProfile {
    /** Logto user id (matches the token subject). */
    id: string;
    username: string | null;
    email: string | null;
    phone: string | null;
    /** Display name, plus the split name parts when available. */
    name: string | null;
    givenName: string | null;
    middleName: string | null;
    familyName: string | null;
    /** ISO date string (OIDC `birthdate`). */
    birthdate: string | null;
    /** OIDC `gender` (the legacy `sex`). */
    gender: string | null;
    githubUsername: string | null;
    discordId: string | null;
    avatar: string | null;
    /** Extended/custom fields stored on the Logto user. */
    customData: Record<string, unknown>;
}
/**
 * Reads participant identity/profile data from the source of truth (Logto),
 * keeping the ownership an implementation detail behind this interface.
 */
interface ParticipantDirectory {
    findById(subject: string): Promise<ParticipantProfile | null>;
    /**
     * All users whose roles grant the given API scope (e.g. `manage:scores` to
     * list judges). Resolved via the Management API's roles → scopes → users.
     */
    listByScope(scopeName: string): Promise<ParticipantProfile[]>;
}

/**
 * A social connector offered by the Logto tenant, reduced to what a first-party
 * app needs to render a "link account" affordance and start the flow.
 */
interface SocialConnectorSummary {
    /** Connector instance id — passed as `connectorId` when starting a link. */
    id: string;
    /** Stable identity key (e.g. `github`, `discord`); how identities are keyed. */
    target: string;
    name: string;
    logo: string;
    logoDark?: string;
}
/**
 * Whether self-service social linking is usable right now, plus the connectors
 * to offer. `available` folds together "Account API enabled" and "social
 * identities editable" so the client gets a single boolean.
 */
interface AccountLinkingOptions {
    available: boolean;
    connectors: SocialConnectorSummary[];
}
/**
 * Reads the Logto tenant's account-center configuration and social connectors.
 * These live on Logto's `.well-known/*` endpoints, which are **same-origin only**
 * (no CORS) — so a browser SPA on another origin can't read them directly. This
 * port lets the backend read them server-to-server and expose the result on its
 * own origin.
 */
interface AccountCenterDirectory {
    getLinkingOptions(): Promise<AccountLinkingOptions>;
}

interface ServiceHost {
    getDatabaseService: () => DatabaseService;
    getLoggerService: () => LoggerService;
    getRateLimitService: () => RateLimitService;
    getTokenVerifier: () => TokenVerifier;
    getParticipantDirectory: () => ParticipantDirectory;
    getAccountCenterDirectory: () => AccountCenterDirectory;
}

/**
 * Generic repository over the {@link DatabaseService}, parameterized by a domain
 * entity and its create-input shape. Specific repositories are built on top of
 * this (see {@link EventRepository} etc.) and extend it with domain-specific
 * queries when they need something more than the generic operations.
 */
interface GenericRepository<TEntity, TCreateInput> {
    get(id: string): Promise<TEntity | null>;
    findOne(constraints: QueryConstraint[]): Promise<TEntity | null>;
    getAll(options?: QueryOptions): Promise<TEntity[]>;
    create(data: TCreateInput): Promise<TEntity>;
    update(id: string, data: Partial<TEntity>): Promise<TEntity | null>;
    delete(id: string): Promise<void>;
}

interface CategoryRepository extends GenericRepository<Category, CreateCategoryInput> {
    listByEventType(eventTypeId: string): Promise<Category[]>;
    listByEvent(eventId: string): Promise<Category[]>;
    findByTypeAndSlug(eventTypeId: string, slug: string): Promise<Category | null>;
}

interface CriterionRepository extends GenericRepository<Criterion, CreateCriterionInput> {
    listByEvent(eventId: string): Promise<Criterion[]>;
    listByEventCategory(eventId: string, categoryId: string): Promise<Criterion[]>;
}

interface EventRepository extends GenericRepository<Event, CreateEventInput> {
    findBySlug(slug: string): Promise<Event | null>;
}

interface EventScoringConfigRepository extends GenericRepository<EventScoringConfig, CreateEventScoringConfigInput> {
    listByEvent(eventId: string): Promise<EventScoringConfig[]>;
    /** The config for an exact scope, or null. `subcategoryId` null = category-level. */
    findScope(eventId: string, categoryId: string, subcategoryId: string | null): Promise<EventScoringConfig | null>;
}

interface EventTypeRepository extends GenericRepository<EventType, CreateEventTypeInput> {
    findByName(name: string): Promise<EventType | null>;
}

interface JuryAssignmentRepository extends GenericRepository<JuryAssignment, CreateJuryAssignmentInput> {
    listByEvent(eventId: string): Promise<JuryAssignment[]>;
    listByJury(eventId: string, jurySubject: string): Promise<JuryAssignment[]>;
    /** Every assignment for a jury member across all events (their queue). */
    listBySubject(jurySubject: string): Promise<JuryAssignment[]>;
}

interface ParticipantGroupRepository extends GenericRepository<ParticipantGroup, CreateParticipantGroupInput> {
    listByEventCategory(eventId: string, categoryId: string): Promise<ParticipantGroup[]>;
    /** Find a group by its external id within an event (for idempotent imports). */
    findByExternalId(eventId: string, externalId: string): Promise<ParticipantGroup | null>;
}

/**
 * Local, non-authoritative reference to a participant known to this domain.
 * Holds ONLY the Logto subject (a foreign reference) plus onboarding
 * timestamps — deliberately no profile data. Profile data is owned by Logto and
 * read through the ParticipantDirectory port.
 */
interface ParticipantReference {
    logtoSubject: string;
    /**
     * Global 5-digit participant id — unique across participants and stable for a
     * person across every event. `null` until their first registration allocates
     * one (see {@link ParticipantRepository.ensureCode}).
     */
    code: string | null;
    createdAt: Date;
    updatedAt: Date;
}
interface CreateParticipantInput {
    logtoSubject: string;
}
interface ParticipantRepository extends GenericRepository<ParticipantReference, CreateParticipantInput> {
    /** Idempotently record that a Logto subject has onboarded into this domain. */
    ensure(logtoSubject: string): Promise<void>;
    exists(logtoSubject: string): Promise<boolean>;
    findBySubject(logtoSubject: string): Promise<ParticipantReference | null>;
    /**
     * Return the participant's global 5-digit code, allocating a unique one on
     * first call (idempotent thereafter). The participant row must already exist
     * (provisioning ensures it). Run inside a transaction when the caller also
     * writes dependent rows (e.g. registration).
     */
    ensureCode(logtoSubject: string): Promise<string>;
}

interface PhaseRepository extends GenericRepository<Phase, CreatePhaseInput> {
    listByEvent(eventId: string): Promise<Phase[]>;
}

interface RegistrationRepository extends GenericRepository<Registration, CreateRegistrationInput> {
    findBySubjectAndEvent(logtoSubject: string, eventId: string): Promise<Registration | null>;
    listByEvent(eventId: string): Promise<Registration[]>;
    listBySubject(logtoSubject: string): Promise<Registration[]>;
    updateStatus(id: string, status: RegistrationStatus): Promise<Registration | null>;
}

interface SchoolTypeRepository extends GenericRepository<SchoolType, CreateSchoolTypeInput> {
    findByName(name: string): Promise<SchoolType | null>;
}
interface SchoolCity {
    settlement: string;
    region: string;
}
interface SchoolRepository extends GenericRepository<School, CreateSchoolInput> {
    listByRegion(region: string): Promise<School[]>;
    listByCity(settlement: string): Promise<School[]>;
    /** Distinct { settlement, region } pairs, ordered by settlement. */
    listCities(): Promise<SchoolCity[]>;
}

interface ScoreRepository extends GenericRepository<Score, CreateScoreInput> {
    /** The score for an exact (registration, criterion, jury) key, or null. */
    findByKey(registrationId: string, criterionId: string, jurySubject: string): Promise<Score | null>;
    /** All scores for a registration (every jury, every criterion). */
    listByRegistration(registrationId: string): Promise<Score[]>;
    /** Scores for a set of registrations (fed to the scoring engine). */
    listByRegistrationIds(registrationIds: string[]): Promise<Score[]>;
    /** Insert, or update value/isFinished/source, on the unique key. */
    upsertScore(input: CreateScoreInput): Promise<Score>;
}

interface SubcategoryRepository extends GenericRepository<Subcategory, CreateSubcategoryInput> {
    listByCategory(categoryId: string): Promise<Subcategory[]>;
}

/**
 * The full set of repositories, all bound to the SAME transaction. A use case
 * that must write several rows atomically receives one of these (via
 * {@link UnitOfWork.run}) instead of individually-injected repositories.
 *
 * Every use case's own `Dependencies` shape is a structural subset of this, so
 * an existing use case can be called with a scope unchanged — the transaction
 * is an orchestration concern the use case need not know about.
 */
interface TransactionScope {
    eventTypeRepository: EventTypeRepository;
    eventRepository: EventRepository;
    categoryRepository: CategoryRepository;
    subcategoryRepository: SubcategoryRepository;
    registrationRepository: RegistrationRepository;
    participantRepository: ParticipantRepository;
    schoolRepository: SchoolRepository;
    schoolTypeRepository: SchoolTypeRepository;
    scoreRepository: ScoreRepository;
    criterionRepository: CriterionRepository;
    phaseRepository: PhaseRepository;
    eventScoringConfigRepository: EventScoringConfigRepository;
    juryAssignmentRepository: JuryAssignmentRepository;
    participantGroupRepository: ParticipantGroupRepository;
}
/**
 * Atomic unit of work. `run` executes `work` inside a single transaction with
 * a transaction-bound {@link TransactionScope}; everything commits together or
 * rolls back together (including on a thrown error). With
 * `isolationLevel: "serializable"` the work is also retried a few times on
 * serialization failures, so read-then-write invariants (e.g. an examiner cap)
 * hold under concurrency.
 */
interface UnitOfWork {
    run<T>(work: (scope: TransactionScope) => Promise<T>, options?: TransactionOptions): Promise<T>;
}

interface RepositoryHost {
    getEventTypeRepository(databaseService: DatabaseService): EventTypeRepository;
    getEventRepository(databaseService: DatabaseService): EventRepository;
    getCategoryRepository(databaseService: DatabaseService): CategoryRepository;
    getSubcategoryRepository(databaseService: DatabaseService): SubcategoryRepository;
    getRegistrationRepository(databaseService: DatabaseService): RegistrationRepository;
    getParticipantRepository(databaseService: DatabaseService): ParticipantRepository;
    getSchoolRepository(databaseService: DatabaseService): SchoolRepository;
    getSchoolTypeRepository(databaseService: DatabaseService): SchoolTypeRepository;
    getScoreRepository(databaseService: DatabaseService): ScoreRepository;
    getCriterionRepository(databaseService: DatabaseService): CriterionRepository;
    getPhaseRepository(databaseService: DatabaseService): PhaseRepository;
    getEventScoringConfigRepository(databaseService: DatabaseService): EventScoringConfigRepository;
    getJuryAssignmentRepository(databaseService: DatabaseService): JuryAssignmentRepository;
    getParticipantGroupRepository(databaseService: DatabaseService): ParticipantGroupRepository;
}

/** Where the caller stands on a participant: nothing, a draft, or finished. */
type ScoringState = "todo" | "draft" | "finished";

interface ServerDependencies {
    serviceHost: ServiceHost;
    repositoryHost: RepositoryHost;
    databaseService: DatabaseService;
    unitOfWork: UnitOfWork;
    loggerService: LoggerService;
    rateLimitService: RateLimitService;
    tokenVerifier: TokenVerifier;
    participantDirectory: ParticipantDirectory;
    eventTypeRepository: EventTypeRepository;
    eventRepository: EventRepository;
    categoryRepository: CategoryRepository;
    subcategoryRepository: SubcategoryRepository;
    registrationRepository: RegistrationRepository;
    participantRepository: ParticipantRepository;
    schoolRepository: SchoolRepository;
    schoolTypeRepository: SchoolTypeRepository;
    scoreRepository: ScoreRepository;
    criterionRepository: CriterionRepository;
    phaseRepository: PhaseRepository;
    eventScoringConfigRepository: EventScoringConfigRepository;
    juryAssignmentRepository: JuryAssignmentRepository;
    participantGroupRepository: ParticipantGroupRepository;
}

interface RequestContext {
    requestId: string;
    startedAt: number;
}
interface AppEnv {
    Variables: {
        requestContext: RequestContext;
        principal: Principal;
    };
}

/**
 * Builds the REST API sub-app as a single chained expression so its full route
 * schema is captured in the return type. That inferred type is exported as
 * {@link ApiType} and consumed by the frontend's Hono RPC client — chaining is
 * what lets the client stay in sync with the routes here at the type level.
 * (Global middleware is applied before the routes, exactly as at runtime.)
 */
declare function buildApiApp(dependencies: ServerDependencies): hono_hono_base.HonoBase<AppEnv, hono_types.BlankSchema | hono_types.MergeSchemaPath<{
    "/health": {
        $get: {
            input: {};
            output: {
                status: "UP";
                commit: string;
                compiledAt: string;
                source: string;
                startTime: string;
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
}, "/"> | hono_types.MergeSchemaPath<{
    "/me": {
        $get: {
            input: {};
            output: {
                principal: {
                    type: PrincipalType;
                    subject: string;
                    scopes: string[];
                    clientId?: string | undefined;
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/me/profile": {
        $get: {
            input: {};
            output: {
                message: string;
            };
            outputFormat: "json";
            status: 404;
        } | {
            input: {};
            output: {
                profile: {
                    id: string;
                    username: string | null;
                    email: string | null;
                    phone: string | null;
                    name: string | null;
                    givenName: string | null;
                    middleName: string | null;
                    familyName: string | null;
                    birthdate: string | null;
                    gender: string | null;
                    githubUsername: string | null;
                    discordId: string | null;
                    avatar: string | null;
                    customData: {
                        [x: string]: hono_utils_types.JSONValue;
                    };
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/me/account/linking": {
        $get: {
            input: {};
            output: {
                linking: {
                    available: boolean;
                    connectors: {
                        id: string;
                        target: string;
                        name: string;
                        logo: string;
                        logoDark?: string | undefined;
                    }[];
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
}, "/"> | hono_types.MergeSchemaPath<{
    "/event-types": {
        $get: {
            input: {};
            output: {
                eventTypes: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    name: string;
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/event-types": {
        $post: {
            input: {
                json: {
                    name: string;
                };
            };
            output: {
                eventType: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    name: string;
                };
            };
            outputFormat: "json";
            status: 201;
        };
    };
} & {
    "/event-types/:id": {
        $patch: {
            input: {
                json: {
                    name?: string | undefined;
                };
            } & {
                param: {
                    id: string;
                };
            };
            output: {
                message: string;
            };
            outputFormat: "json";
            status: 404;
        } | {
            input: {
                json: {
                    name?: string | undefined;
                };
            } & {
                param: {
                    id: string;
                };
            };
            output: {
                eventType: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    name: string;
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/event-types/:id": {
        $delete: {
            input: {
                param: {
                    id: string;
                };
            };
            output: null;
            outputFormat: "body";
            status: 204;
        };
    };
} & {
    "/event-types/:typeId/categories": {
        $get: {
            input: {
                param: {
                    typeId: string;
                };
            };
            output: {
                categories: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    eventTypeId: string | null;
                    eventId: string | null;
                    name: string;
                    slug: string;
                    scoreTemplate: {
                        criteria: {
                            label: string;
                            maxPoints: number;
                            computed: boolean;
                            minScore?: number | null | undefined;
                        }[];
                    } | null;
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/event-types/:typeId/categories": {
        $post: {
            input: {
                json: {
                    name: string;
                    scoreTemplate?: {
                        criteria: {
                            label: string;
                            maxPoints: number;
                            computed: boolean;
                            minScore?: number | null | undefined;
                        }[];
                    } | null | undefined;
                };
            } & {
                param: {
                    typeId: string;
                };
            };
            output: {
                category: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    eventTypeId: string | null;
                    eventId: string | null;
                    name: string;
                    slug: string;
                    scoreTemplate: {
                        criteria: {
                            label: string;
                            maxPoints: number;
                            computed: boolean;
                            minScore?: number | null | undefined;
                        }[];
                    } | null;
                };
            };
            outputFormat: "json";
            status: 201;
        };
    };
}, "/"> | hono_types.MergeSchemaPath<{
    "/events": {
        $get: {
            input: {};
            output: {
                events: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    name: string;
                    slug: string;
                    eventTypeId: string | null;
                    status: "draft" | "open" | "closed";
                    startsAt: string | null;
                    endsAt: string | null;
                    registrationOpensAt: string | null;
                    registrationClosesAt: string | null;
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:id": {
        $get: {
            input: {
                param: {
                    id: string;
                };
            };
            output: {
                message: string;
            };
            outputFormat: "json";
            status: 404;
        } | {
            input: {
                param: {
                    id: string;
                };
            };
            output: {
                event: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    name: string;
                    slug: string;
                    eventTypeId: string | null;
                    status: "draft" | "open" | "closed";
                    startsAt: string | null;
                    endsAt: string | null;
                    registrationOpensAt: string | null;
                    registrationClosesAt: string | null;
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/categories": {
        $get: {
            input: {
                query: {
                    scope?: "own" | undefined;
                };
            } & {
                param: {
                    eventId: string;
                };
            };
            output: {
                categories: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    eventTypeId: string | null;
                    eventId: string | null;
                    name: string;
                    slug: string;
                    scoreTemplate: {
                        criteria: {
                            label: string;
                            maxPoints: number;
                            computed: boolean;
                            minScore?: number | null | undefined;
                        }[];
                    } | null;
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/admin/events": {
        $get: {
            input: {};
            output: {
                events: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    name: string;
                    slug: string;
                    eventTypeId: string | null;
                    status: "draft" | "open" | "closed";
                    startsAt: string | null;
                    endsAt: string | null;
                    registrationOpensAt: string | null;
                    registrationClosesAt: string | null;
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events": {
        $post: {
            input: {
                json: {
                    name: string;
                    startsAt: unknown;
                    endsAt: unknown;
                    status?: "draft" | "open" | "closed" | undefined;
                    eventTypeId?: string | null | undefined;
                    registrationOpensAt?: unknown;
                    registrationClosesAt?: unknown;
                };
            };
            output: {
                event: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    name: string;
                    slug: string;
                    eventTypeId: string | null;
                    status: "draft" | "open" | "closed";
                    startsAt: string | null;
                    endsAt: string | null;
                    registrationOpensAt: string | null;
                    registrationClosesAt: string | null;
                };
            };
            outputFormat: "json";
            status: 201;
        };
    };
} & {
    "/events/:id": {
        $patch: {
            input: {
                json: {
                    name?: string | undefined;
                    eventTypeId?: string | null | undefined;
                    status?: "draft" | "open" | "closed" | undefined;
                    startsAt?: unknown;
                    endsAt?: unknown;
                    registrationOpensAt?: unknown;
                    registrationClosesAt?: unknown;
                };
            } & {
                param: {
                    id: string;
                };
            };
            output: {
                message: string;
            };
            outputFormat: "json";
            status: 404;
        } | {
            input: {
                json: {
                    name?: string | undefined;
                    eventTypeId?: string | null | undefined;
                    status?: "draft" | "open" | "closed" | undefined;
                    startsAt?: unknown;
                    endsAt?: unknown;
                    registrationOpensAt?: unknown;
                    registrationClosesAt?: unknown;
                };
            } & {
                param: {
                    id: string;
                };
            };
            output: {
                event: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    name: string;
                    slug: string;
                    eventTypeId: string | null;
                    status: "draft" | "open" | "closed";
                    startsAt: string | null;
                    endsAt: string | null;
                    registrationOpensAt: string | null;
                    registrationClosesAt: string | null;
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:id": {
        $delete: {
            input: {
                param: {
                    id: string;
                };
            };
            output: null;
            outputFormat: "body";
            status: 204;
        };
    };
} & {
    "/events/:eventId/categories": {
        $post: {
            input: {
                json: {
                    name: string;
                    scoreTemplate?: {
                        criteria: {
                            label: string;
                            maxPoints: number;
                            computed: boolean;
                            minScore?: number | null | undefined;
                        }[];
                    } | null | undefined;
                };
            } & {
                param: {
                    eventId: string;
                };
            };
            output: {
                category: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    eventTypeId: string | null;
                    eventId: string | null;
                    name: string;
                    slug: string;
                    scoreTemplate: {
                        criteria: {
                            label: string;
                            maxPoints: number;
                            computed: boolean;
                            minScore?: number | null | undefined;
                        }[];
                    } | null;
                };
            };
            outputFormat: "json";
            status: 201;
        };
    };
} & {
    "/events/:eventId/categories/copy-defaults": {
        $post: {
            input: {
                param: {
                    eventId: string;
                };
            };
            output: {
                categories: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    eventTypeId: string | null;
                    eventId: string | null;
                    name: string;
                    slug: string;
                    scoreTemplate: {
                        criteria: {
                            label: string;
                            maxPoints: number;
                            computed: boolean;
                            minScore?: number | null | undefined;
                        }[];
                    } | null;
                }[];
            };
            outputFormat: "json";
            status: 201;
        };
    };
}, "/"> | hono_types.MergeSchemaPath<{
    "/categories/:id": {
        $patch: {
            input: {
                json: {
                    name?: string | undefined;
                    scoreTemplate?: {
                        criteria: {
                            label: string;
                            maxPoints: number;
                            computed: boolean;
                            minScore?: number | null | undefined;
                        }[];
                    } | null | undefined;
                };
            } & {
                param: {
                    id: string;
                };
            };
            output: {
                message: string;
            };
            outputFormat: "json";
            status: 404;
        } | {
            input: {
                json: {
                    name?: string | undefined;
                    scoreTemplate?: {
                        criteria: {
                            label: string;
                            maxPoints: number;
                            computed: boolean;
                            minScore?: number | null | undefined;
                        }[];
                    } | null | undefined;
                };
            } & {
                param: {
                    id: string;
                };
            };
            output: {
                category: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    eventTypeId: string | null;
                    eventId: string | null;
                    name: string;
                    slug: string;
                    scoreTemplate: {
                        criteria: {
                            label: string;
                            maxPoints: number;
                            computed: boolean;
                            minScore?: number | null | undefined;
                        }[];
                    } | null;
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/categories/:id": {
        $delete: {
            input: {
                param: {
                    id: string;
                };
            };
            output: null;
            outputFormat: "body";
            status: 204;
        };
    };
} & {
    "/categories/:categoryId/subcategories": {
        $get: {
            input: {
                param: {
                    categoryId: string;
                };
            };
            output: {
                subcategories: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    categoryId: string;
                    name: string;
                    minGrade: number | null;
                    maxGrade: number | null;
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/categories/:categoryId/subcategories": {
        $post: {
            input: {
                json: {
                    name: string;
                    minGrade?: number | null | undefined;
                    maxGrade?: number | null | undefined;
                };
            } & {
                param: {
                    categoryId: string;
                };
            };
            output: {
                subcategory: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    categoryId: string;
                    name: string;
                    minGrade: number | null;
                    maxGrade: number | null;
                };
            };
            outputFormat: "json";
            status: 201;
        };
    };
} & {
    "/subcategories/:id": {
        $patch: {
            input: {
                json: {
                    name?: string | undefined;
                    minGrade?: number | null | undefined;
                    maxGrade?: number | null | undefined;
                };
            } & {
                param: {
                    id: string;
                };
            };
            output: {
                message: string;
            };
            outputFormat: "json";
            status: 404;
        } | {
            input: {
                json: {
                    name?: string | undefined;
                    minGrade?: number | null | undefined;
                    maxGrade?: number | null | undefined;
                };
            } & {
                param: {
                    id: string;
                };
            };
            output: {
                subcategory: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    categoryId: string;
                    name: string;
                    minGrade: number | null;
                    maxGrade: number | null;
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/subcategories/:id": {
        $delete: {
            input: {
                param: {
                    id: string;
                };
            };
            output: null;
            outputFormat: "body";
            status: 204;
        };
    };
}, "/"> | hono_types.MergeSchemaPath<{
    "/events/:eventId/registrations": {
        $post: {
            input: {
                json: {
                    participationRole: "student" | "teacher" | "director" | "parent" | "chaperone";
                    categoryId?: string | null | undefined;
                    subcategoryId?: string | null | undefined;
                    grade?: number | null | undefined;
                    schoolId?: string | null | undefined;
                    region?: string | null | undefined;
                    settlement?: string | null | undefined;
                    diet?: "omnivore" | "no_pork" | "vegetarian" | null | undefined;
                    tshirtSize?: "xs" | "s" | "m" | "l" | "xl" | "xxl" | null | undefined;
                    transportationType?: "personal" | "organized_sofia" | "organized_plovdiv" | null | undefined;
                    transportationDetails?: string | null | undefined;
                    accommodationType?: "personal" | "organized" | null | undefined;
                    benefactorType?: "personal" | "school" | "organization" | "none" | null | undefined;
                    benefactorDetails?: string | null | undefined;
                    benefactorEik?: string | null | undefined;
                    benefactorCompanyName?: string | null | undefined;
                    guardianSubject?: string | null | undefined;
                };
            } & {
                param: {
                    eventId: string;
                };
            };
            output: {
                registration: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    code: string;
                    logtoSubject: string;
                    eventId: string;
                    participationRole: "student" | "teacher" | "director" | "parent" | "chaperone";
                    categoryId: string | null;
                    subcategoryId: string | null;
                    grade: number | null;
                    schoolId: string | null;
                    participantGroupId: string | null;
                    region: string | null;
                    settlement: string | null;
                    diet: "omnivore" | "no_pork" | "vegetarian" | null;
                    tshirtSize: "xs" | "s" | "m" | "l" | "xl" | "xxl" | null;
                    transportationType: "personal" | "organized_sofia" | "organized_plovdiv" | null;
                    transportationDetails: string | null;
                    accommodationType: "personal" | "organized" | null;
                    benefactorType: "personal" | "school" | "organization" | "none" | null;
                    benefactorDetails: string | null;
                    benefactorEik: string | null;
                    benefactorCompanyName: string | null;
                    guardianSubject: string | null;
                    attended: boolean;
                    status: "confirmed" | "cancelled" | "waitlisted";
                };
            };
            outputFormat: "json";
            status: 201;
        };
    };
} & {
    "/events/:eventId/registrations/me": {
        $get: {
            input: {
                param: {
                    eventId: string;
                };
            };
            output: {
                message: string;
            };
            outputFormat: "json";
            status: 404;
        } | {
            input: {
                param: {
                    eventId: string;
                };
            };
            output: {
                registration: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    code: string;
                    logtoSubject: string;
                    eventId: string;
                    participationRole: "student" | "teacher" | "director" | "parent" | "chaperone";
                    categoryId: string | null;
                    subcategoryId: string | null;
                    grade: number | null;
                    schoolId: string | null;
                    participantGroupId: string | null;
                    region: string | null;
                    settlement: string | null;
                    diet: "omnivore" | "no_pork" | "vegetarian" | null;
                    tshirtSize: "xs" | "s" | "m" | "l" | "xl" | "xxl" | null;
                    transportationType: "personal" | "organized_sofia" | "organized_plovdiv" | null;
                    transportationDetails: string | null;
                    accommodationType: "personal" | "organized" | null;
                    benefactorType: "personal" | "school" | "organization" | "none" | null;
                    benefactorDetails: string | null;
                    benefactorEik: string | null;
                    benefactorCompanyName: string | null;
                    guardianSubject: string | null;
                    attended: boolean;
                    status: "confirmed" | "cancelled" | "waitlisted";
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/registrations/me": {
        $patch: {
            input: {
                json: {
                    participationRole?: "student" | "teacher" | "director" | "parent" | "chaperone" | undefined;
                    categoryId?: string | null | undefined;
                    subcategoryId?: string | null | undefined;
                    grade?: number | null | undefined;
                    schoolId?: string | null | undefined;
                    region?: string | null | undefined;
                    settlement?: string | null | undefined;
                    diet?: "omnivore" | "no_pork" | "vegetarian" | null | undefined;
                    tshirtSize?: "xs" | "s" | "m" | "l" | "xl" | "xxl" | null | undefined;
                    transportationType?: "personal" | "organized_sofia" | "organized_plovdiv" | null | undefined;
                    transportationDetails?: string | null | undefined;
                    accommodationType?: "personal" | "organized" | null | undefined;
                    benefactorType?: "personal" | "school" | "organization" | "none" | null | undefined;
                    benefactorDetails?: string | null | undefined;
                    benefactorEik?: string | null | undefined;
                    benefactorCompanyName?: string | null | undefined;
                    guardianSubject?: string | null | undefined;
                };
            } & {
                param: {
                    eventId: string;
                };
            };
            output: {
                message: string;
            };
            outputFormat: "json";
            status: 404;
        } | {
            input: {
                json: {
                    participationRole?: "student" | "teacher" | "director" | "parent" | "chaperone" | undefined;
                    categoryId?: string | null | undefined;
                    subcategoryId?: string | null | undefined;
                    grade?: number | null | undefined;
                    schoolId?: string | null | undefined;
                    region?: string | null | undefined;
                    settlement?: string | null | undefined;
                    diet?: "omnivore" | "no_pork" | "vegetarian" | null | undefined;
                    tshirtSize?: "xs" | "s" | "m" | "l" | "xl" | "xxl" | null | undefined;
                    transportationType?: "personal" | "organized_sofia" | "organized_plovdiv" | null | undefined;
                    transportationDetails?: string | null | undefined;
                    accommodationType?: "personal" | "organized" | null | undefined;
                    benefactorType?: "personal" | "school" | "organization" | "none" | null | undefined;
                    benefactorDetails?: string | null | undefined;
                    benefactorEik?: string | null | undefined;
                    benefactorCompanyName?: string | null | undefined;
                    guardianSubject?: string | null | undefined;
                };
            } & {
                param: {
                    eventId: string;
                };
            };
            output: {
                registration: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    code: string;
                    logtoSubject: string;
                    eventId: string;
                    participationRole: "student" | "teacher" | "director" | "parent" | "chaperone";
                    categoryId: string | null;
                    subcategoryId: string | null;
                    grade: number | null;
                    schoolId: string | null;
                    participantGroupId: string | null;
                    region: string | null;
                    settlement: string | null;
                    diet: "omnivore" | "no_pork" | "vegetarian" | null;
                    tshirtSize: "xs" | "s" | "m" | "l" | "xl" | "xxl" | null;
                    transportationType: "personal" | "organized_sofia" | "organized_plovdiv" | null;
                    transportationDetails: string | null;
                    accommodationType: "personal" | "organized" | null;
                    benefactorType: "personal" | "school" | "organization" | "none" | null;
                    benefactorDetails: string | null;
                    benefactorEik: string | null;
                    benefactorCompanyName: string | null;
                    guardianSubject: string | null;
                    attended: boolean;
                    status: "confirmed" | "cancelled" | "waitlisted";
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/registrations/me": {
        $delete: {
            input: {
                param: {
                    eventId: string;
                };
            };
            output: null;
            outputFormat: "body";
            status: 204;
        } | {
            input: {
                param: {
                    eventId: string;
                };
            };
            output: {
                message: string;
            };
            outputFormat: "json";
            status: 404;
        };
    };
} & {
    "/registrations/:id": {
        $get: {
            input: {
                param: {
                    id: string;
                };
            };
            output: {
                message: string;
            };
            outputFormat: "json";
            status: 404;
        } | {
            input: {
                param: {
                    id: string;
                };
            };
            output: {
                registration: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    code: string;
                    logtoSubject: string;
                    eventId: string;
                    participationRole: "student" | "teacher" | "director" | "parent" | "chaperone";
                    categoryId: string | null;
                    subcategoryId: string | null;
                    grade: number | null;
                    schoolId: string | null;
                    participantGroupId: string | null;
                    region: string | null;
                    settlement: string | null;
                    diet: "omnivore" | "no_pork" | "vegetarian" | null;
                    tshirtSize: "xs" | "s" | "m" | "l" | "xl" | "xxl" | null;
                    transportationType: "personal" | "organized_sofia" | "organized_plovdiv" | null;
                    transportationDetails: string | null;
                    accommodationType: "personal" | "organized" | null;
                    benefactorType: "personal" | "school" | "organization" | "none" | null;
                    benefactorDetails: string | null;
                    benefactorEik: string | null;
                    benefactorCompanyName: string | null;
                    guardianSubject: string | null;
                    attended: boolean;
                    status: "confirmed" | "cancelled" | "waitlisted";
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/registrations/:id": {
        $patch: {
            input: {
                json: {
                    participationRole?: "student" | "teacher" | "director" | "parent" | "chaperone" | undefined;
                    categoryId?: string | null | undefined;
                    subcategoryId?: string | null | undefined;
                    grade?: number | null | undefined;
                    schoolId?: string | null | undefined;
                    region?: string | null | undefined;
                    settlement?: string | null | undefined;
                    diet?: "omnivore" | "no_pork" | "vegetarian" | null | undefined;
                    tshirtSize?: "xs" | "s" | "m" | "l" | "xl" | "xxl" | null | undefined;
                    transportationType?: "personal" | "organized_sofia" | "organized_plovdiv" | null | undefined;
                    transportationDetails?: string | null | undefined;
                    accommodationType?: "personal" | "organized" | null | undefined;
                    benefactorType?: "personal" | "school" | "organization" | "none" | null | undefined;
                    benefactorDetails?: string | null | undefined;
                    benefactorEik?: string | null | undefined;
                    benefactorCompanyName?: string | null | undefined;
                    guardianSubject?: string | null | undefined;
                    status?: "confirmed" | "cancelled" | "waitlisted" | undefined;
                    attended?: boolean | undefined;
                };
            } & {
                param: {
                    id: string;
                };
            };
            output: {
                message: string;
            };
            outputFormat: "json";
            status: 404;
        } | {
            input: {
                json: {
                    participationRole?: "student" | "teacher" | "director" | "parent" | "chaperone" | undefined;
                    categoryId?: string | null | undefined;
                    subcategoryId?: string | null | undefined;
                    grade?: number | null | undefined;
                    schoolId?: string | null | undefined;
                    region?: string | null | undefined;
                    settlement?: string | null | undefined;
                    diet?: "omnivore" | "no_pork" | "vegetarian" | null | undefined;
                    tshirtSize?: "xs" | "s" | "m" | "l" | "xl" | "xxl" | null | undefined;
                    transportationType?: "personal" | "organized_sofia" | "organized_plovdiv" | null | undefined;
                    transportationDetails?: string | null | undefined;
                    accommodationType?: "personal" | "organized" | null | undefined;
                    benefactorType?: "personal" | "school" | "organization" | "none" | null | undefined;
                    benefactorDetails?: string | null | undefined;
                    benefactorEik?: string | null | undefined;
                    benefactorCompanyName?: string | null | undefined;
                    guardianSubject?: string | null | undefined;
                    status?: "confirmed" | "cancelled" | "waitlisted" | undefined;
                    attended?: boolean | undefined;
                };
            } & {
                param: {
                    id: string;
                };
            };
            output: {
                registration: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    code: string;
                    logtoSubject: string;
                    eventId: string;
                    participationRole: "student" | "teacher" | "director" | "parent" | "chaperone";
                    categoryId: string | null;
                    subcategoryId: string | null;
                    grade: number | null;
                    schoolId: string | null;
                    participantGroupId: string | null;
                    region: string | null;
                    settlement: string | null;
                    diet: "omnivore" | "no_pork" | "vegetarian" | null;
                    tshirtSize: "xs" | "s" | "m" | "l" | "xl" | "xxl" | null;
                    transportationType: "personal" | "organized_sofia" | "organized_plovdiv" | null;
                    transportationDetails: string | null;
                    accommodationType: "personal" | "organized" | null;
                    benefactorType: "personal" | "school" | "organization" | "none" | null;
                    benefactorDetails: string | null;
                    benefactorEik: string | null;
                    benefactorCompanyName: string | null;
                    guardianSubject: string | null;
                    attended: boolean;
                    status: "confirmed" | "cancelled" | "waitlisted";
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/registrations": {
        $get: {
            input: {
                param: {
                    eventId: string;
                };
            };
            output: {
                registrations: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    code: string;
                    logtoSubject: string;
                    eventId: string;
                    participationRole: "student" | "teacher" | "director" | "parent" | "chaperone";
                    categoryId: string | null;
                    subcategoryId: string | null;
                    grade: number | null;
                    schoolId: string | null;
                    participantGroupId: string | null;
                    region: string | null;
                    settlement: string | null;
                    diet: "omnivore" | "no_pork" | "vegetarian" | null;
                    tshirtSize: "xs" | "s" | "m" | "l" | "xl" | "xxl" | null;
                    transportationType: "personal" | "organized_sofia" | "organized_plovdiv" | null;
                    transportationDetails: string | null;
                    accommodationType: "personal" | "organized" | null;
                    benefactorType: "personal" | "school" | "organization" | "none" | null;
                    benefactorDetails: string | null;
                    benefactorEik: string | null;
                    benefactorCompanyName: string | null;
                    guardianSubject: string | null;
                    attended: boolean;
                    status: "confirmed" | "cancelled" | "waitlisted";
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/participants": {
        $get: {
            input: {
                param: {
                    eventId: string;
                };
            };
            output: {
                participants: {
                    registration: {
                        id: string;
                        createdAt: string;
                        updatedAt: string;
                        code: string;
                        logtoSubject: string;
                        eventId: string;
                        participationRole: "student" | "teacher" | "director" | "parent" | "chaperone";
                        categoryId: string | null;
                        subcategoryId: string | null;
                        grade: number | null;
                        schoolId: string | null;
                        participantGroupId: string | null;
                        region: string | null;
                        settlement: string | null;
                        diet: "omnivore" | "no_pork" | "vegetarian" | null;
                        tshirtSize: "xs" | "s" | "m" | "l" | "xl" | "xxl" | null;
                        transportationType: "personal" | "organized_sofia" | "organized_plovdiv" | null;
                        transportationDetails: string | null;
                        accommodationType: "personal" | "organized" | null;
                        benefactorType: "personal" | "school" | "organization" | "none" | null;
                        benefactorDetails: string | null;
                        benefactorEik: string | null;
                        benefactorCompanyName: string | null;
                        guardianSubject: string | null;
                        attended: boolean;
                        status: "confirmed" | "cancelled" | "waitlisted";
                    };
                    participant: {
                        id: string;
                        username: string | null;
                        email: string | null;
                        phone: string | null;
                        name: string | null;
                        givenName: string | null;
                        middleName: string | null;
                        familyName: string | null;
                        birthdate: string | null;
                        gender: string | null;
                        githubUsername: string | null;
                        discordId: string | null;
                        avatar: string | null;
                        customData: {
                            [x: string]: hono_utils_types.JSONValue;
                        };
                    } | null;
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
}, "/"> | hono_types.MergeSchemaPath<{
    "/schools/cities": {
        $get: {
            input: {};
            output: {
                cities: {
                    settlement: string;
                    region: string;
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/schools": {
        $get: {
            input: {
                query: {
                    region?: string | undefined;
                    city?: string | undefined;
                };
            };
            output: {
                schools: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    fullName: string;
                    shortName: string | null;
                    region: string;
                    settlement: string;
                    ownership: "municipal" | "state" | "private" | "spiritual" | "international_contract";
                    operationStatus: "active" | "temporarily_inactive" | "inactive";
                    typeId: string;
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
}, "/"> | hono_types.MergeSchemaPath<{
    "/me/scoring-queue": {
        $get: {
            input: {};
            output: {
                events: {
                    eventId: string;
                    eventName: string;
                    eventSlug: string;
                    participants: {
                        registrationId: string;
                        code: string;
                        categoryId: string | null;
                        categoryName: string | null;
                        subcategoryId: string | null;
                        subcategoryName: string | null;
                        state: ScoringState;
                    }[];
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/registrations/:registrationId/scoring": {
        $get: {
            input: {
                param: {
                    registrationId: string;
                };
            };
            output: {
                criteria: {
                    id: string;
                    name: string;
                    maxPoints: number;
                }[];
                pointStep: number;
                maxExaminers: number;
                myScores: {
                    criterionId: string;
                    value: number;
                    isFinished: boolean;
                }[];
                finishedByMe: boolean;
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/registrations/:registrationId/my-scores": {
        $get: {
            input: {
                param: {
                    registrationId: string;
                };
            };
            output: {
                scores: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    registrationId: string;
                    criterionId: string;
                    jurySubject: string;
                    value: number;
                    isFinished: boolean;
                    source: "jury" | "automatic" | "moodle";
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/registrations/:registrationId/scores": {
        $post: {
            input: {
                json: {
                    scores: {
                        criterionId: string;
                        value: number;
                    }[];
                };
            } & {
                param: {
                    registrationId: string;
                };
            };
            output: {
                scores: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    registrationId: string;
                    criterionId: string;
                    jurySubject: string;
                    value: number;
                    isFinished: boolean;
                    source: "jury" | "automatic" | "moodle";
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/registrations/:registrationId/scores/finish": {
        $post: {
            input: {
                param: {
                    registrationId: string;
                };
            };
            output: {
                scores: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    registrationId: string;
                    criterionId: string;
                    jurySubject: string;
                    value: number;
                    isFinished: boolean;
                    source: "jury" | "automatic" | "moodle";
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
}, "/"> | hono_types.MergeSchemaPath<{
    "/judges": {
        $get: {
            input: {};
            output: {
                judges: {
                    subject: string;
                    name: string | null;
                    email: string | null;
                    username: string | null;
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/phases": {
        $get: {
            input: {
                param: {
                    eventId: string;
                };
            };
            output: {
                phases: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    eventId: string;
                    slug: string;
                    name: string;
                    order: number;
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/phases": {
        $post: {
            input: {
                json: {
                    name: string;
                    slug: string;
                    order?: number | undefined;
                };
            } & {
                param: {
                    eventId: string;
                };
            };
            output: {
                phase: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    eventId: string;
                    slug: string;
                    name: string;
                    order: number;
                };
            };
            outputFormat: "json";
            status: 201;
        };
    };
} & {
    "/phases/:id": {
        $patch: {
            input: {
                json: {
                    slug?: string | undefined;
                    name?: string | undefined;
                    order?: number | undefined;
                };
            } & {
                param: {
                    id: string;
                };
            };
            output: {
                message: string;
            };
            outputFormat: "json";
            status: 404;
        } | {
            input: {
                json: {
                    slug?: string | undefined;
                    name?: string | undefined;
                    order?: number | undefined;
                };
            } & {
                param: {
                    id: string;
                };
            };
            output: {
                phase: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    eventId: string;
                    slug: string;
                    name: string;
                    order: number;
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/phases/:id": {
        $delete: {
            input: {
                param: {
                    id: string;
                };
            };
            output: null;
            outputFormat: "body";
            status: 204;
        };
    };
} & {
    "/events/:eventId/criteria": {
        $get: {
            input: {
                param: {
                    eventId: string;
                };
            };
            output: {
                criteria: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    eventId: string;
                    categoryId: string;
                    subcategoryId: string | null;
                    phaseId: string | null;
                    name: string;
                    maxPoints: number;
                    isAutomatic: boolean;
                    position: number;
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/criteria": {
        $post: {
            input: {
                json: {
                    name: string;
                    maxPoints: number;
                    categoryId: string;
                    subcategoryId?: string | null | undefined;
                    phaseId?: string | null | undefined;
                    isAutomatic?: boolean | undefined;
                    position?: number | undefined;
                };
            } & {
                param: {
                    eventId: string;
                };
            };
            output: {
                criterion: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    eventId: string;
                    categoryId: string;
                    subcategoryId: string | null;
                    phaseId: string | null;
                    name: string;
                    maxPoints: number;
                    isAutomatic: boolean;
                    position: number;
                };
            };
            outputFormat: "json";
            status: 201;
        };
    };
} & {
    "/criteria/:id": {
        $patch: {
            input: {
                json: {
                    subcategoryId?: string | null | undefined;
                    phaseId?: string | null | undefined;
                    name?: string | undefined;
                    maxPoints?: number | undefined;
                    isAutomatic?: boolean | undefined;
                    position?: number | undefined;
                };
            } & {
                param: {
                    id: string;
                };
            };
            output: {
                message: string;
            };
            outputFormat: "json";
            status: 404;
        } | {
            input: {
                json: {
                    subcategoryId?: string | null | undefined;
                    phaseId?: string | null | undefined;
                    name?: string | undefined;
                    maxPoints?: number | undefined;
                    isAutomatic?: boolean | undefined;
                    position?: number | undefined;
                };
            } & {
                param: {
                    id: string;
                };
            };
            output: {
                criterion: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    eventId: string;
                    categoryId: string;
                    subcategoryId: string | null;
                    phaseId: string | null;
                    name: string;
                    maxPoints: number;
                    isAutomatic: boolean;
                    position: number;
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/criteria/:id": {
        $delete: {
            input: {
                param: {
                    id: string;
                };
            };
            output: null;
            outputFormat: "body";
            status: 204;
        };
    };
} & {
    "/events/:eventId/scoring-config": {
        $get: {
            input: {
                param: {
                    eventId: string;
                };
            };
            output: {
                configs: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    eventId: string;
                    categoryId: string;
                    subcategoryId: string | null;
                    pointStep: number;
                    maxExaminers: number;
                    topN: number | null;
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/scoring-config": {
        $put: {
            input: {
                json: {
                    categoryId: string;
                    subcategoryId?: string | null | undefined;
                    pointStep?: number | undefined;
                    maxExaminers?: number | undefined;
                    topN?: number | null | undefined;
                };
            } & {
                param: {
                    eventId: string;
                };
            };
            output: {
                config: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    eventId: string;
                    categoryId: string;
                    subcategoryId: string | null;
                    pointStep: number;
                    maxExaminers: number;
                    topN: number | null;
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/jury": {
        $get: {
            input: {
                param: {
                    eventId: string;
                };
            };
            output: {
                assignments: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    eventId: string;
                    categoryId: string;
                    subcategoryId: string | null;
                    phaseId: string | null;
                    jurySubject: string;
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/jury": {
        $post: {
            input: {
                json: {
                    categoryId: string;
                    jurySubject: string;
                    subcategoryId?: string | null | undefined;
                    phaseId?: string | null | undefined;
                };
            } & {
                param: {
                    eventId: string;
                };
            };
            output: {
                assignment: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    eventId: string;
                    categoryId: string;
                    subcategoryId: string | null;
                    phaseId: string | null;
                    jurySubject: string;
                };
            };
            outputFormat: "json";
            status: 201;
        };
    };
} & {
    "/jury/:id": {
        $delete: {
            input: {
                param: {
                    id: string;
                };
            };
            output: null;
            outputFormat: "body";
            status: 204;
        };
    };
} & {
    "/events/:eventId/scoring/copy-from/:sourceEventId": {
        $post: {
            input: {
                param: {
                    eventId: string;
                } & {
                    sourceEventId: string;
                };
            };
            output: {
                copied: {
                    phases: number;
                    criteria: number;
                    configs: number;
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/categories/:categoryId/participant-groups": {
        $get: {
            input: {
                param: {
                    categoryId: string;
                } & {
                    eventId: string;
                };
            };
            output: {
                groups: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    eventId: string;
                    categoryId: string;
                    externalId: string | null;
                    name: string;
                    source: "git_gate" | "excel" | "manual";
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/categories/:categoryId/participant-groups": {
        $post: {
            input: {
                json: {
                    name: string;
                    source?: "git_gate" | "excel" | "manual" | undefined;
                    externalId?: string | null | undefined;
                };
            } & {
                param: {
                    categoryId: string;
                } & {
                    eventId: string;
                };
            };
            output: {
                group: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    eventId: string;
                    categoryId: string;
                    externalId: string | null;
                    name: string;
                    source: "git_gate" | "excel" | "manual";
                };
            };
            outputFormat: "json";
            status: 201;
        };
    };
} & {
    "/participant-groups/:id": {
        $delete: {
            input: {
                param: {
                    id: string;
                };
            };
            output: null;
            outputFormat: "body";
            status: 204;
        };
    };
} & {
    "/registrations/:registrationId/participant-group": {
        $patch: {
            input: {
                json: {
                    participantGroupId: string | null;
                };
            } & {
                param: {
                    registrationId: string;
                };
            };
            output: {
                message: string;
            };
            outputFormat: "json";
            status: 404;
        } | {
            input: {
                json: {
                    participantGroupId: string | null;
                };
            } & {
                param: {
                    registrationId: string;
                };
            };
            output: {
                registration: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    code: string;
                    logtoSubject: string;
                    eventId: string;
                    participationRole: "student" | "teacher" | "director" | "parent" | "chaperone";
                    categoryId: string | null;
                    subcategoryId: string | null;
                    grade: number | null;
                    schoolId: string | null;
                    participantGroupId: string | null;
                    region: string | null;
                    settlement: string | null;
                    diet: "omnivore" | "no_pork" | "vegetarian" | null;
                    tshirtSize: "xs" | "s" | "m" | "l" | "xl" | "xxl" | null;
                    transportationType: "personal" | "organized_sofia" | "organized_plovdiv" | null;
                    transportationDetails: string | null;
                    accommodationType: "personal" | "organized" | null;
                    benefactorType: "personal" | "school" | "organization" | "none" | null;
                    benefactorDetails: string | null;
                    benefactorEik: string | null;
                    benefactorCompanyName: string | null;
                    guardianSubject: string | null;
                    attended: boolean;
                    status: "confirmed" | "cancelled" | "waitlisted";
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
}, "/"> | hono_types.MergeSchemaPath<{
    "/events/:eventId/categories/:categoryId/results": {
        $get: {
            input: {
                param: {
                    categoryId: string;
                } & {
                    eventId: string;
                };
            };
            output: {
                scope: {
                    eventId: string;
                    categoryId: string;
                    subcategoryId: string | null;
                };
                criteria: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    eventId: string;
                    categoryId: string;
                    subcategoryId: string | null;
                    phaseId: string | null;
                    name: string;
                    maxPoints: number;
                    isAutomatic: boolean;
                    position: number;
                }[];
                results: {
                    participants: {
                        registrationId: string;
                        criteriaAverages: {
                            [x: string]: number;
                        };
                        phaseTotals: {
                            [x: string]: number;
                        };
                        juryTotal: number;
                        externalTotal: number;
                        total: number;
                        eligibleJuryCount: number;
                        status: ResultStatus;
                        rank: number | null;
                    }[];
                    ranking: {
                        registrationId: string;
                        criteriaAverages: {
                            [x: string]: number;
                        };
                        phaseTotals: {
                            [x: string]: number;
                        };
                        juryTotal: number;
                        externalTotal: number;
                        total: number;
                        eligibleJuryCount: number;
                        status: ResultStatus;
                        rank: number | null;
                    }[];
                    topNRegistrationIds: string[];
                    duplicateTotalGroups: {
                        total: number;
                        registrationIds: string[];
                    }[];
                };
                registrations: {
                    id: string;
                    code: string;
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/subcategories/:subcategoryId/results": {
        $get: {
            input: {
                param: {
                    eventId: string;
                } & {
                    subcategoryId: string;
                };
            };
            output: {
                scope: {
                    eventId: string;
                    categoryId: string;
                    subcategoryId: string | null;
                };
                criteria: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    eventId: string;
                    categoryId: string;
                    subcategoryId: string | null;
                    phaseId: string | null;
                    name: string;
                    maxPoints: number;
                    isAutomatic: boolean;
                    position: number;
                }[];
                results: {
                    participants: {
                        registrationId: string;
                        criteriaAverages: {
                            [x: string]: number;
                        };
                        phaseTotals: {
                            [x: string]: number;
                        };
                        juryTotal: number;
                        externalTotal: number;
                        total: number;
                        eligibleJuryCount: number;
                        status: ResultStatus;
                        rank: number | null;
                    }[];
                    ranking: {
                        registrationId: string;
                        criteriaAverages: {
                            [x: string]: number;
                        };
                        phaseTotals: {
                            [x: string]: number;
                        };
                        juryTotal: number;
                        externalTotal: number;
                        total: number;
                        eligibleJuryCount: number;
                        status: ResultStatus;
                        rank: number | null;
                    }[];
                    topNRegistrationIds: string[];
                    duplicateTotalGroups: {
                        total: number;
                        registrationIds: string[];
                    }[];
                };
                registrations: {
                    id: string;
                    code: string;
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
}, "/"> | hono_types.MergeSchemaPath<{
    "/events/:eventId/scores/ingest": {
        $post: {
            input: {
                json: {
                    scores: {
                        criterionId: string;
                        registrationId?: string | undefined;
                        participantGroupExternalId?: string | undefined;
                        value?: number | undefined;
                        percentage?: number | undefined;
                    }[];
                    source?: "automatic" | "moodle" | undefined;
                };
            } & {
                param: {
                    eventId: string;
                };
            };
            output: {
                written: number;
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
}, "/">, "/", "*">;
/**
 * The end-to-end type of the `/api` sub-app, consumed by the frontend Hono RPC
 * client (`hc<ApiType>`). Paths are relative to the `/api` mount (e.g.
 * `/events`), so the client is created with that base URL.
 */
type ApiType = ReturnType<typeof buildApiApp>;

export type { ApiType };
