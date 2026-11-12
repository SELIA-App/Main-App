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

/** One CSV row as typed: the participant code and the points, still text. */
export const importAutomaticScoreRowSchema = z.object({
  code: z.string(),
  points: z.string(),
});
export type ImportAutomaticScoreRow = z.infer<
  typeof importAutomaticScoreRowSchema
>;

/** An automatic criterion picked for the import, by its category and name. */
export const importAutomaticCriterionSchema = z.object({
  categoryId: z.uuid(),
  criterionName: z.string().trim().min(1),
});

/**
 * Admin CSV import after the browser has picked the code and points columns.
 * Rows are in file order (the first data row is line 2). Each row lands on the
 * picked criterion of the one picked category its participant takes part in.
 */
export const importAutomaticScoresSchema = z.object({
  criteria: z.array(importAutomaticCriterionSchema).min(1),
  rows: z.array(importAutomaticScoreRowSchema).min(1).max(20_000),
});
export type ImportAutomaticScores = z.infer<typeof importAutomaticScoresSchema>;

/**
 * What can be wrong with an import. Errors block it; warnings do not.
 * `items` are participant codes, except for the row errors (`invalidRow`,
 * `tooManyDecimals`), where they are file line numbers.
 */
export const importScoresErrorKindSchema = z.enum([
  "duplicateCode",
  "invalidRow",
  "tooManyDecimals",
  "unknownCode",
  "inSeveralCategories",
  "inactive",
  "notComing",
  "aboveMax",
]);
export const importScoresWarningKindSchema = z.enum([
  "notInPickedCategories",
  "missingFromFile",
]);

const importScoresIssueFields = {
  /** Null for issues not tied to a category. */
  categoryId: z.string().nullable(),
  categoryName: z.string().nullable(),
  items: z.array(z.string()),
};
export const importScoresErrorSchema = z.object({
  kind: importScoresErrorKindSchema,
  ...importScoresIssueFields,
});
export type ImportScoresError = z.infer<typeof importScoresErrorSchema>;
export const importScoresWarningSchema = z.object({
  kind: importScoresWarningKindSchema,
  ...importScoresIssueFields,
});
export type ImportScoresWarning = z.infer<typeof importScoresWarningSchema>;

/** Per picked criterion: how many rows land on it and how many replace points. */
export const importScoresCategorySummarySchema = z.object({
  categoryId: z.string(),
  categoryName: z.string(),
  criterionName: z.string(),
  toWrite: z.number().int(),
  overwrites: z.number().int(),
});
export type ImportScoresCategorySummary = z.infer<
  typeof importScoresCategorySummarySchema
>;

/** The check of an import (`/scores/import/preview`); nothing is written. */
export const importScoresCheckSchema = z.object({
  errors: z.array(importScoresErrorSchema),
  warnings: z.array(importScoresWarningSchema),
  categories: z.array(importScoresCategorySummarySchema),
});
export type ImportScoresCheck = z.infer<typeof importScoresCheckSchema>;

/** The import's outcome: the same check, plus how many points were written. */
export const importScoresResultSchema = importScoresCheckSchema.extend({
  written: z.number().int(),
});
export type ImportScoresResult = z.infer<typeof importScoresResultSchema>;
