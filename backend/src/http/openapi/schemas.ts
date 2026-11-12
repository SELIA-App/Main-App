import { z } from "zod";
import {
  auditActorKindSchema,
  auditEntrySchema,
  auditModuleSchema,
  callStatusSchema,
  isBirthdateInRange,
  singlePersonNameSchema,
  participantGroupSchema,
  participationRoleSchema,
  registrationResponseSchema,
  registrationCompletionSchema,
  registrationStatusSchema,
  substitutionNewcomerSchema,
  substitutionPlaceSchema,
} from "../../core";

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

export const companyDetailsSchema = z.object({
  eik: z.string().regex(/^[0-9]{9,13}$/),
  name: z.string().nullable(),
  address: z.string().nullable(),
  mol: z.string().nullable(),
  var: z.string().nullable(),
});

export const patchProfileFieldsSchema = z.object({
  givenName: singlePersonNameSchema.optional(),
  middleName: singlePersonNameSchema.optional(),
  familyName: singlePersonNameSchema.optional(),
  birthdate: z.iso
    .date()
    .refine(
      (v) => isBirthdateInRange(v),
      "Birthdate must be within the last 100 years and not in the future",
    )
    .optional(),
  gender: z.enum(["male", "female"]).optional(),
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

/** `EmptyAccount` — src/app/participant/listEmptyAccountsFn.ts */
export const emptyAccountSchema = z.object({
  id: z.string(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
  name: z.string().nullable(),
  givenName: z.string().nullable(),
  middleName: z.string().nullable(),
  familyName: z.string().nullable(),
  createdAt: z.iso.datetime(),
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

/** `EventStatistics` — src/app/registration/getEventStatisticsFn.ts */
export const eventStatisticsSchema = z.object({
  event: z.object({
    name: z.string(),
    slug: z.string(),
  }),
  summary: z.object({
    totalParticipants: z.number().int().nonnegative(),
    schoolCount: z.number().int().nonnegative(),
    settlementCount: z.number().int().nonnegative(),
  }),
  byRole: z.array(
    z.object({
      role: participationRoleSchema,
      count: z.number().int().nonnegative(),
    }),
  ),
  bySettlement: z.array(
    z.object({
      settlement: z.string(),
      count: z.number().int().nonnegative(),
    }),
  ),
  categories: z.array(
    z.object({
      name: z.string(),
      total: z.number().int().nonnegative(),
      gradeGroups: z.array(
        z.object({
          name: z.string(),
          count: z.number().int().nonnegative(),
        }),
      ),
    }),
  ),
  participants: z.array(
    z.object({
      givenName: z.string().nullable(),
      /** Middle-name initial only (e.g. "И."), never the full middle name. */
      middleName: z.string().nullable(),
      familyName: z.string().nullable(),
      settlement: z.string().nullable(),
      grade: z.number().int().nullable(),
      category: z.string().nullable(),
      /** False for waitlisted and cancelled registrations. */
      isConfirmed: z.boolean(),
    }),
  ),
});

/** `ScoringState` — src/app/scoring/scoringBoardFns.ts */
export const scoringStateSchema = z.enum(["todo", "draft", "finished"]);

const scoringBoardScopeSchema = z.object({
  categoryId: z.string(),
  categoryName: z.string(),
  subcategoryId: z.string().nullable(),
  subcategoryName: z.string().nullable(),
});

/** `ParticipantGroupWithMembers` — src/app/scoring/participantGroupFns.ts */
export const participantGroupWithMembersSchema = participantGroupSchema.extend({
  registrationIds: z.array(z.string()),
});

/** `ScoringOverview` — src/app/scoring/scoringBoardFns.ts */
export const scoringOverviewSchema = z.object({
  window: z.enum(["active", "not_started", "ended"]),
  event: z.object({
    id: z.string(),
    name: z.string(),
    shortName: z.string(),
    startsAt: z.iso.datetime().nullable(),
    endsAt: z.iso.datetime().nullable(),
    currentPhaseName: z.string().nullable(),
  }),
  isAdmin: z.boolean(),
  scopes: z.array(scoringBoardScopeSchema),
});

/** `ScoringBoardParticipant` — src/app/scoring/scoringBoardFns.ts */
const scoringBoardParticipantSchema = z.object({
  registrationId: z.string(),
  code: z.string(),
  name: z.string().nullable(),
  subcategoryId: z.string().nullable(),
  subcategoryName: z.string().nullable(),
  categoryLabelName: z.string().nullable(),
  turnedIn: z.boolean(),
  turnedInAt: z.iso.datetime().nullable(),
  attended: z.boolean(),
  willAttend: z.boolean(),
  pointStep: z.number(),
  criterionIds: z.array(z.string()),
  myScores: z.record(z.string(), z.number()).nullable(),
  myTotal: z.number().nullable(),
  myState: scoringStateSchema.nullable(),
  criteriaAverages: z.record(z.string(), z.number()).nullable(),
  juryTotal: z.number(),
  externalTotal: z.number(),
  total: z.number(),
  finishedJurors: z.number().int().nonnegative(),
  maxExaminers: z.number().int().nonnegative(),
  capacityReached: z.boolean(),
  jurors: z
    .array(
      z.object({
        subject: z.string(),
        name: z.string().nullable(),
        state: scoringStateSchema,
        scores: z.record(z.string(), z.number()),
        total: z.number().nullable(),
      }),
    )
    .nullable(),
  group: z
    .object({
      id: z.string(),
      name: z.string(),
      members: z.array(
        z.object({
          registrationId: z.string(),
          code: z.string(),
          name: z.string().nullable(),
          subcategoryName: z.string().nullable(),
          categoryLabelName: z.string().nullable(),
          attended: z.boolean(),
          willAttend: z.boolean(),
        }),
      ),
    })
    .nullable(),
  scoringBlocked: z.enum(["no_group", "member_not_coming"]).nullable(),
});

/** `ScoringBoard` — src/app/scoring/scoringBoardFns.ts */
export const scoringBoardSchema = z.object({
  scope: scoringBoardScopeSchema.extend({ eventId: z.string() }),
  isGroup: z.boolean(),
  isAdmin: z.boolean(),
  seesAll: z.boolean(),
  window: z.enum(["active", "not_started", "ended"]),
  canScore: z.boolean(),
  jurorRoleMissing: z.boolean(),
  criteria: z.array(
    z.object({ id: z.string(), name: z.string(), maxPoints: z.number() }),
  ),
  hasAutomatic: z.boolean(),
  topNRestricted: z.boolean(),
  currentPhaseName: z.string().nullable(),
  lockedCriterionIds: z.array(z.string()),
  participants: z.array(scoringBoardParticipantSchema),
});

/** `ScoringBoardChanges` — src/app/scoring/scoringBoardFns.ts */
export const scoringBoardChangesSchema = z.object({
  cursor: z.iso.datetime(),
  changes: z.array(scoringBoardParticipantSchema),
  removed: z.array(z.string()),
  activity: z.array(
    z.object({
      id: z.number().int(),
      registrationId: z.string(),
      code: z.string(),
      kind: z.enum(["draft", "finished", "turned_in", "corrected"]),
      actorSubject: z.string(),
      actorName: z.string().nullable(),
      jurySubject: z.string().nullable(),
      juryName: z.string().nullable(),
      at: z.iso.datetime(),
    }),
  ),
});

/** `AssignedJuror` — src/app/scoring/juryFns.ts */
export const assignedJurorSchema = z.object({
  subject: z.string(),
  name: z.string().nullable(),
  email: z.string().nullable(),
  username: z.string().nullable(),
  isJuror: z.boolean(),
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
  lockedCriteria: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      maxPoints: z.number(),
      phaseName: z.string(),
      value: z.number().nullable(),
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
  groups: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      registrationIds: z.array(z.string()),
      /** A member is marked „Няма да дойде“: no place, shown under „Чакат оправяне“. */
      awaitingFix: z.boolean(),
    }),
  ),
});

/** Result of `ingestExternalScoresFn` — src/app/scoring/ingestExternalScoresFn.ts */
export const ingestResultSchema = z.object({
  written: z.number().int().nonnegative(),
});

/** Result of an admin CSV score import. */
export const importScoresResultSchema = ingestResultSchema.extend({
  unmatchedIds: z.array(z.string()),
});

// ---------------------------------------------------------------------------
// Accommodation & logistics read models
// ---------------------------------------------------------------------------

/** `TravelGroupWithMembers` — src/app/accommodation/travelGroupFns.ts */
export const travelGroupWithMembersSchema = z.object({
  group: z.object({
    id: z.string(),
    eventId: z.string(),
    schoolId: z.string().nullable(),
    ownerRegistrationId: z.string().nullable(),
    name: z.string(),
  }),
  members: z.array(registrationResponseSchema),
});

/** `HotelGroupsView` — src/app/accommodation/travelGroupFns.ts */
export const hotelGroupsViewSchema = z.object({
  eventHotelId: z.string(),
  hotelId: z.string(),
  name: z.string(),
  capacity: z.number().nullable(),
  groups: z.array(
    z.object({
      group: z.record(z.string(), z.unknown()),
      members: z.array(registrationResponseSchema),
      placement: z.record(z.string(), z.unknown()),
    }),
  ),
  rooms: z.array(
    z.object({
      room: z.object({
        id: z.string(),
        eventHotelId: z.string(),
        label: z.string(),
        capacity: z.number().nullable(),
      }),
      occupants: z.array(
        z.object({
          id: z.string(),
          roomId: z.string(),
          registrationId: z.string(),
          assignedBy: z.string().nullable(),
        }),
      ),
    }),
  ),
});

/** `OperationalParticipant` — src/app/accommodation/viewFns.ts */
export const operationalParticipantSchema = z.object({
  registration: registrationResponseSchema,
  participant: participantProfileSchema.nullable(),
  guardian: z
    .object({
      subject: z.string(),
      name: z.string().nullable(),
      phone: z.string().nullable(),
    })
    .nullable(),
  school: z
    .object({
      id: z.string(),
      name: z.string(),
      settlement: z.string(),
    })
    .nullable(),
  travelGroup: z
    .object({
      id: z.string(),
      name: z.string(),
      manual: z.boolean(),
      note: z.string().nullable(),
    })
    .nullable(),
  hotel: z
    .object({
      eventHotelId: z.string(),
      hotelId: z.string(),
      name: z.string(),
    })
    .nullable(),
  room: z.object({ id: z.string(), label: z.string() }).nullable(),
  bus: z.object({ id: z.string(), name: z.string() }).nullable(),
  logistics: z.object({
    willAttend: z.boolean(),
    boardedAt: z.date().nullable(),
    arrivedAt: z.date().nullable(),
    badgeIssuedAt: z.date().nullable(),
    status: z.enum(["not_boarded", "boarded", "arrived", "not_coming"]),
    callStatus: callStatusSchema,
    logisticsCallStatus: callStatusSchema,
    note: z.string().nullable(),
  }),
  payment: z.object({
    accommodationStatus: z.string().nullable(),
    transportAdvanceStatus: z.string().nullable(),
    transportOnBusStatus: z.string().nullable(),
  }),
});

/** `OperationalView` — src/app/accommodation/viewFns.ts */
export const operationalViewSchema = z.object({
  participants: z.array(operationalParticipantSchema),
  historicalSubstitutions: z.array(operationalParticipantSchema),
  totals: z.object({
    total: z.number().int(),
    willAttend: z.number().int(),
    notComing: z.number().int(),
    boarded: z.number().int(),
    arrived: z.number().int(),
    badgesIssued: z.number().int(),
    needAccommodation: z.number().int(),
    organisedTransport: z.number().int(),
  }),
});

/** `AuditLogPage` — src/app/audit/listAuditLogFn.ts */
export const auditLogPageSchema = z.object({
  entries: z.array(
    auditEntrySchema.extend({
      actorName: z.string().nullable(),
      eventName: z.string().nullable(),
      module: auditModuleSchema.nullable(),
      objectName: z.string().nullable(),
      objectDetails: z.array(z.string()).nullable(),
    }),
  ),
  nextBefore: z.number().int().nullable(),
});

/** `{ actors: AuditActorView[] }` — src/app/audit/listAuditActorsFn.ts */
export const auditActorsSchema = z.object({
  actors: z.array(
    z.object({
      subject: z.string(),
      kind: auditActorKindSchema,
      name: z.string().nullable(),
    }),
  ),
});

/** Result of `setRoomOccupantsFn` — src/app/accommodation/inventoryFns.ts */
export const roomOccupantsResultSchema = z.object({
  occupants: z.number().int().nonnegative(),
});

/** Result of `syncTravelGroupsFn` — src/app/accommodation/travelGroupFns.ts */
export const travelGroupSyncResultSchema = z.object({
  groups: z.array(z.record(z.string(), z.unknown())),
  created: z.number().int().nonnegative(),
});

/** `CopyScoringConfigResult` — src/app/scoring/copyScoringConfigFn.ts */
export const copyScoringConfigResultSchema = z.object({
  phases: z.number().int().nonnegative(),
  criteria: z.number().int().nonnegative(),
  configs: z.number().int().nonnegative(),
  skippedCategories: z.array(z.string()),
  skippedRequirements: z.array(z.string()),
});

/** `CopyEventHotelsResult` — src/app/accommodation/copyEventHotelsFn.ts */
export const copyEventHotelsResultSchema = z.object({
  hotels: z.number().int().nonnegative(),
  rooms: z.number().int().nonnegative(),
});

/** Participant export column schema */
export const exportColumnSchema = z.object({
  id: z.string(),
  label: z.string(),
  group: z.string(),
  groupLabel: z.string(),
  defaultSelected: z.boolean(),
});

/** Participant export preset schema */
export const exportPresetSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  columns: z.array(z.string()),
});

