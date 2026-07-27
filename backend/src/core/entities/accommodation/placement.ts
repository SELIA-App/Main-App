import { z } from "zod";
import { baseEntitySchema } from "../base";

/** Who set a placement: the algorithm, or a human overriding it. */
export const placementSourceSchema = z.enum(["algorithm", "manual"]);
export type PlacementSource = z.infer<typeof placementSourceSchema>;

/** Lifecycle of a run: `proposed` (a dry run) → `committed` | `discarded`. */
export const placementRunStatusSchema = z.enum([
  "proposed",
  "committed",
  "discarded",
]);
export type PlacementRunStatus = z.infer<typeof placementRunStatusSchema>;

/**
 * How a run treats existing placements. `incremental` keeps manual/pinned
 * placements as fixed input (they still consume capacity) and only (re)assigns
 * the rest; `reset` additionally clears pins — destructive, never the default.
 */
export const placementRunModeSchema = z.enum(["incremental", "reset"]);
export type PlacementRunMode = z.infer<typeof placementRunModeSchema>;

/**
 * Which hotel a travel group is staying in — one row per group, since a group is
 * never split across hotels. `manual`/`pinned` marks it operator-owned.
 */
export const groupPlacementDataSchema = z.object({
  eventId: z.uuid(),
  travelGroupId: z.uuid(),
  eventHotelId: z.uuid(),
  source: placementSourceSchema,
  pinned: z.boolean(),
  /** The run that produced it, or null when set by hand. */
  runId: z.uuid().nullable(),
});
export type GroupPlacementData = z.infer<typeof groupPlacementDataSchema>;

export const groupPlacementSchema = baseEntitySchema.merge(
  groupPlacementDataSchema,
);
export type GroupPlacement = z.infer<typeof groupPlacementSchema>;

export const createGroupPlacementInputSchema = z.object({
  eventId: z.uuid(),
  travelGroupId: z.uuid(),
  eventHotelId: z.uuid(),
  source: placementSourceSchema.default("algorithm"),
  pinned: z.boolean().default(false),
  runId: z.uuid().nullish(),
});
export type CreateGroupPlacementInput = z.infer<
  typeof createGroupPlacementInputSchema
>;

/**
 * Operator moving a group by hand. Recorded as `source: "manual"`, which makes
 * an `incremental` re-run treat it as fixed input. `pinned` defaults to true —
 * a deliberate move should survive the next run.
 */
export const moveGroupPlacementBodySchema = z.object({
  eventHotelId: z.uuid(),
  pinned: z.boolean().default(true),
});
export type MoveGroupPlacementBody = z.infer<
  typeof moveGroupPlacementBodySchema
>;

// ---------------------------------------------------------------------------
// Placement runs: params in, proposal (diff) out
// ---------------------------------------------------------------------------

/**
 * Inputs to a run. The two flags keep behaviour that is still under discussion
 * (docs/accommodation-phase0.md Q6, Q12) switchable at call time instead of
 * baked into the schema.
 */
export const placementRunParamsSchema = z.object({
  mode: placementRunModeSchema.default("incremental"),
  /** Also propose coach assignments, not just hotels. */
  assignBuses: z.boolean().default(true),
  /**
   * Keep groups sharing an organised coach in the same hotel (the coach makes
   * one drop-off). When false it degrades to a preference the fill may break.
   */
  respectBusCohesion: z.boolean().default(true),
});
export type PlacementRunParams = z.infer<typeof placementRunParamsSchema>;

/** One group's hotel move, as the operator will review it. */
export const placementChangeSchema = z.object({
  travelGroupId: z.uuid(),
  travelGroupName: z.string(),
  size: z.number().int().nonnegative(),
  /** Null when the group had no hotel yet. */
  fromEventHotelId: z.uuid().nullable(),
  toEventHotelId: z.uuid(),
  /**
   * Room assignments that committing will clear, because they point at rooms in
   * the hotel the group is leaving.
   */
  clearedRoomAssignments: z.number().int().nonnegative(),
});
export type PlacementChange = z.infer<typeof placementChangeSchema>;

/** A group the run could not place — reported, never silently split. */
export const unplaceableGroupSchema = z.object({
  travelGroupId: z.uuid(),
  travelGroupName: z.string(),
  size: z.number().int().nonnegative(),
  reason: z.string(),
});
export type UnplaceableGroup = z.infer<typeof unplaceableGroupSchema>;

