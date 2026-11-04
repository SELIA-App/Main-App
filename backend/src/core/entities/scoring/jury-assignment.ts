import { z } from "zod";
import { baseEntitySchema } from "../base";

/**
 * Assigns a jury member (Logto subject) to score a scope within an event. A
 * jury member sees/scores only participants in their assigned scope. A null
 * phase covers criteria in every phase.
 */
export const juryAssignmentDataSchema = z.object({
  eventId: z.uuid(),
  categoryId: z.uuid(),
  subcategoryId: z.uuid().nullable(),
  phaseId: z.uuid().nullable(),
  jurySubject: z.string().min(1),
});
export type JuryAssignmentData = z.infer<typeof juryAssignmentDataSchema>;

export const juryAssignmentSchema = baseEntitySchema.merge(
  juryAssignmentDataSchema,
);
export type JuryAssignment = z.infer<typeof juryAssignmentSchema>;

export const createJuryAssignmentInputSchema = z.object({
  eventId: z.uuid(),
  categoryId: z.uuid(),
  subcategoryId: z.uuid().nullish(),
  phaseId: z.uuid().nullish(),
  jurySubject: z.string().min(1),
});
export type CreateJuryAssignmentInput = z.infer<
  typeof createJuryAssignmentInputSchema
>;

/** Create body: eventId comes from the path. */
export const createJuryAssignmentBodySchema =
  createJuryAssignmentInputSchema.omit({ eventId: true });
export type CreateJuryAssignmentBody = z.infer<
  typeof createJuryAssignmentBodySchema
>;

/** One or many assignments in one write; eventId comes from the path. */
export const assignJuryBodySchema = z.object({
  assignments: z.array(createJuryAssignmentBodySchema).min(1).max(1000),
});
export type AssignJuryBody = z.infer<typeof assignJuryBodySchema>;
