import { z } from "zod";
import { setParticipantPaymentBodySchema } from "./accommodation/payment";
import { participantRegistrationProfileSchema } from "./person-name";
import { registrationFormBaseSchema } from "./registration";

const identifierSchema = z
  .object({
    email: z.string().optional(),
    phone: z.string().optional(),
  })
  .refine(
    (identifier) =>
      Boolean(identifier.email?.trim() || identifier.phone?.trim()),
    "Въведете поне един идентификатор (имейл или телефон)",
  );

/**
 * Staff creating a participant (legacy "Добави участник"): who they are (the
 * Logto account is found by exact e-mail or phone, otherwise created from
 * `profile`), the enrollment answers, and the desk's own extras. Staff may
 * leave the form incomplete (parent details are completed later); the role
 * rules are checked by the use case.
 */
export const deskParticipantBodySchema = z.object({
  identifier: identifierSchema,
  profile: participantRegistrationProfileSchema.omit({ customData: true }),
  form: registrationFormBaseSchema,
  /** Staff-only note (the accommodation desk's note). */
  note: z.string().trim().max(2000).optional(),
  /** Record arrival at once; needs `accommodation:arrivals` or `accommodation:admin`. */
  markArrived: z.boolean().optional(),
  /** Accommodation and transport paid in advance; the desks' payment fields. */
  payment: setParticipantPaymentBodySchema
    .omit({ transportOnBusStatus: true })
    .optional(),
});
export type DeskParticipantBody = z.infer<typeof deskParticipantBodySchema>;

/** Look an account up by exact e-mail or phone before creating a participant. */
export const lookupAccountBodySchema = identifierSchema;
export type LookupAccountBody = z.infer<typeof lookupAccountBodySchema>;
