import { z } from "zod";
import { baseEntitySchema } from "./base";

export const schoolOwnershipSchema = z.enum([
  "municipal",
  "state",
  "private",
  "spiritual",
  "international_contract",
]);
export type SchoolOwnership = z.infer<typeof schoolOwnershipSchema>;

export const schoolOperationStatusSchema = z.enum([
  "active",
  "temporarily_inactive",
  "inactive",
]);
export type SchoolOperationStatus = z.infer<typeof schoolOperationStatusSchema>;

// --- School ---

/** Institution code from the national school registry (НЕИСПУО). */
export const schoolInstidSchema = z
  .number()
  .int()
  .positive()
  .max(2_147_483_647); // Postgres int4

/** Institution kind as labelled by the МОН registry (e.g. "основно"). */
export const schoolTypeSchema = z.string().trim().min(1).max(128);

/** ЕИК / БУЛСТАТ; an empty string clears it. */
const schoolEikInputSchema = z
  .string()
  .trim()
  .max(16)
  .transform((val) => (val === "" ? null : val))
  .nullable();

/** Free-text address; an empty string clears it. */
const schoolAddressInputSchema = z
  .string()
  .trim()
  .transform((val) => (val === "" ? null : val))
  .nullable();

export const schoolDataSchema = z.object({
  instid: schoolInstidSchema.nullable(),
  eik: z.string().max(16).nullable(),
  fullName: z.string().min(1),
  shortName: z.string().nullable(),
  region: z.string().min(1),
  settlement: z.string().min(1),
  ownership: schoolOwnershipSchema,
  operationStatus: schoolOperationStatusSchema,
  type: z.string().min(1).max(128),
  /** Седалище и адрес на управление. */
  registeredAddress: z.string().nullable(),
  /** Основен адрес на дейността. */
  activityAddress: z.string().nullable(),
});
export type SchoolData = z.infer<typeof schoolDataSchema>;

export const schoolSchema = baseEntitySchema.merge(schoolDataSchema);
export type School = z.infer<typeof schoolSchema>;

export const createSchoolInputSchema = z.object({
  instid: schoolInstidSchema,
  eik: schoolEikInputSchema.optional(),
  fullName: z.string().trim().min(1),
  shortName: z
    .string()
    .trim()
    .transform((val) => (val === "" ? null : val))
    .nullable()
    .optional(),
  region: z.string().trim().min(1),
  settlement: z.string().trim().min(1),
  ownership: schoolOwnershipSchema,
  operationStatus: schoolOperationStatusSchema.optional(),
  type: schoolTypeSchema,
  registeredAddress: schoolAddressInputSchema.optional(),
  activityAddress: schoolAddressInputSchema.optional(),
});
export type CreateSchoolInput = z.infer<typeof createSchoolInputSchema>;

export const updateSchoolInputSchema = z.object({
  instid: schoolInstidSchema.optional(),
  eik: schoolEikInputSchema.optional(),
  fullName: z.string().trim().min(1).optional(),
  shortName: z
    .string()
    .trim()
    .transform((val) => (val === "" ? null : val))
    .nullable()
    .optional(),
  region: z.string().trim().min(1).optional(),
  settlement: z.string().trim().min(1).optional(),
  ownership: schoolOwnershipSchema.optional(),
  operationStatus: schoolOperationStatusSchema.optional(),
  type: schoolTypeSchema.optional(),
  registeredAddress: schoolAddressInputSchema.optional(),
  activityAddress: schoolAddressInputSchema.optional(),
});
export type UpdateSchoolInput = z.infer<typeof updateSchoolInputSchema>;
