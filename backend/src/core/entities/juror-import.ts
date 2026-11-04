import { z } from "zod";
import {
  createSignInAccountBodySchema,
  existingAccountSchema,
  signInCredentialsSchema,
} from "./sign-in-account";

/**
 * Many jurors added at once from a CSV on „Оценяване → Жури“. The preview says
 * for every row whether it makes a new account, uses an existing one or is
 * skipped; the import then makes the new accounts with generated passwords
 * and gives every account the juror's role. The passwords are handed back
 * once and kept nowhere on our side.
 */

export const MAX_JUROR_IMPORT_ROWS = 200;

const cell = z.string().trim().max(200).optional();

/** One CSV row as typed: an existing account needs only its e-mail or phone. */
export const jurorImportRowSchema = z.object({
  givenName: cell,
  familyName: cell,
  email: cell,
  phone: cell,
});
export type JurorImportRow = z.infer<typeof jurorImportRowSchema>;

export const previewJurorImportBodySchema = z.object({
  rows: z.array(jurorImportRowSchema).min(1).max(MAX_JUROR_IMPORT_ROWS),
});
export type PreviewJurorImportBody = z.infer<typeof previewJurorImportBodySchema>;

/** What one row would do, in the order of the rows. */
export const jurorImportPreviewRowSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("new"), account: createSignInAccountBodySchema }),
  z.object({
    status: z.literal("existing"),
    account: existingAccountSchema,
    /** Whether the account already holds the juror's role. */
    isJuror: z.boolean(),
  }),
  z.object({ status: z.literal("error"), message: z.string() }),
]);
export type JurorImportPreviewRow = z.infer<typeof jurorImportPreviewRowSchema>;

/** The rows the preview let through: new accounts by their data, existing ones by id. */
export const importJurorsBodySchema = z
  .object({
    create: z.array(createSignInAccountBodySchema).max(MAX_JUROR_IMPORT_ROWS),
    existing: z.array(z.string().min(1)).max(MAX_JUROR_IMPORT_ROWS),
  })
  .refine((body) => body.create.length + body.existing.length > 0, {
    message: "Няма кого да внесете",
  })
  .refine((body) => body.create.length + body.existing.length <= MAX_JUROR_IMPORT_ROWS, {
    message: `Най-много ${MAX_JUROR_IMPORT_ROWS} реда наведнъж`,
  });
export type ImportJurorsBody = z.infer<typeof importJurorsBodySchema>;

/** A row that did not go through, named so the admin can find it in the file. */
export const jurorImportFailureSchema = z.object({
  /** The name, or the e-mail or phone when there is no name. */
  who: z.string(),
  message: z.string(),
});
export type JurorImportFailure = z.infer<typeof jurorImportFailureSchema>;

export const jurorImportResultSchema = z.object({
  /** The new accounts with their passwords, shown only this once. */
  created: z.array(signInCredentialsSchema),
  /** Existing accounts that are now jurors. */
  existing: z.array(existingAccountSchema),
  failed: z.array(jurorImportFailureSchema),
});
export type JurorImportResult = z.infer<typeof jurorImportResultSchema>;