/** Export schema definition response */
export const exportSchemaResponseSchema = z.object({
  columns: z.array(exportColumnSchema),
  presets: z.array(exportPresetSchema),
});

/** Export participants request body */
export const exportParticipantsBodySchema = z.object({
  columns: z.array(z.string().min(1)).optional(),
  filters: z
    .object({
      roles: z.array(participationRoleSchema).optional(),
      status: z.array(registrationStatusSchema).optional(),
      attended: z.boolean().optional(),
      categoryId: z.uuid().optional(),
      subcategoryId: z.uuid().optional(),
    })
    .optional(),
});

/** Substitute participant body schema (ADR 0011). */
export const substituteParticipantBodySchema = z
  .object({
    at: substitutionPlaceSchema,
    /** The source's coach as the screen saw it; required on the coach. */
    expectedBusId: z.uuid().nullish(),
    newcomer: substitutionNewcomerSchema,
    /** The rest of the registration; required at the Registry. */
    completion: registrationCompletionSchema.optional(),
    confirmBoarded: z.boolean().optional(),
  })
  .refine((body) => body.at !== "coach" || Boolean(body.expectedBusId), {
    path: ["expectedBusId"],
    message: "Липсва автобусът",
  })
  .refine((body) => body.at !== "registry" || Boolean(body.completion), {
    path: ["completion"],
    message: "На регистратурата се попълва цялата регистрация",
  });
