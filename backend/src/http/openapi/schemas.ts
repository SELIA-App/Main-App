import { z } from "zod";
import { registrationSchema } from "../../core";

/**
 * Zod schemas used *only* to document response shapes that have no counterpart
 * in `core` (aggregate read-models, external-identity projections, system
 * responses). They are never used to validate anything at runtime — they exist
 * so the OpenAPI document (generated from Zod via `hono-openapi`) describes what
 * these endpoints actually return.
 *
 * Each schema mirrors a TypeScript interface that IS the source of truth; the
 * comment above it names that interface. If you change the interface, change
 * this schema in the same edit (see the repo's docs-must-stay-in-sync rule).
 */

/** Standard error body returned by every failing endpoint. */
export const errorSchema = z.object({
  message: z.string(),
  /** Present on 400s from Zod validation: the raw issue list. */
  issues: z.array(z.unknown()).optional(),
});

/** `Health` — src/app/system/getHealthFn.ts */
export const healthSchema = z.object({
  status: z.literal("UP"),
  commit: z.string(),
  compiledAt: z.string(),
  source: z.string(),
  startTime: z.string(),
});

/** `SchoolCity` — src/core/ports/repositories/school-repository.ts */
export const schoolCitySchema = z.object({
  settlement: z.string(),
  region: z.string(),
});

/** `Principal` — src/core/ports/services/token-verifier.ts */
export const principalSchema = z.object({
  type: z.enum(["user", "service"]),
  subject: z.string(),
  scopes: z.array(z.string()),
  clientId: z.string().optional(),
});

/** `ParticipantProfile` — src/core/ports/services/participant-directory.ts */
export const participantProfileSchema = z.object({
  id: z.string(),
  username: z.string().nullable(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
  name: z.string().nullable(),
  givenName: z.string().nullable(),
  middleName: z.string().nullable(),
  familyName: z.string().nullable(),
  birthdate: z.string().nullable(),
  gender: z.string().nullable(),
  githubUsername: z.string().nullable(),
  discordId: z.string().nullable(),
  avatar: z.string().nullable(),
  customData: z.record(z.string(), z.unknown()),
});

/** `SocialConnectorSummary` — src/core/ports/services/account-center-directory.ts */
const socialConnectorSummarySchema = z.object({
  id: z.string(),
  target: z.string(),
  name: z.string(),
  logo: z.string(),
  logoDark: z.string().optional(),
});

/** `AccountLinkingOptions` — src/core/ports/services/account-center-directory.ts */
export const accountLinkingOptionsSchema = z.object({
  available: z.boolean(),
  connectors: z.array(socialConnectorSummarySchema),
});

/** `EventParticipant` — src/app/registration/listEventParticipantsFn.ts */
export const eventParticipantSchema = z.object({
  registration: registrationSchema,
  participant: participantProfileSchema.nullable(),
});

/** `ScoringState` — src/app/scoring/scoringQueueFns.ts */
export const scoringStateSchema = z.enum(["todo", "draft", "finished"]);

/** `ScoringQueue` — src/app/scoring/scoringQueueFns.ts */
export const scoringQueueSchema = z.object({
  events: z.array(
    z.object({
      eventId: z.string(),
      eventName: z.string(),
      eventSlug: z.string(),
      participants: z.array(
        z.object({
          registrationId: z.string(),
          code: z.string(),
          categoryId: z.string().nullable(),
          categoryName: z.string().nullable(),
          subcategoryId: z.string().nullable(),
          subcategoryName: z.string().nullable(),
          state: scoringStateSchema,
        }),
      ),
    }),
  ),
});

/** `ScoringContext` — src/app/scoring/juryScoringFns.ts */
export const scoringContextSchema = z.object({
  criteria: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      maxPoints: z.number(),
    }),
  ),
  pointStep: z.number(),
  maxExaminers: z.number(),
  myScores: z.array(
    z.object({
      criterionId: z.string(),
      value: z.number(),
      isFinished: z.boolean(),
    }),
  ),
  finishedByMe: z.boolean(),
});

/** `ParticipantResult` — src/core/entities/scoring/results.ts */
const participantResultSchema = z.object({
  registrationId: z.string(),
  criteriaAverages: z.record(z.string(), z.number()),
  phaseTotals: z.record(z.string(), z.number()),
  juryTotal: z.number(),
  externalTotal: z.number(),
  total: z.number(),
  eligibleJuryCount: z.number(),
  status: z.enum(["official", "pending"]),
  rank: z.number().nullable(),
});

/** `CategoryResults` — src/core/entities/scoring/results.ts */
const categoryResultsSchema = z.object({
  participants: z.array(participantResultSchema),
  ranking: z.array(participantResultSchema),
  topNRegistrationIds: z.array(z.string()),
  duplicateTotalGroups: z.array(
    z.object({
      total: z.number(),
      registrationIds: z.array(z.string()),
    }),
  ),
});

/** `ScopeResults` — src/app/scoring/getCategoryResultsFn.ts */
export const scopeResultsSchema = z.object({
  scope: z.object({
    eventId: z.string(),
    categoryId: z.string(),
    subcategoryId: z.string().nullable(),
  }),
  // `criteria` is Criterion[]; kept loose here to avoid coupling the doc
  // schema to the full entity. The results endpoints are read-only.
  criteria: z.array(z.record(z.string(), z.unknown())),
  results: categoryResultsSchema,
  registrations: z.array(z.object({ id: z.string(), code: z.string() })),
});

/** Result of `ingestExternalScoresFn` — src/app/scoring/ingestExternalScoresFn.ts */
export const ingestResultSchema = z.object({
  written: z.number().int().nonnegative(),
});

/** `CopyScoringConfigResult` — src/app/scoring/copyScoringConfigFn.ts */
export const copyScoringConfigResultSchema = z.object({
  phases: z.number().int().nonnegative(),
  criteria: z.number().int().nonnegative(),
  configs: z.number().int().nonnegative(),
});
