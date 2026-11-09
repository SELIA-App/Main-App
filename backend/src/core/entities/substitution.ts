import { z } from "zod";
import { isAtLeastAge } from "./birthdate";
import { mainParticipation } from "./participation";
import {
  participantRegistrationProfileSchema,
  personNameSchema,
  singlePersonNameSchema,
} from "./person-name";
import {
  accommodationTypeSchema,
  bulgarianPhoneNumberSchema,
  dietSchema,
  guardianTypeSchema,
  tshirtGenderSchema,
  tshirtSizeSchema,
  type Registration,
} from "./registration";

/** The profile a completed registration needs: three names, birthdate, gender. */
export const substitutionProfileSchema =
  participantRegistrationProfileSchema.omit({ customData: true });
export type SubstitutionProfile = z.infer<typeof substitutionProfileSchema>;

/** Where a Substitution is recorded (ADR 0011). */
export const substitutionPlaceSchema = z.enum(["coach", "registry"]);
export type SubstitutionPlace = z.infer<typeof substitutionPlaceSchema>;

/**
 * Who takes the place: an account the exact search found, or a new one with
 * only what a sign-in account needs. A found account without its two names
 * gets them here; names it has are kept.
 */
export const substitutionNewcomerSchema = z.union([
  z.object({
    subject: z.string().trim().min(1),
    givenName: singlePersonNameSchema.optional(),
    familyName: singlePersonNameSchema.optional(),
  }),
  z.object({
    email: z.email("Невалиден имейл"),
    phone: z.string().trim().min(6, "Невалиден телефон"),
    givenName: singlePersonNameSchema,
    familyName: singlePersonNameSchema,
  }),
]);
export type SubstitutionNewcomer = z.infer<typeof substitutionNewcomerSchema>;

/**
 * The rest of a registration: what the Registry asks at once and an
 * Incomplete registration asks later. The three profile fields are sent only
 * when the profile has none; a value the profile already has is kept.
 */
export const registrationCompletionSchema = z.object({
  middleName: singlePersonNameSchema.optional(),
  birthdate: participantRegistrationProfileSchema.shape.birthdate.optional(),
  gender: z.enum(["male", "female"]).optional(),
  categoryId: z.uuid(),
  /** Required when the category has labels, empty otherwise. */
  categoryLabelId: z.uuid().nullish(),
  grade: z.number().int().min(1).max(12),
  tshirtSize: tshirtSizeSchema,
  tshirtGender: tshirtGenderSchema,
  /** Only with Organised accommodation; ignored otherwise. */
  diet: dietSchema.nullish(),
  parentName: personNameSchema,
  parentPhoneNumber: bulgarianPhoneNumberSchema,
  guardianType: guardianTypeSchema,
  /** With a teacher or someone else as companion. */
  guardianName: personNameSchema.nullish(),
  guardianPhoneNumber: bulgarianPhoneNumberSchema.nullish(),
});
export type RegistrationCompletion = z.infer<typeof registrationCompletionSchema>;

/** What the completion form starts from (`GET …/completion`). */
export const registrationCompletionViewSchema = z.object({
  /** The profile's own values; null where the form must ask. */
  profile: z.object({
    givenName: z.string().nullable(),
    middleName: z.string().nullable(),
    familyName: z.string().nullable(),
    birthdate: z.string().nullable(),
    gender: z.enum(["male", "female"]).nullable(),
  }),
  registration: z.object({
    categoryId: z.uuid().nullable(),
    categoryLabelId: z.uuid().nullable(),
    grade: z.number().int().nullable(),
    tshirtSize: tshirtSizeSchema.nullable(),
    tshirtGender: tshirtGenderSchema.nullable(),
    diet: dietSchema.nullable(),
    parentName: z.string().nullable(),
    parentPhoneNumber: z.string().nullable(),
    guardianType: guardianTypeSchema.nullable(),
    guardianName: z.string().nullable(),
    guardianPhoneNumber: z.string().nullable(),
    accommodationType: accommodationTypeSchema.nullable(),
  }),
});
export type RegistrationCompletionView = z.infer<
  typeof registrationCompletionViewSchema
>;

/** The exact search for a newcomer: an e-mail, a phone, a participant code or a Logto ID. */
export const substitutionLookupBodySchema = z.object({
  query: z.string().trim().min(1, "Въведете имейл, телефон, код или ID").max(254),
});
export type SubstitutionLookupBody = z.infer<typeof substitutionLookupBodySchema>;

