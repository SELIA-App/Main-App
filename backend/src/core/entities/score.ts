import { z } from "zod";
import { baseEntitySchema } from "./base";

export const scoreSourceSchema = z.enum(["jury", "automatic", "moodle"]);
export type ScoreSourceValue = z.infer<typeof scoreSourceSchema>;

/**
 * One jury member's (or external system's) value for a single criterion of a
 * single registration. Aggregates (totals, ranking) are computed by the scoring
 * engine — never stored here. Unique per (registration, criterion, jurySubject).
 */
export const scoreDataSchema = z.object({
  registrationId: z.uuid(),
  criterionId: z.uuid(),
  /** Logto subject of the jury member, or a system subject for external scores. */
  jurySubject: z.string().min(1),
  value: z.number().nonnegative(),
  isFinished: z.boolean(),
  source: scoreSourceSchema,
});
export type ScoreData = z.infer<typeof scoreDataSchema>;

export const scoreSchema = baseEntitySchema.merge(scoreDataSchema);
export type Score = z.infer<typeof scoreSchema>;

export const createScoreInputSchema = z.object({
  registrationId: z.uuid(),
  criterionId: z.uuid(),
  jurySubject: z.string().min(1),
  value: z.number().nonnegative(),
  isFinished: z.boolean().default(false),
  source: scoreSourceSchema.default("jury"),
});
export type CreateScoreInput = z.infer<typeof createScoreInputSchema>;

/**
 * Jury submit body: a batch of per-criterion values for one registration. The
 * registration comes from the path and the jury subject from the token.
 */
export const scoreSubmitItemSchema = z.object({
  criterionId: z.uuid(),
  value: z.number().nonnegative(),
});
export const scoreSubmitSchema = z.object({
  scores: z.array(scoreSubmitItemSchema).min(1),
});
export type ScoreSubmit = z.infer<typeof scoreSubmitSchema>;
export type ScoreSubmitItem = z.infer<typeof scoreSubmitItemSchema>;
