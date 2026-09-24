import { z } from "zod";
import { baseEntitySchema } from "./base";

export const registrationStatusSchema = z.enum([
  "confirmed",
  "cancelled",
  "waitlisted",
]);
export type RegistrationStatus = z.infer<typeof registrationStatusSchema>;

export const cancellationSourceSchema = z.enum(["participant", "admin"]);
export type CancellationSource = z.infer<typeof cancellationSourceSchema>;

export const participationRoleSchema = z.enum([
  "student",
  "teacher",
  "director",
  "parent",
  "chaperone",
  "driver",
]);
export type ParticipationRole = z.infer<typeof participationRoleSchema>;

export const dietSchema = z.enum(["omnivore", "no_pork", "vegetarian"]);
export type Diet = z.infer<typeof dietSchema>;

export const tshirtSizeSchema = z.enum(["xs", "s", "m", "l", "xl", "xxl"]);
export type TshirtSize = z.infer<typeof tshirtSizeSchema>;

export const tshirtGenderSchema = z.enum(["male", "female"]);
export type TshirtGender = z.infer<typeof tshirtGenderSchema>;

export const guardianTypeSchema = z.enum([
  "standalone",
  "teacher",
  "parent",
  "other",
]);
export type GuardianType = z.infer<typeof guardianTypeSchema>;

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

export const payerTypeSchema = z.enum(["self", "school", "company", "grant"]);
export type PayerType = z.infer<typeof payerTypeSchema>;

export const transactionTypeSchema = z.enum(["bank-transfer", "cash"]);
export type TransactionType = z.infer<typeof transactionTypeSchema>;

const cyrillicNameSchema = z
  .string()
  .trim()
  .min(1)
  .regex(/^[А-Яа-яЁёЍѝ'’\-\s]+$/);

const bulgarianPhoneNumberSchema = z.string().regex(/^08\d{8}$/);

export const invoiceSchema = z.object({
  eik: z
    .string()
    .regex(/^[0-9]{9,13}$/)
    .nullish(),
  name: z.string().nullish(),
  address: z.string().nullish(),
  vat: z.string().nullish(),
  mol: z.string().nullish(),
});

export type Invoice = z.infer<typeof invoiceSchema>;

export const paymentInfoSchema = z.object({
  payerType: payerTypeSchema.nullish(),
  grantSource: z
    .string()
    .trim()
    .min(1)
    .regex(/^[А-Яа-яЁёЍѝ\-\s]+$/)
    .nullish(),
  transactionType: transactionTypeSchema.nullish(),
  invoiceDetails: invoiceSchema.nullish(),
});

export type PaymentInfo = z.infer<typeof paymentInfoSchema>;

export const paymentSchema = z.object({
  all: paymentInfoSchema.nullish(),
  accommodation: paymentInfoSchema.nullish(),
  transport: paymentInfoSchema.nullish(),
});

export type Payment = z.infer<typeof paymentSchema>;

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
  tshirtGender: tshirtGenderSchema.nullable(),
  guardianType: guardianTypeSchema.nullable(),
  parentName: z.string().nullable(),
  parentPhoneNumber: z
    .string()
    .regex(/^\+?[\d\s\-()]+$/)
    .nullable(),
  guardianName: z.string().nullable(),
  guardianPhoneNumber: z
    .string()
    .regex(/^\+?[\d\s\-()]+$/)
    .nullable(),
  guardianSubject: z.string().nullable(),
  transportationType: transportationTypeSchema.nullable(),
  /**
   * Answers to the event's admin-configured transport questions (option-group
   * id → chosen choice). Only meaningful for an `organized_*` route.
   */
  transportationOptions: transportationOptionsSchema.nullable(),
  accommodationType: accommodationTypeSchema.nullable(),
  payment: paymentSchema.nullable(),
  attended: z.boolean(),
  status: registrationStatusSchema,
  cancellationSource: cancellationSourceSchema.nullable(),
  cancellationReason: z.string().nullable(),
  cancelledAt: z.date().nullable(),
  cancelledBySubject: z.string().nullable(),
});

