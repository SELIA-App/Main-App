import { z } from "zod";
import { callStatusSchema } from "./accommodation/logistics";
import { paymentStatusSchema } from "./accommodation/payment";
import {
  additionalCategoryRefSchema,
  certificateStatusSchema,
  turnInParticipationSchema,
} from "./participation";
import { paymentSchema } from "./registration";

/**
 * What a desk on a phone polls instead of reloading the participant list: only
 * the fields others change while it works, and only for the rows changed since
 * its last poll. `cursor` goes back as `since` next time; without `since`
 * every row comes.
 */
export const liveChangesQuerySchema = z.object({
  since: z.iso.datetime({ offset: true }).optional(),
});

/**
 * One registration's work submission, whether they came (the Registry) and
 * whether they are marked „Няма да дойде“. `active` false: cancelled since.
 */
export const turnInChangeSchema = z.object({
  registrationId: z.uuid(),
  active: z.boolean(),
  /** The main participation's turn-in, as before. */
  turnedInAt: z.date().nullable(),
  /** Every participation, the main one first, each turned in on its own. */
  participations: z.array(turnInParticipationSchema),
  attended: z.boolean(),
  willAttend: z.boolean(),
});
export type TurnInChange = z.infer<typeof turnInChangeSchema>;

export const turnInChangesSchema = z.object({
  cursor: z.date(),
  changes: z.array(turnInChangeSchema),
});
export type TurnInChanges = z.infer<typeof turnInChangesSchema>;

/** A participation's certificate state, as the certificates page polls it (rank and laureate come with the list). */
export const certificateChangeParticipationSchema = z.object({
  id: z.uuid(),
  isMain: z.boolean(),
  categoryId: z.uuid().nullable(),
  subcategoryId: z.uuid().nullable(),
  certificateStatus: certificateStatusSchema,
});

/** One registration's certificates, per participation, and whether they came (the Registry). */
export const certificateChangeSchema = z.object({
  registrationId: z.uuid(),
  active: z.boolean(),
  /** Every participation, the main one first. */
  participations: z.array(certificateChangeParticipationSchema),
  attended: z.boolean(),
});
export type CertificateChange = z.infer<typeof certificateChangeSchema>;

export const certificateChangesSchema = z.object({
  cursor: z.date(),
  changes: z.array(certificateChangeSchema),
});
export type CertificateChanges = z.infer<typeof certificateChangesSchema>;

/**
 * A fingerprint of who is in which travel group and of each group's name and
 * note. Sent with every poll, also without changes: when it differs from the
 * previous one the desk reloads the list.
 */
const travelGroupsVersionSchema = z.string();

/**
 * One participant's presence as the Registry works with it: coming or not,
 * boarded, arrived, the staff note, their coach, and how they said at
 * registration they would pay.
 */
export const registryChangeSchema = z.object({
  registrationId: z.uuid(),
  active: z.boolean(),
  busId: z.uuid().nullable(),
  willAttend: z.boolean(),
  boardedAt: z.date().nullable(),
  arrivedAt: z.date().nullable(),
  note: z.string().nullable(),
  /** The answers given at registration (`registration.payment`). */
  payment: paymentSchema.nullable(),
  /** „Недовършена регистрация“, as the participant list's `travel.incomplete`. */
  incomplete: z.boolean(),
  additionalCategories: z.array(additionalCategoryRefSchema),
});
export type RegistryChange = z.infer<typeof registryChangeSchema>;

export const registryChangesSchema = z.object({
  cursor: z.date(),
  travelGroupsVersion: travelGroupsVersionSchema,
  changes: z.array(registryChangeSchema),
});
export type RegistryChanges = z.infer<typeof registryChangesSchema>;

/** One registration's categories, as the „Допълнителни категории“ screen shows them. */
export const additionalCategoryChangeSchema = z.object({
  registrationId: z.uuid(),
  active: z.boolean(),
  /** The main category. */
  categoryId: z.uuid().nullable(),
  additionalCategories: z.array(additionalCategoryRefSchema),
});
export type AdditionalCategoryChange = z.infer<typeof additionalCategoryChangeSchema>;

export const additionalCategoryChangesSchema = z.object({
  cursor: z.date(),
  changes: z.array(additionalCategoryChangeSchema),
});
export type AdditionalCategoryChanges = z.infer<typeof additionalCategoryChangesSchema>;

/**
 * One passenger's boarding, „Няма да дойде“, Logistics' call and transport
 * payment, with their coach and how they said at registration they would pay.
 */
export const boardingChangeSchema = z.object({
  registrationId: z.uuid(),
  active: z.boolean(),
  busId: z.uuid().nullable(),
  boardedAt: z.date().nullable(),
  willAttend: z.boolean(),
  logisticsCallStatus: callStatusSchema,
  /** Transport, paid in advance at the desks or on the bus. */
  transportStatus: paymentStatusSchema.nullable(),
  /** The answers given at registration (`registration.payment`). */
  payment: paymentSchema.nullable(),
  /** „Недовършена регистрация“, as the participant list's `travel.incomplete`. */
  incomplete: z.boolean(),
});
export type BoardingChange = z.infer<typeof boardingChangeSchema>;

export const boardingChangesSchema = z.object({
  cursor: z.date(),
  travelGroupsVersion: travelGroupsVersionSchema,
  changes: z.array(boardingChangeSchema),
});
export type BoardingChanges = z.infer<typeof boardingChangesSchema>;
