import { z } from "zod";
import { baseEntitySchema } from "../base";

/**
 * A school's travelling party for one event — students, teachers, parents and
 * drivers together. The unit of hotel and bus placement.
 *
 * Membership is **derived** from `registrations.schoolId`, not stored, so it
 * can't go stale when a participant edits their school; the one exception is
 * {@link travelGroupOverrideSchema}. A registration with no school gets a
 * singleton group (`schoolId` null, `ownerRegistrationId` set) rather than being
 * pooled with every other school-less participant. A **subgroup** split off by
 * hand has neither: its members are exactly the registrations overridden into
 * it, and it is deleted once empty.
 */
export const travelGroupDataSchema = z.object({
  eventId: z.uuid(),
  schoolId: z.uuid().nullable(),
  /** Set only for singleton (no-school) groups. */
  ownerRegistrationId: z.uuid().nullable(),
  /** Display label, derived as "<school short name> - <settlement>". */
  name: z.string().min(1),
  /** Staff-only note on the whole group (e.g. "пристигат в 14:00"). */
  note: z.string().nullable(),
});
export type TravelGroupData = z.infer<typeof travelGroupDataSchema>;

export const travelGroupSchema = baseEntitySchema.merge(travelGroupDataSchema);
export type TravelGroup = z.infer<typeof travelGroupSchema>;

export const createTravelGroupInputSchema = z.object({
  eventId: z.uuid(),
  schoolId: z.uuid().nullish(),
  ownerRegistrationId: z.uuid().nullish(),
  name: z.string().min(1),
});
export type CreateTravelGroupInput = z.infer<
  typeof createTravelGroupInputSchema
>;

/** Only the label is editable; the school/owner identity defines the group. */
export const updateTravelGroupSchema = z.object({
  name: z.string().min(1),
});
export type UpdateTravelGroup = z.infer<typeof updateTravelGroupSchema>;

/**
 * Moves one registration out of its derived (school-based) group into another —
 * e.g. a parent with no school of their own joining their child's group.
 */
export const travelGroupOverrideDataSchema = z.object({
  registrationId: z.uuid(),
  travelGroupId: z.uuid(),
  /** Logto subject of the staff member who moved them. */
  assignedBy: z.string().nullable(),
});
export type TravelGroupOverrideData = z.infer<
  typeof travelGroupOverrideDataSchema
>;

export const travelGroupOverrideSchema = baseEntitySchema.merge(
  travelGroupOverrideDataSchema,
);
export type TravelGroupOverride = z.infer<typeof travelGroupOverrideSchema>;

export const createTravelGroupOverrideInputSchema = z.object({
  registrationId: z.uuid(),
  travelGroupId: z.uuid(),
  assignedBy: z.string().nullish(),
});
export type CreateTravelGroupOverrideInput = z.infer<
  typeof createTravelGroupOverrideInputSchema
>;

/** Move a registration to a group, or clear the override with `null`. */
export const assignTravelGroupBodySchema = z.object({
  travelGroupId: z.uuid().nullable(),
});
export type AssignTravelGroupBody = z.infer<typeof assignTravelGroupBodySchema>;

/**
 * Split some members off a group into a new subgroup. `eventHotelId` omitted =
 * the source group's hotel; `null` = no hotel (Без настаняване).
 */
export const splitTravelGroupBodySchema = z.object({
  registrationIds: z
    .array(z.uuid())
    .min(1, "Изберете поне един участник за отделяне"),
  eventHotelId: z.uuid().nullable().optional(),
});
export type SplitTravelGroupBody = z.infer<typeof splitTravelGroupBodySchema>;