/** Before/after headcount per hotel — the legacy tool's key operator readout. */
export const hotelOccupancySchema = z.object({
  eventHotelId: z.uuid(),
  hotelName: z.string(),
  capacity: z.number().int().nonnegative().nullable(),
  before: z.number().int().nonnegative(),
  after: z.number().int().nonnegative(),
});
export type HotelOccupancy = z.infer<typeof hotelOccupancySchema>;

/** One group's coach move (summarised per group, not per passenger). */
export const busPlacementChangeSchema = z.object({
  travelGroupId: z.uuid(),
  travelGroupName: z.string(),
  fromBusId: z.uuid().nullable(),
  toBusId: z.uuid(),
  registrationIds: z.array(z.uuid()),
});
export type BusPlacementChange = z.infer<typeof busPlacementChangeSchema>;

/**
 * Data-quality signals the legacy tool printed and the organizers relied on.
 * Not errors — things a human should look at before committing.
 */
export const placementDiagnosticsSchema = z.object({
  /** Groups with no teacher, parent or driver travelling with them. */
  studentOnlyGroups: z.array(
    z.object({
      travelGroupId: z.uuid(),
      travelGroupName: z.string(),
      size: z.number().int().nonnegative(),
    }),
  ),
  /** Groups whose members are spread over more than one coach. */
  crossBusGroups: z.array(
    z.object({
      travelGroupId: z.uuid(),
      travelGroupName: z.string(),
      busIds: z.array(z.uuid()),
    }),
  ),
  /** Registrations wanting organised transport that no coach could seat. */
  unseatedRegistrationIds: z.array(z.uuid()),
});
export type PlacementDiagnostics = z.infer<typeof placementDiagnosticsSchema>;

/**
 * The full proposal a dry run produces. Stored on the run and applied verbatim
 * on commit, so what the operator approved is what gets written.
 */
export const placementDiffSchema = z.object({
  hotelChanges: z.array(placementChangeSchema),
  /**
   * Groups whose placement should be **dropped** — every member has since moved
   * to "no accommodation", so they no longer need a hotel. Without this, a
   * commit could only ever add or move placements, never clean up after a
   * participant changed their mind.
   */
  hotelRemovals: z.array(
    z.object({
      travelGroupId: z.uuid(),
      travelGroupName: z.string(),
      clearedRoomAssignments: z.number().int().nonnegative(),
    }),
  ),
  unplaceableGroups: z.array(unplaceableGroupSchema),
  hotelOccupancy: z.array(hotelOccupancySchema),
  busChanges: z.array(busPlacementChangeSchema),
  /** Seats to release: these registrations no longer travel by coach. */
  busRemovals: z.array(z.uuid()),
  diagnostics: placementDiagnosticsSchema,
  summary: z.object({
    groupsPlaced: z.number().int().nonnegative(),
    groupsMoved: z.number().int().nonnegative(),
    groupsUnchanged: z.number().int().nonnegative(),
    groupsPinned: z.number().int().nonnegative(),
    roomAssignmentsCleared: z.number().int().nonnegative(),
  }),
});
export type PlacementDiff = z.infer<typeof placementDiffSchema>;

export const placementRunDataSchema = z.object({
  eventId: z.uuid(),
  status: placementRunStatusSchema,
  mode: placementRunModeSchema,
  params: placementRunParamsSchema.nullable(),
  diff: placementDiffSchema.nullable(),
  /** Logto subject of the operator who started the run. */
  createdBy: z.string().nullable(),
  committedAt: z.date().nullable(),
});
export type PlacementRunData = z.infer<typeof placementRunDataSchema>;

export const placementRunSchema = baseEntitySchema.merge(
  placementRunDataSchema,
);
export type PlacementRun = z.infer<typeof placementRunSchema>;

export const createPlacementRunInputSchema = z.object({
  eventId: z.uuid(),
  status: placementRunStatusSchema.default("proposed"),
  mode: placementRunModeSchema.default("incremental"),
  params: placementRunParamsSchema.nullish(),
  diff: placementDiffSchema.nullish(),
  createdBy: z.string().nullish(),
});
export type CreatePlacementRunInput = z.infer<
  typeof createPlacementRunInputSchema
>;

/** Start-a-run body: `eventId` comes from the path. */
export const startPlacementRunBodySchema = placementRunParamsSchema;
export type StartPlacementRunBody = z.infer<typeof startPlacementRunBodySchema>;
