import { z } from "zod";
import { arrivalStatusSchema, callStatusSchema } from "./accommodation/logistics";
import { paymentStatusSchema } from "./accommodation/payment";
import {
  additionalCategoryRefSchema,
  certificateStatusSchema,
  turnInParticipationSchema,
} from "./participation";
import {
  accommodationTypeSchema,
  dietSchema,
  guardianTypeSchema,
  participationRoleSchema,
  paymentSchema,
  registrationStatusSchema,
  transportationOptionsSchema,
  transportationTypeSchema,
  tshirtGenderSchema,
  tshirtSizeSchema,
} from "./registration";
import type { Permission } from "../permissions";

/**
 * The one participant list (`GET /events/:eventId/participants`, ADR 0002).
 * Each permission unlocks named field groups; a row carries the union of the
 * groups of every permission the caller holds, and a group the caller lacks is
 * absent. The table is `backend/docs/permissions-plan.md` §4a — adding a field
 * means choosing its group here.
 */
export const FIELD_GROUPS = [
  "basics",
  "travel",
  "accommodation",
  "personal",
  "certificates",
  "turnIn",
  "awards",
  "admin",
] as const;

export const fieldGroupSchema = z.enum(FIELD_GROUPS);
export type FieldGroup = z.infer<typeof fieldGroupSchema>;

const ACCOMMODATION_DESKS: Permission[] = [
  "accommodation:admin",
  "accommodation:rooms",
  "accommodation:arrivals",
];
const LOGISTICS: Permission[] = ["logistics:admin", "logistics:boarding"];

/** Which permissions unlock each group beyond Basics (plan §4a). */
const GROUP_PERMISSIONS: Record<Exclude<FieldGroup, "basics">, Permission[]> = {
  travel: [
    ...LOGISTICS,
    ...ACCOMMODATION_DESKS,
    "events:admin",
    "service:read-accommodation",
  ],
  accommodation: [
    ...ACCOMMODATION_DESKS,
    "events:admin",
    "service:read-accommodation",
  ],
  personal: [...ACCOMMODATION_DESKS, "events:admin"],
  certificates: ["scoring:certificates", "scoring:admin", "events:admin"],
  turnIn: ["scoring:turn-in", "scoring:coordinator", "scoring:admin"],
  awards: ["scoring:coordinator", "scoring:admin"],
  admin: ["events:admin"],
};

/** Every permission that may read the list at all (Basics comes with any). */
export const PARTICIPANT_LIST_PERMISSIONS: Permission[] = [
  ...new Set(Object.values(GROUP_PERMISSIONS).flat()),
];

/** The groups a caller holding `scopes` receives (Basics whenever any). */
export function fieldGroupsFor(scopes: readonly string[]): FieldGroup[] {
  const held = (permissions: Permission[]) =>
    permissions.some((permission) => scopes.includes(permission));
  if (!held(PARTICIPANT_LIST_PERMISSIONS)) return [];
  return FIELD_GROUPS.filter(
    (group) => group === "basics" || held(GROUP_PERMISSIONS[group]),
  );
}

/**
 * True when `logistics:boarding` is the caller's only way into the list: they
 * then see just the passengers of the coach they escort (plan §4a).
 */
export function isBoardingOnly(scopes: readonly string[]): boolean {
  return (
    scopes.includes("logistics:boarding") &&
    PARTICIPANT_LIST_PERMISSIONS.every(
      (permission) =>
        permission === "logistics:boarding" || !scopes.includes(permission),
    )
  );
}

/**
 * True when `logistics:boarding` is the caller's only way to the Travel group,
 * though another permission may open other groups (e.g. an escort who also
 * works the turn-in desk): Travel then comes only for the passengers of the
 * coach they escort.
 */
export function isTravelOnlyByBoarding(scopes: readonly string[]): boolean {
  return (
    scopes.includes("logistics:boarding") &&
    GROUP_PERMISSIONS.travel.every(
      (permission) =>
        permission === "logistics:boarding" || !scopes.includes(permission),
    )
  );
}

const named = z.object({ id: z.string(), name: z.string() });

