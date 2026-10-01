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

// --- School type (classification) ---

export const schoolTypeDataSchema = z.object({
  name: z.string().min(1),
});
export type SchoolTypeData = z.infer<typeof schoolTypeDataSchema>;

export const schoolTypeSchema = baseEntitySchema.merge(schoolTypeDataSchema);
export type SchoolType = z.infer<typeof schoolTypeSchema>;

export const createSchoolTypeInputSchema = schoolTypeDataSchema;
export type CreateSchoolTypeInput = z.infer<typeof createSchoolTypeInputSchema>;

// --- School ---

export const schoolDataSchema = z.object({
  fullName: z.string().min(1),
  shortName: z.string().nullable(),
  region: z.string().min(1),
  settlement: z.string().min(1),
  ownership: schoolOwnershipSchema,
  operationStatus: schoolOperationStatusSchema,
  typeId: z.uuid(),
});
export type SchoolData = z.infer<typeof schoolDataSchema>;

export const schoolSchema = baseEntitySchema.merge(schoolDataSchema);
export type School = z.infer<typeof schoolSchema>;

export const createSchoolInputSchema = z.object({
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
  typeId: z.uuid(),
});
export type CreateSchoolInput = z.infer<typeof createSchoolInputSchema>;

export const updateSchoolInputSchema = z.object({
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
  typeId: z.uuid().optional(),
});
export type UpdateSchoolInput = z.infer<typeof updateSchoolInputSchema>;