export const substitutionLookupSchema = z.discriminatedUnion("found", [
  z.object({ found: z.literal(false) }),
  z.object({
    found: z.literal(true),
    subject: z.string(),
    profile: registrationCompletionViewSchema.shape.profile.extend({
      email: z.string().nullable(),
      phone: z.string().nullable(),
    }),
    /** They already hold a registration for this event, so cannot take the place. */
    alreadyRegistered: z.boolean(),
  }),
]);
export type SubstitutionLookup = z.infer<typeof substitutionLookupSchema>;

/** The profile's gender when it is one the registration knows. */
export function profileGender(gender: string | null | undefined) {
  return gender === "male" || gender === "female" ? gender : null;
}

/**
 * True when a student's registration still lacks something the completion
 * form asks: a profile field, the category, the T-shirt, the diet (with
 * Organised accommodation) or the parent. A missing profile (lookup failed)
 * is not counted.
 */
export function lacksCompletionData(
  registration: Pick<
    Registration,
    | "participationRole"
    | "participations"
    | "grade"
    | "tshirtSize"
    | "tshirtGender"
    | "diet"
    | "accommodationType"
    | "guardianType"
    | "parentName"
    | "parentPhoneNumber"
  >,
  profile: {
    middleName: string | null;
    birthdate: string | null;
    gender: string | null;
  } | null,
): boolean {
  if (registration.participationRole !== "student") return false;
  return (
    (profile !== null &&
      (!profile.middleName || !profile.birthdate || !profileGender(profile.gender))) ||
    !mainParticipation(registration).categoryId ||
    registration.grade === null ||
    !registration.tshirtSize ||
    !registration.tshirtGender ||
    (registration.accommodationType === "organized" && !registration.diet) ||
    !registration.guardianType ||
    !registration.parentName ||
    !registration.parentPhoneNumber
  );
}

/**
 * „Недовършена регистрация“: an Incomplete registration (one that took
 * someone's place and still lacks completion data, ADR 0011), or any
 * student travelling with a companion who has no parent phone yet.
 */
export function isIncompleteRegistration(
  registration: Parameters<typeof lacksCompletionData>[0] &
    Pick<Registration, "status">,
  profile: Parameters<typeof lacksCompletionData>[1],
  isReplacement: boolean,
): boolean {
  if (registration.status !== "confirmed" && registration.status !== "waitlisted") {
    return false;
  }
  if (registration.participationRole !== "student") return false;
  return (
    (isReplacement && lacksCompletionData(registration, profile)) ||
    (registration.guardianType !== "standalone" && !registration.parentPhoneNumber)
  );
}

/** The registrations that took someone's place, read from those they replaced. */
export function replacementIdsOf(
  registrations: { cancellationReason: string | null }[],
): Set<string> {
  const ids = new Set<string>();
  for (const { cancellationReason } of registrations) {
    const id = parseSubstitutionSnapshot(cancellationReason)?.replacementRegistrationId;
    if (id) ids.add(id);
  }
  return ids;
}

/** Whether a student of this birthdate may travel without a companion. */
export const mayTravelStandalone = (birthdate: string, today?: Date) =>
  isAtLeastAge(birthdate, 18, today);

export interface SubstitutionSnapshot {
  replacementRegistrationId: string | null;
  bus: { id: string; name: string } | null;
  travelGroup: { id: string; name: string } | null;
  boardedOverride?: boolean;
  valid: boolean;
}

/** Parse only the protected trailing metadata. Invalid links never become lookups. */
export function parseSubstitutionSnapshot(
  reason: string | null,
): SubstitutionSnapshot | null {
  if (!reason?.startsWith("Заменен от ")) return null;
  const match =
    /\[ref:([^;]*);bus:([^|;]*)\|([^;]*);group:([^|;]*)\|([^;\]]*)(?:;boarded_override:(true|false))?\]$/.exec(
      reason,
    );
  if (!match)
    return {
      replacementRegistrationId: null,
      bus: null,
      travelGroup: null,
      valid: false,
    };
  const [, ref, busId, busName, groupId, groupName] = match;
  let valid = true;
  const decode = (value: string) => {
    try {
      return decodeURIComponent(value);
    } catch {
      valid = false;
      return "";
    }
  };
  const replacementRegistrationId = z.uuid().safeParse(ref).success
    ? ref!
    : null;
  const bus = z.uuid().safeParse(busId).success
    ? { id: busId!, name: decode(busName!) || "Архивиран/Изтрит автобус" }
    : null;
  const travelGroup = z.uuid().safeParse(groupId).success
    ? { id: groupId!, name: decode(groupName!) || "Архивирана/Изтрита група" }
    : null;
  valid =
    valid &&
    replacementRegistrationId !== null &&
    (busId === "none" || bus !== null) &&
    (groupId === "none" || travelGroup !== null);
  return {
    replacementRegistrationId,
    bus,
    travelGroup,
    boardedOverride: match[6] === "true",
    valid,
  };
}

