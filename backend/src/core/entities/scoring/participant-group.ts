import { z } from "zod";
import { baseEntitySchema } from "../base";

export const participantGroupSourceSchema = z.enum([
  "git_gate",
  "excel",
  "manual",
]);
export type ParticipantGroupSource = z.infer<
  typeof participantGroupSourceSchema
>;

/** A team/group of registrations (e.g. an IT project team from Git Gate). */
export const participantGroupDataSchema = z.object({
  eventId: z.uuid(),
  categoryId: z.uuid(),
  externalId: z.string().nullable(),
  name: z.string().min(1),
  source: participantGroupSourceSchema,
});
export type ParticipantGroupData = z.infer<typeof participantGroupDataSchema>;

export const participantGroupSchema = baseEntitySchema.merge(
  participantGroupDataSchema,
);
export type ParticipantGroup = z.infer<typeof participantGroupSchema>;

export const createParticipantGroupInputSchema = z.object({
  eventId: z.uuid(),
  categoryId: z.uuid(),
  externalId: z.string().nullish(),
  name: z.string().min(1),
  source: participantGroupSourceSchema.default("manual"),
});
export type CreateParticipantGroupInput = z.infer<
  typeof createParticipantGroupInputSchema
>;

/** Create body: eventId + categoryId come from the path. */
export const createParticipantGroupBodySchema =
  createParticipantGroupInputSchema.omit({ eventId: true, categoryId: true });
export type CreateParticipantGroupBody = z.infer<
  typeof createParticipantGroupBodySchema
>;

/** Assign (or clear, with null) a registration's group membership. */
export const assignParticipantGroupBodySchema = z.object({
  participantGroupId: z.uuid().nullable(),
  /**
   * The category whose participation changes group. Taken from the group when
   * one is given; to clear a group it names which of the person's groups, and
   * absent means the main participation.
   */
  categoryId: z.uuid().optional(),
});
export type AssignParticipantGroupBody = z.infer<
  typeof assignParticipantGroupBodySchema
>;
