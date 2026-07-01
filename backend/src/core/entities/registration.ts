import { z } from "zod";
import { baseEntitySchema } from "./base";

export const registrationStatusSchema = z.enum([
  "pending",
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
  /** Foreign reference to the Logto subject (the participant). */
  logtoSubject: z.string().min(1),
  eventId: z.uuid(),
  participationRole: participationRoleSchema,
  categoryId: z.uuid().nullable(),
  schoolId: z.uuid().nullable(),
  grade: z.string().nullable(),
  region: z.string().nullable(),
  settlement: z.string().nullable(),
  diet: dietSchema.nullable(),
  tshirtSize: tshirtSizeSchema.nullable(),
  transportationType: transportationTypeSchema.nullable(),
  transportationDetails: z.string().nullable(),
  accommodationType: accommodationTypeSchema.nullable(),
  benefactorType: benefactorTypeSchema.nullable(),
  benefactorDetails: z.string().nullable(),
  /** Foreign reference to the guardian/chaperone's Logto subject, if any. */
  guardianSubject: z.string().nullable(),
  attended: z.boolean(),
  status: registrationStatusSchema,
});

export type RegistrationData = z.infer<typeof registrationDataSchema>;

export const registrationSchema = baseEntitySchema.merge(registrationDataSchema);
export type Registration = z.infer<typeof registrationSchema>;

export const createRegistrationInputSchema = z.object({
  logtoSubject: z.string().min(1),
  eventId: z.uuid(),
  participationRole: participationRoleSchema,
  categoryId: z.uuid().nullish(),
  schoolId: z.uuid().nullish(),
  grade: z.string().nullish(),
  region: z.string().nullish(),
  settlement: z.string().nullish(),
  diet: dietSchema.nullish(),
  tshirtSize: tshirtSizeSchema.nullish(),
  transportationType: transportationTypeSchema.nullish(),
  transportationDetails: z.string().nullish(),
  accommodationType: accommodationTypeSchema.nullish(),
  benefactorType: benefactorTypeSchema.nullish(),
  benefactorDetails: z.string().nullish(),
  guardianSubject: z.string().nullish(),
  attended: z.boolean().optional(),
  status: registrationStatusSchema.optional(),
});

export type CreateRegistrationInput = z.infer<
  typeof createRegistrationInputSchema
>;

/** Self-registration request body: subject comes from the token, event from the path. */
export const registrationFormSchema = createRegistrationInputSchema.omit({
  logtoSubject: true,
  eventId: true,
});
export type RegistrationForm = z.infer<typeof registrationFormSchema>;
