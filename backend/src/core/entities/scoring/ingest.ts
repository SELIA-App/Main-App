import { z } from "zod";

/** External scores are automatic (Git Gate) or from Moodle — never jury. */
export const ingestScoreSourceSchema = z.enum(["automatic", "moodle"]);
export type IngestScoreSource = z.infer<typeof ingestScoreSourceSchema>;

/**
 * One external score item. Target exactly one of a registration or a
 * participant group (by external id), and provide exactly one of an absolute
 * value or a percentage (converted to `percentage * criterion.maxPoints`).
 */
export const ingestScoreItemSchema = z
  .object({
    criterionId: z.uuid(),
    registrationId: z.uuid().optional(),
    participantGroupExternalId: z.string().min(1).optional(),
    value: z.number().nonnegative().optional(),
    percentage: z.number().min(0).max(1).optional(),
  })
  .refine(
    (v) =>
      (v.registrationId != null) !== (v.participantGroupExternalId != null),
    {
      message:
        "Посочете точно едно от registrationId или participantGroupExternalId",
    },
  )
  .refine((v) => (v.value != null) !== (v.percentage != null), {
    message: "Посочете точно едно от value или percentage",
  });
export type IngestScoreItem = z.infer<typeof ingestScoreItemSchema>;

export const ingestScoresSchema = z.object({
  source: ingestScoreSourceSchema.default("automatic"),
  scores: z.array(ingestScoreItemSchema).min(1),
});
export type IngestScores = z.infer<typeof ingestScoresSchema>;

export const importAutomaticScoreRowSchema = z.object({
  id: z.string().trim().min(1),
  score: z.number().nonnegative(),
});
export type ImportAutomaticScoreRow = z.infer<
  typeof importAutomaticScoreRowSchema
>;

/** Admin CSV import after the browser has selected and parsed two columns. */
export const importAutomaticScoresSchema = z.object({
  categoryId: z.uuid(),
  criterionName: z.string().trim().min(1),
  rows: z.array(importAutomaticScoreRowSchema).min(1).max(20_000),
});
export type ImportAutomaticScores = z.infer<typeof importAutomaticScoresSchema>;