export const participantBasicsSchema = z.object({
  code: z.string(),
  /** Display name from Logto; null when the lookup fails. */
  name: z.string().nullable(),
  givenName: z.string().nullable(),
  middleName: z.string().nullable(),
  familyName: z.string().nullable(),
  /**
   * The three names for staff lists, the father's name as an initial
   * („Иван П. Петров“); null when the profile has none.
   */
  shortName: z.string().nullable(),
  participationRole: participationRoleSchema,
  school: named.extend({ settlement: z.string() }).nullable(),
  /** The city given on the form. */
  settlement: z.string().nullable(),
  grade: z.number().int().nullable(),
  categoryId: z.uuid().nullable(),
  subcategoryId: z.uuid().nullable(),
  /**
   * The additional categories the person takes part in, in the order they were
   * added (the main one is `categoryId`). In Basics, so everyone who can open a
   * participant's panel can read them; adding and removing is separate.
   */
  additionalCategories: z.array(additionalCategoryRefSchema),
  status: registrationStatusSchema,
});

export const participantTravelSchema = z.object({
  phone: z.string().nullable(),
  /** The accompanying adult's account, with their Logto display name. */
  guardian: z
    .object({ subject: z.string(), name: z.string().nullable() })
    .nullable(),
  transportationType: transportationTypeSchema.nullable(),
  transportationOptions: transportationOptionsSchema.nullable(),
  hotel: z
    .object({ eventHotelId: z.string(), hotelId: z.string(), name: z.string() })
    .nullable(),
  bus: named.nullable(),
  /**
   * The travel group's id and name — the same group as
   * `accommodation.travelGroup`, here too because the coach groups its
   * passengers by it and sees only this group.
   */
  travelGroup: named.nullable(),
  boardedAt: z.date().nullable(),
  /**
   * „Няма да дойде“ when false — the same fact as `accommodation.willAttend`,
   * here too because the coach sees only this group.
   */
  willAttend: z.boolean(),
  /** Logistics' own call status (the escorts'); the desks' is `accommodation.callStatus`. */
  logisticsCallStatus: callStatusSchema,
  /** Transport, paid in advance at the desks or on the bus. */
  transportStatus: paymentStatusSchema.nullable(),
  cancellationReason: z.string().nullable().optional(),
  /**
   * An Incomplete registration (ADR 0011), or a student with no parent yet:
   * „Недовършена регистрация“.
   */
  incomplete: z.boolean(),
});

export const participantAccommodationSchema = z.object({
  accommodationType: accommodationTypeSchema.nullable(),
  /**
   * `manual`: moved here by hand (an override), so it can be undone. `note`:
   * the staff-only note on the whole group.
   */
  travelGroup: named
    .extend({ manual: z.boolean(), note: z.string().nullable() })
    .nullable(),
  room: z.object({ id: z.string(), label: z.string() }).nullable(),
  accommodationStatus: paymentStatusSchema.nullable(),
  willAttend: z.boolean(),
  callStatus: callStatusSchema,
  /** Staff-only note (rooming requests etc.). */
  note: z.string().nullable(),
  arrivedAt: z.date().nullable(),
  badgeIssuedAt: z.date().nullable(),
  arrivalStatus: arrivalStatusSchema,
  cancellationReason: z.string().nullable().optional(),
});

export const participantPersonalSchema = z.object({
  email: z.string().nullable(),
  username: z.string().nullable(),
  birthdate: z.string().nullable(),
  gender: z.string().nullable(),
  diet: dietSchema.nullable(),
  tshirtSize: tshirtSizeSchema.nullable(),
  tshirtGender: tshirtGenderSchema.nullable(),
  guardianType: guardianTypeSchema.nullable(),
  /** From the form. */
  guardianName: z.string().nullable(),
  guardianPhoneNumber: z.string().nullable(),
  /** The guardian account's phone in Logto. */
  guardianPhone: z.string().nullable(),
  /** Who pays and the invoice details. */
  payment: paymentSchema.nullable(),
  /** The region and the parent named on the form (the desks edit and complete them). */
  region: z.string().nullable(),
  parentName: z.string().nullable(),
  parentPhoneNumber: z.string().nullable(),
  /** A teacher's subject, from their Logto profile. */
  teacherSubject: z.string().nullable(),
});