export type SubstituteParticipantBody = z.infer<
  typeof substituteParticipantBodySchema
>;

/** Substitute participant response schema */
export const substituteParticipantResponseSchema = z.object({
  replacementRegistrationId: z.string().uuid(),
  affectedEventHotelIds: z.array(z.string().uuid()),
  participantCode: z.string(),
  boardedAt: z.coerce.date().nullable(),
  arrivedAt: z.coerce.date().nullable(),
});
export type SubstituteParticipantResponse = z.infer<
  typeof substituteParticipantResponseSchema
>;

/**
 * The 409 body of `PATCH /registrations/:id` when a main-category change
 * leaves additional participations without a category they require —
 * `MainCategoryChangeIssues`, src/app/participation/mainCategoryChange.ts
 */
export const mainCategoryChangeConflictSchema = z.object({
  message: z.string(),
  issues: z.object({
    code: z.literal("main_category_change_affects_participations"),
    affectedParticipationIds: z.array(z.uuid()),
    participations: z.array(
      z.object({
        id: z.uuid(),
        isMain: z.boolean(),
        categoryId: z.uuid().nullable(),
        categoryName: z.string().nullable(),
        subcategoryId: z.uuid().nullable(),
        turnedInAt: z.date().nullable(),
        affected: z.boolean(),
      }),
    ),
  }),
});

/** 422 body of the protocol export — `ProtocolTemplateError`, src/app/export/protocols/exportProtocolsFn.ts */
export const errorWithIssuesSchema = z.object({
  message: z.string(),
  /** One Bulgarian sentence per problem found in the file, all at once. */
  issues: z.array(z.string()),
});

/**
 * `ProtocolScopeWarnings`, src/app/export/protocols/protocolWarnings.ts — one
 * category + age group the export dialog offers.
 */
export const protocolScopeWarningsSchema = z.object({
  categoryId: z.uuid(),
  subcategoryId: z.uuid().nullable(),
  categoryName: z.string(),
  subcategoryName: z.string().nullable(),
  participantCount: z.number().int(),
  pendingCount: z.number().int(),
  unfinishedDraftCount: z.number().int(),
  noCurrentPhaseWithTopN: z.boolean(),
});
