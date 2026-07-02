import { z } from "zod";
import { baseEntitySchema } from "./base";

/**
 * A score attached to a single registration (one score per registration).
 *
 * SKELETON: the value is modelled as integer `points` plus optional `notes`.
 * The real scoring domain will likely refine this — decimals, a per-criterion
 * rubric, a judge/subject reference, a draft→final lifecycle. Extend the schema
 * (and the `scores` table) when that shape is known; the module wiring stays the
 * same.
 */
export const scoreDataSchema = z.object({
  /** Foreign reference to the registration being scored. */
  registrationId: z.uuid(),
  points: z.number().int(),
  notes: z.string().nullable(),
});

export type ScoreData = z.infer<typeof scoreDataSchema>;

export const scoreSchema = baseEntitySchema.merge(scoreDataSchema);
export type Score = z.infer<typeof scoreSchema>;

export const createScoreInputSchema = z.object({
  registrationId: z.uuid(),
  points: z.number().int(),
  notes: z.string().nullish(),
});

export type CreateScoreInput = z.infer<typeof createScoreInputSchema>;

/** Request body for scoring a registration: the registration comes from the path. */
export const scoreFormSchema = createScoreInputSchema.omit({
  registrationId: true,
});
export type ScoreForm = z.infer<typeof scoreFormSchema>;