/**
 * One certificate line: a participation with its own written mark, rank and
 * laureate status in its own category. A non-student's empty main participation
 * is their certificate for taking part (no category, no rank).
 */
export const certificateParticipationSchema = z.object({
  id: z.uuid(),
  isMain: z.boolean(),
  categoryId: z.uuid().nullable(),
  categoryName: z.string().nullable().optional(),
  subcategoryId: z.uuid().nullable(),
  certificateStatus: certificateStatusSchema,
  /** Place in the category (skips after a tie); null when unranked (or the group awaits a fix). */
  rank: z.number().int().nullable(),
  /** Inside the category's tie-inclusive top-N. */
  laureate: z.boolean(),
});
export type CertificateParticipation = z.infer<typeof certificateParticipationSchema>;

export const participantCertificatesSchema = z.object({
  /** The main participation's certificate; see `participations` for every line. */
  certificateStatus: certificateStatusSchema,
  /** The main participation's rank in its category; null when unranked. */
  rank: z.number().int().nullable(),
  /** The main participation's laureate status. */
  laureate: z.boolean(),
  /** Every participation, the main one first, each with its own mark, rank and laureate status. */
  participations: z.array(certificateParticipationSchema),
  /** Came to the competition: the Registry recorded the arrival. */
  attended: z.boolean(),
  /** The account is on the event's team or its jury. */
  teamOrJury: z.boolean(),
});

export const participantTurnInSchema = z.object({
  turnedInAt: z.date().nullable(),
  /** Came to the competition: the Registry recorded the arrival. */
  attended: z.boolean(),
  /** False: marked „Няма да дойде“, so their work cannot be turned in. */
  willAttend: z.boolean(),
  /** Their Participant group, turned in with them in a group category. */
  participantGroup: z.object({ id: z.uuid(), name: z.string() }).nullable(),
  /**
   * Every participation, the main one first, each with its own category, group
   * and turn-in. The flat fields above describe the main one.
   */
  participations: z.array(turnInParticipationSchema),
});

/**
 * What the awards read out besides the participant: who accompanies them, by
 * the kind of guardian chosen in the registration (never „Самостоятелно“) and
 * two names only — no phone or other personal data.
 */
export const participantAwardsSchema = z.object({
  guardian: z
    .object({
      type: guardianTypeSchema.exclude(["standalone"]),
      /** Given and family name. */
      name: z.string(),
    })
    .nullable(),
});

export const participantAdminSchema = z.object({
  logtoSubject: z.string(),
  attended: z.boolean(),
  participantGroupId: z.uuid().nullable(),
  /** The main participation's label, for editing it; staff's names for it are on `turnIn`. */
  categoryLabelId: z.uuid().nullable(),
  cancellationReason: z.string().nullable(),
  cancelledAt: z.date().nullable(),
  cancelledBySubject: z.string().nullable(),
  /** Display name of the admin who cancelled, when one did. */
  cancelledByName: z.string().nullable(),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export const participantRowSchema = z.object({
  /** The registration id. */
  id: z.uuid(),
  basics: participantBasicsSchema,
  travel: participantTravelSchema.optional(),
  accommodation: participantAccommodationSchema.optional(),
  personal: participantPersonalSchema.optional(),
  certificates: participantCertificatesSchema.optional(),
  turnIn: participantTurnInSchema.optional(),
  awards: participantAwardsSchema.optional(),
  admin: participantAdminSchema.optional(),
});
export type ParticipantRow = z.infer<typeof participantRowSchema>;

export const participantListSchema = z.object({
  /** The groups every row carries for this caller. */
  groups: z.array(fieldGroupSchema),
  participants: z.array(participantRowSchema),
  historicalSubstitutions: z.array(participantRowSchema).optional(),
});
export type ParticipantList = z.infer<typeof participantListSchema>;

export const listParticipantsQuerySchema = z.object({
  /** Also return cancelled registrations (`events:admin` only). */
  includeCancelled: z
    .enum(["true", "false"])
    .optional()
    .transform((value) => value === "true"),
});
