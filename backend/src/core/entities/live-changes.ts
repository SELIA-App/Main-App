import { z } from "zod";
import { callStatusSchema } from "./accommodation/logistics";
import { paymentStatusSchema } from "./accommodation/payment";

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
 * One registration's work submission, and whether they came (the Registry).
 * `active` false: cancelled since.
 */
export const turnInChangeSchema = z.object({
  registrationId: z.uuid(),
  active: z.boolean(),
  turnedInAt: z.date().nullable(),
  attended: z.boolean(),
});
export type TurnInChange = z.infer<typeof turnInChangeSchema>;

export const turnInChangesSchema = z.object({
  cursor: z.date(),
  changes: z.array(turnInChangeSchema),
});
export type TurnInChanges = z.infer<typeof turnInChangesSchema>;

/** One registration's certificate flags and whether they came (the Registry). */
export const certificateChangeSchema = z.object({
  registrationId: z.uuid(),
  active: z.boolean(),
  certificateWritten: z.boolean(),
  handwrittenCertificate: z.boolean(),
  attended: z.boolean(),
});
export type CertificateChange = z.infer<typeof certificateChangeSchema>;

export const certificateChangesSchema = z.object({
  cursor: z.date(),
  changes: z.array(certificateChangeSchema),
});
export type CertificateChanges = z.infer<typeof certificateChangesSchema>;

/**
 * One participant's presence as the Registry works with it: coming or not,
 * boarded, arrived, the staff note, and their coach.
 */
export const registryChangeSchema = z.object({
  registrationId: z.uuid(),
  active: z.boolean(),
  busId: z.uuid().nullable(),
  willAttend: z.boolean(),
  boardedAt: z.date().nullable(),
  arrivedAt: z.date().nullable(),
  note: z.string().nullable(),
  /** „Недовършена регистрация“, as the participant list's `travel.incomplete`. */
  incomplete: z.boolean(),
});
export type RegistryChange = z.infer<typeof registryChangeSchema>;

export const registryChangesSchema = z.object({
  cursor: z.date(),
  changes: z.array(registryChangeSchema),
});
export type RegistryChanges = z.infer<typeof registryChangesSchema>;

/**
 * One passenger's boarding, „Няма да дойде“, Logistics' call and transport paid
 * on the bus, with their coach.
 */
export const boardingChangeSchema = z.object({
  registrationId: z.uuid(),
  active: z.boolean(),
  busId: z.uuid().nullable(),
  boardedAt: z.date().nullable(),
  willAttend: z.boolean(),
  logisticsCallStatus: callStatusSchema,
  transportOnBusStatus: paymentStatusSchema.nullable(),
  /** „Недовършена регистрация“, as the participant list's `travel.incomplete`. */
  incomplete: z.boolean(),
});
export type BoardingChange = z.infer<typeof boardingChangeSchema>;

export const boardingChangesSchema = z.object({
  cursor: z.date(),
  changes: z.array(boardingChangeSchema),
});
export type BoardingChanges = z.infer<typeof boardingChangesSchema>;