export type RegistrationData = z.infer<typeof registrationDataSchema>;

export const registrationSchema = baseEntitySchema.merge(
  registrationDataSchema,
);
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
  tshirtGender: tshirtGenderSchema.nullish(),
  guardianType: guardianTypeSchema.nullish(),
  parentName: cyrillicNameSchema.nullish(),
  parentPhoneNumber: bulgarianPhoneNumberSchema.nullish(),
  guardianName: cyrillicNameSchema.nullish(),
  guardianPhoneNumber: bulgarianPhoneNumberSchema.nullish(),
  guardianSubject: z.string().nullish(),
  transportationType: transportationTypeSchema.nullish(),
  transportationOptions: transportationOptionsSchema.nullish(),
  accommodationType: accommodationTypeSchema.nullish(),
  payment: paymentSchema.nullish(),
});

export type RegistrationForm = z.infer<typeof registrationFormBaseSchema>;

// Students compete, so they must pick a category + grade subcategory
// (predefined). Accompanying roles (teacher/parent/…) don't need them.
function requireCategoryForStudents(
  value: {
    participationRole: ParticipationRole;
    categoryId?: unknown;
    subcategoryId?: unknown;
  },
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

function requireGrantSources(
  value: { payment?: Payment | null },
  ctx: z.RefinementCtx,
): void {
  if (!value.payment) return;

  for (const name of ["all", "accommodation", "transport"] as const) {
    const paymentInfo = value.payment[name];
    if (paymentInfo?.payerType !== "grant" || paymentInfo.grantSource) continue;

    ctx.addIssue({
      code: "custom",
      path: ["payment", name, "grantSource"],
      message: "Scholarship source is required for grant payments",
    });
  }
}

/**
 * Self-registration body: subject from the token, event from the path.
 * Invoice fields (benefactorEik / benefactorCompanyName) are optional — an
 * invoice is opt-in ("Искам фактура") even when the school is the payer, so the
 * frontend enforces their presence only when requested.
 */
export const registrationFormSchema = registrationFormBaseSchema
  .superRefine(requireCategoryForStudents)
  .superRefine(requireGrantSources);

/** Participant editing their own enrollment (no status/attendance). */
export const updateMyRegistrationSchema = registrationFormBaseSchema
  .partial()
  .superRefine(requireGrantSources);
export type UpdateMyRegistration = z.infer<typeof updateMyRegistrationSchema>;

/** Admin editing a registration: enrollment fields plus status/attendance. */
export const updateRegistrationSchema = registrationFormBaseSchema
  .partial()
  .extend({
    // Cancellation must go through its dedicated action so actor/reason/time
    // are always captured and cancelled rows cannot be reactivated by editing.
    status: z.enum(["confirmed", "waitlisted"]).optional(),
    attended: z.boolean().optional(),
  })
  .superRefine(requireGrantSources);
export type UpdateRegistration = z.infer<typeof updateRegistrationSchema>;

export const cancelMyRegistrationSchema = z.object({
  reason: z.string().trim().min(3).max(1000),
});
export type CancelMyRegistration = z.infer<typeof cancelMyRegistrationSchema>;

export const adminCancelRegistrationSchema = z.object({
  reason: z.string().trim().min(3).max(1000).optional(),
});
export type AdminCancelRegistration = z.infer<
  typeof adminCancelRegistrationSchema
>;

export const createRegistrationInputSchema = registrationFormBaseSchema.extend({
  logtoSubject: z.string().min(1),
  eventId: z.uuid(),
  // The participant's global id, resolved by the use case before insert.
  code: z.string(),
});
export type CreateRegistrationInput = z.infer<
  typeof createRegistrationInputSchema
>;
