import { z } from "zod";
import { baseEntitySchema } from "../base";
import { transportationTypeSchema } from "../registration";
import { placementSourceSchema } from "./placement";

/**
 * An organised coach for one event. `transportationType` reuses the registration
 * enum so a coach is matched to the participants who chose that route; only the
 * `organized_*` values are meaningful here (`personal` means the participant
 * needs no coach at all).
 */
export const busDataSchema = z.object({
  eventId: z.uuid(),
  /** Operator/vehicle name as the staff know it, e.g. "ТрансКостя". */
  name: z.string().min(1),
  operator: z.string().nullable(),
  capacity: z.number().int().positive().nullable(),
  transportationType: transportationTypeSchema,
  departurePoint: z.string().nullable(),
  departsAt: z.date().nullable(),
  /** Logto subjects of the coach's escorts; one coach per escort per event. */
  escortSubjects: z.array(z.string()),
});
export type BusData = z.infer<typeof busDataSchema>;

export const busSchema = baseEntitySchema.merge(busDataSchema);
export type Bus = z.infer<typeof busSchema>;

export const createBusInputSchema = z.object({
  eventId: z.uuid(),
  name: z.string().min(1),
  operator: z.string().nullish(),
  capacity: z.number().int().positive().nullish(),
  transportationType: transportationTypeSchema,
  departurePoint: z.string().nullish(),
  departsAt: z.coerce.date().nullish(),
  escortSubjects: z.array(z.string()).default([]),
});
export type CreateBusInput = z.infer<typeof createBusInputSchema>;

/** Create-bus body: `eventId` comes from the path. */
export const createBusBodySchema = createBusInputSchema.omit({
  eventId: true,
  escortSubjects: true,
});
export type CreateBusBody = z.infer<typeof createBusBodySchema>;

export const updateBusSchema = createBusBodySchema.partial();
export type UpdateBus = z.infer<typeof updateBusSchema>;

/** `PUT …/buses/:busId/escorts`: the coach's escorts, replacing the old set. */
export const setBusEscortsBodySchema = z.object({
  subjects: z.array(z.string().min(1)).max(20),
  /** Confirms giving the escort's role to the escorts who do not have it yet. */
  grantRole: z.boolean().optional(),
});
export type SetBusEscortsBody = z.infer<typeof setBusEscortsBodySchema>;

/**
 * Which coach a participant travels on. Per-participant (a group can legitimately
 * split across coaches), though the algorithm proposes it group-first so a school
 * travels together where it can.
 */
export const busAssignmentDataSchema = z.object({
  eventId: z.uuid(),
  registrationId: z.uuid(),
  busId: z.uuid(),
  source: placementSourceSchema,
  pinned: z.boolean(),
  runId: z.uuid().nullable(),
});
export type BusAssignmentData = z.infer<typeof busAssignmentDataSchema>;

export const busAssignmentSchema = baseEntitySchema.merge(
  busAssignmentDataSchema,
);
export type BusAssignment = z.infer<typeof busAssignmentSchema>;

export const createBusAssignmentInputSchema = z.object({
  eventId: z.uuid(),
  registrationId: z.uuid(),
  busId: z.uuid(),
  source: placementSourceSchema.default("algorithm"),
  pinned: z.boolean().default(false),
  runId: z.uuid().nullish(),
});
export type CreateBusAssignmentInput = z.infer<
  typeof createBusAssignmentInputSchema
>;

/** Operator putting a participant on a coach by hand, or taking them off. */
export const assignBusBodySchema = z.object({
  busId: z.uuid().nullable(),
  pinned: z.boolean().default(true),
});
export type AssignBusBody = z.infer<typeof assignBusBodySchema>;

/**
 * `Разпределение` putting a selection on a coach (or taking it off), as one
 * change. At most 400 ids, so the change history keeps the whole list.
 */
export const assignBusManyBodySchema = assignBusBodySchema.extend({
  registrationIds: z.array(z.uuid()).min(1).max(400),
});
export type AssignBusManyBody = z.infer<typeof assignBusManyBodySchema>;
