import { z } from "zod";
import { baseEntitySchema } from "./base";

export const registrationStatusSchema = z.enum([
  "confirmed",
  "cancelled",
  "waitlisted",
]);
export type RegistrationStatus = z.infer<typeof registrationStatusSchema>;

export const participationRoleSchema = z.enum([
  "student",
  "teacher",
  "director",
  "parent",
  "chaperone",
]);
export type ParticipationRole = z.infer<typeof participationRoleSchema>;

export const dietSchema = z.enum(["omnivore", "no_pork", "vegetarian"]);
export type Diet = z.infer<typeof dietSchema>;

export const tshirtSizeSchema = z.enum(["xs", "s", "m", "l", "xl", "xxl"]);
export type TshirtSize = z.infer<typeof tshirtSizeSchema>;

export const transportationTypeSchema = z.enum([
  "personal",
  "organized_sofia",
  "organized_plovdiv",
]);
export type TransportationType = z.infer<typeof transportationTypeSchema>;

/**
 * A participant's answers to the event's admin-configured transport questions:
 * option-group id → the chosen choice (verbatim). Defined here (not next to
 * the option-group entity) so the entity modules import one way only; the
 * groups themselves live in `accommodation/transport-option.ts`.
 */
export const transportationOptionsSchema = z.record(
  z.uuid(),
  z.string().trim().min(1),
);
export type TransportationOptions = z.infer<typeof transportationOptionsSchema>;

export const accommodationTypeSchema = z.enum(["personal", "organized"]);
export type AccommodationType = z.infer<typeof accommodationTypeSchema>;

export const benefactorTypeSchema = z.enum([
  "school",
  "organization",
  "personal",
  "none",
]);
export type BenefactorType = z.infer<typeof benefactorTypeSchema>;

export const registrationDataSchema = z.object({
  /**
   * The participant's global 5-digit id — the SAME across every event they
   * enter, and unique across participants (see `participants.code`).
   */
  code: z.string(),
  /** Foreign reference to the Logto subject (the participant). */
  logtoSubject: z.string().min(1),
  eventId: z.uuid(),
  participationRole: participationRoleSchema,
  categoryId: z.uuid().nullable(),
  subcategoryId: z.uuid().nullable(),
  grade: z.number().int().nullable(),
  schoolId: z.uuid().nullable(),
  /** Team/group membership, set by group management — not by self-registration. */
  participantGroupId: z.uuid().nullable(),
  region: z.string().nullable(),
  settlement: z.string().nullable(),
  diet: dietSchema.nullable(),
  tshirtSize: tshirtSizeSchema.nullable(),
  transportationType: transportationTypeSchema.nullable(),
  transportationDetails: z.string().nullable(),
  /**
   * Answers to the event's admin-configured transport questions (option-group
   * id → chosen choice). Only meaningful for an `organized_*` route.
   */
  transportationOptions: transportationOptionsSchema.nullable(),
  accommodationType: accommodationTypeSchema.nullable(),
  benefactorType: benefactorTypeSchema.nullable(),
  benefactorDetails: z.string().nullable(),
  benefactorEik: z.string().nullable(),
  benefactorCompanyName: z.string().nullable(),
  /** Foreign reference to the guardian/chaperone's Logto subject, if any. */
  guardianSubject: z.string().nullable(),
  attended: z.boolean(),
  status: registrationStatusSchema,
});

export type RegistrationData = z.infer<typeof registrationDataSchema>;

export const registrationSchema = baseEntitySchema.merge(registrationDataSchema);
export type Registration = z.infer<typeof registrationSchema>;

// Enrollment fields the caller supplies (no identity/status/attendance).
export const registrationFormBaseSchema = z.object({
  participationRole: participationRoleSchema,
  categoryId: z.uuid().nullish(),
  subcategoryId: z.uuid().nullish(),
  grade: z.number().int().nullish(),
  schoolId: z.uuid().nullish(),
  region: z.string().nullish(),
  settlement: z.string().nullish(),
  diet: dietSchema.nullish(),
  tshirtSize: tshirtSizeSchema.nullish(),
  transportationType: transportationTypeSchema.nullish(),
  transportationDetails: z.string().nullish(),
  transportationOptions: transportationOptionsSchema.nullish(),
  accommodationType: accommodationTypeSchema.nullish(),
  benefactorType: benefactorTypeSchema.nullish(),
  benefactorDetails: z.string().nullish(),
  benefactorEik: z.string().nullish(),
  benefactorCompanyName: z.string().nullish(),
  guardianSubject: z.string().nullish(),
});

export type RegistrationForm = z.infer<typeof registrationFormBaseSchema>;

// Students compete, so they must pick a category + grade subcategory
// (predefined). Accompanying roles (teacher/parent/…) don't need them.
function requireCategoryForStudents(
  value: { participationRole: ParticipationRole; categoryId?: unknown; subcategoryId?: unknown },
  ctx: z.RefinementCtx,
): void {
  if (value.participationRole !== "student") return;
  if (!value.categoryId) {
    ctx.addIssue({
      code: "custom",
      path: ["categoryId"],
      message: "Category is required for students",
    });
  }
  if (!value.subcategoryId) {
    ctx.addIssue({
      code: "custom",
      path: ["subcategoryId"],
      message: "Grade subcategory is required for students",
    });
  }
}

/**
 * Self-registration body: subject from the token, event from the path.
 * Invoice fields (benefactorEik / benefactorCompanyName) are optional — an
 * invoice is opt-in ("Искам фактура") even when the school is the payer, so the
 * frontend enforces their presence only when requested.
 */
export const registrationFormSchema = registrationFormBaseSchema.superRefine(
  requireCategoryForStudents,
);

/** Participant editing their own enrollment (no status/attendance). */
export const updateMyRegistrationSchema = registrationFormBaseSchema.partial();
export type UpdateMyRegistration = z.infer<typeof updateMyRegistrationSchema>;

/** Admin editing a registration: enrollment fields plus status/attendance. */
export const updateRegistrationSchema = registrationFormBaseSchema
  .partial()
  .extend({
    status: registrationStatusSchema.optional(),
    attended: z.boolean().optional(),
  });
export type UpdateRegistration = z.infer<typeof updateRegistrationSchema>;

export const createRegistrationInputSchema = registrationFormBaseSchema.extend({
  logtoSubject: z.string().min(1),
  eventId: z.uuid(),
  // The participant's global id, resolved by the use case before insert.
  code: z.string(),
});
export type CreateRegistrationInput = z.infer<
  typeof createRegistrationInputSchema
>;
