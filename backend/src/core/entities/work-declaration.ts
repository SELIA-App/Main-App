import { z } from "zod";
import { baseEntitySchema } from "./base";
import { scheduleDateSchema } from "./schedule";

/**
 * Work declarations (`system:admin`): declarations people sign because they
 * work on our contests — jurors, Team members, escorts — not because they take
 * part in one. They belong to no event. Staff record each signature by hand
 * from the paper; every signing is kept, and the latest one counts. The limits
 * below are mirrored by CHECK constraints in the migration; keep them in sync.
 */
export const WORK_DECLARATION_LIMITS = {
  name: 200,
  description: 2000,
  /** About a hundred years: "never" is an empty field, not a huge number. */
  validityDays: 36_500,
} as const;

/** A signature with this many days or fewer left is „Изтича скоро“. */
export const WORK_DECLARATION_EXPIRING_SOON_DAYS = 14;

// --- Stored rows -------------------------------------------------------------

export const workDeclarationDataSchema = z.object({
  name: z.string().min(1).max(WORK_DECLARATION_LIMITS.name),
  description: z.string().max(WORK_DECLARATION_LIMITS.description),
  /** A signature expires this many days after it was signed; null: never. */
  validityDays: z.number().int().positive().nullable(),
  /** Archived: can no longer be signed; what was signed stays. */
  archivedAt: z.date().nullable(),
});
export const workDeclarationSchema = baseEntitySchema.merge(
  workDeclarationDataSchema,
);
export type WorkDeclaration = z.infer<typeof workDeclarationSchema>;
export type CreateWorkDeclarationInput = Pick<
  WorkDeclaration,
  "name" | "description" | "validityDays"
>;

export const workDeclarationSignatureDataSchema = z.object({
  declarationId: z.uuid(),
  /** Logto subject of whoever signed. */
  subject: z.string().min(1),
  /** The date on the paper (`YYYY-MM-DD`), never in the future. */
  signedOn: scheduleDateSchema,
  /** Logto subject of whoever recorded it. */
  recordedBy: z.string(),
});
export const workDeclarationSignatureSchema = baseEntitySchema.merge(
  workDeclarationSignatureDataSchema,
);
export type WorkDeclarationSignature = z.infer<
  typeof workDeclarationSignatureSchema
>;
export type CreateWorkDeclarationSignatureInput = z.infer<
  typeof workDeclarationSignatureDataSchema
>;

// --- Views -------------------------------------------------------------------

/** How a signature stands today. */
export const workDeclarationStatusSchema = z.enum([
  "valid",
  "expiring_soon",
  "expired",
]);
export type WorkDeclarationStatus = z.infer<typeof workDeclarationStatusSchema>;

/** A declaration with how many people's latest signature stands each way. */
export const workDeclarationViewSchema = workDeclarationSchema.extend({
  counts: z.object({
    valid: z.number().int(),
    expiringSoon: z.number().int(),
    expired: z.number().int(),
  }),
});
export type WorkDeclarationView = z.infer<typeof workDeclarationViewSchema>;

export const workDeclarationSignatureViewSchema = z.object({
  id: z.string(),
  declarationId: z.string(),
  signedOn: z.string(),
  /** The last day it is valid; null: never expires. */
  validUntil: z.string().nullable(),
  status: workDeclarationStatusSchema,
  /** The latest signing of this declaration by this person; the others are history. */
  current: z.boolean(),
  /** Current, not expired, and the declaration is not archived. */
  active: z.boolean(),
  recordedBy: z.string(),
  createdAt: z.date(),
});
export type WorkDeclarationSignatureView = z.infer<
  typeof workDeclarationSignatureViewSchema
>;

/** A person with at least one signature, and all of their signatures. */
export const workDeclarationSignerSchema = z.object({
  subject: z.string(),
  /** From the Logto directory; null when the account is not known there. */
  name: z.string().nullable(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
  username: z.string().nullable(),
  /** Newest signing first. */
  signatures: z.array(workDeclarationSignatureViewSchema),
});
export type WorkDeclarationSigner = z.infer<typeof workDeclarationSignerSchema>;

/** An active declaration of a Team member, as the team page shows it. */
export const activeWorkDeclarationSchema = z.object({
  declarationId: z.string(),
  name: z.string(),
  validUntil: z.string().nullable(),
  expiringSoon: z.boolean(),
});
export type ActiveWorkDeclaration = z.infer<typeof activeWorkDeclarationSchema>;

// --- Request bodies ----------------------------------------------------------

const nameField = z
  .string()
  .trim()
  .min(1, "Въведете име")
  .max(WORK_DECLARATION_LIMITS.name);
const descriptionField = z
  .string()
  .trim()
  .max(WORK_DECLARATION_LIMITS.description);
const validityDaysField = z
  .number()
  .int("Срокът е цял брой дни")
  .min(1, "Срокът е поне 1 ден")
  .max(WORK_DECLARATION_LIMITS.validityDays)
  .nullable();

export const createWorkDeclarationBodySchema = z.object({
  name: nameField,
  description: descriptionField.default(""),
  validityDays: validityDaysField.default(null),
});
export type CreateWorkDeclarationBody = z.infer<
  typeof createWorkDeclarationBodySchema
>;

export const updateWorkDeclarationBodySchema = z
  .object({
    name: nameField,
    description: descriptionField,
    validityDays: validityDaysField,
    /** True archives it, false brings it back. */
    archived: z.boolean(),
  })
  .partial();
export type UpdateWorkDeclarationBody = z.infer<
  typeof updateWorkDeclarationBodySchema
>;

export const createWorkDeclarationSignatureBodySchema = z.object({
  declarationId: z.uuid(),
  /** Its current name, so the audit trail shows which one was signed. */
  declarationName: z.string().min(1),
  subject: z.string().min(1),
  signedOn: scheduleDateSchema,
});
export type CreateWorkDeclarationSignatureBody = z.infer<
  typeof createWorkDeclarationSignatureBodySchema
>;

export const updateWorkDeclarationSignatureBodySchema = z.object({
  signedOn: scheduleDateSchema,
});
export type UpdateWorkDeclarationSignatureBody = z.infer<
  typeof updateWorkDeclarationSignatureBodySchema
>;
