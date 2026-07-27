import { z } from "zod";
import { baseEntitySchema } from "../base";

/**
 * Day-of operational state for one registration. These are **orthogonal facts,
 * not one status enum** — a participant on their own transport arrives without
 * ever boarding, which a single enum could not express.
 *
 * `willAttend = false` is a staff-set logistics flag and deliberately NOT
 * `registrations.status = "cancelled"`: the participant did not cancel, and they
 * keep their group/room slot until that is confirmed. `registrations.attended`
 * remains the event-level "checked in" boolean.
 */
export const participantLogisticsDataSchema = z.object({
  eventId: z.uuid(),
  registrationId: z.uuid(),
  willAttend: z.boolean(),
  boardedAt: z.date().nullable(),
  /** Logto subject of the bus staff who marked them aboard. */
  boardedBy: z.string().nullable(),
  arrivedAt: z.date().nullable(),
  /** Logto subject of the admissioner who marked them present. */
  arrivedBy: z.string().nullable(),
  badgeIssuedAt: z.date().nullable(),
  /** Logto subject of the admissioner who handed over the badge. */
  badgeIssuedBy: z.string().nullable(),
});
export type ParticipantLogisticsData = z.infer<
  typeof participantLogisticsDataSchema
>;

export const participantLogisticsSchema = baseEntitySchema.merge(
  participantLogisticsDataSchema,
);
export type ParticipantLogistics = z.infer<typeof participantLogisticsSchema>;

export const upsertParticipantLogisticsInputSchema = z.object({
  eventId: z.uuid(),
  registrationId: z.uuid(),
  willAttend: z.boolean().optional(),
  boardedAt: z.date().nullish(),
  boardedBy: z.string().nullish(),
  arrivedAt: z.date().nullish(),
  arrivedBy: z.string().nullish(),
  badgeIssuedAt: z.date().nullish(),
  badgeIssuedBy: z.string().nullish(),
});
export type UpsertParticipantLogisticsInput = z.infer<
  typeof upsertParticipantLogisticsInputSchema
>;

/**
 * The single status the admissioner's dropdown works in, projected from the
 * orthogonal facts above. Mirrors the legacy four states: `Не е качен`,
 * `Качен`, `Дошъл`, `Няма да дойде`.
 */
export const arrivalStatusSchema = z.enum([
  "not_boarded",
  "boarded",
  "arrived",
  "not_coming",
]);
export type ArrivalStatus = z.infer<typeof arrivalStatusSchema>;

/**
 * Projects the stored facts onto the UI's single status. Arrival outranks
 * boarding (you board, then you arrive), and "not coming" outranks both.
 * The one source of truth for this mapping — do not re-derive it per view.
 */
export function deriveArrivalStatus(state: {
  willAttend: boolean;
  boardedAt: Date | null;
  arrivedAt: Date | null;
}): ArrivalStatus {
  if (!state.willAttend) return "not_coming";
  if (state.arrivedAt) return "arrived";
  if (state.boardedAt) return "boarded";
  return "not_boarded";
}

/** Admissioner setting the combined status from their dropdown. */
export const setArrivalStatusBodySchema = z.object({
  status: arrivalStatusSchema,
});
export type SetArrivalStatusBody = z.infer<typeof setArrivalStatusBodySchema>;

/** Bus staff marking a participant aboard (or correcting a mistake). */
export const setBoardingBodySchema = z.object({
  boarded: z.boolean(),
});
export type SetBoardingBody = z.infer<typeof setBoardingBodySchema>;

/** The hotel view's "ЩЕ ДОЙДЕ?" toggle. */
export const setAttendanceIntentBodySchema = z.object({
  willAttend: z.boolean(),
});
export type SetAttendanceIntentBody = z.infer<
  typeof setAttendanceIntentBodySchema
>;

/** Badge handover; `issued: false` undoes it. */
export const issueBadgeBodySchema = z.object({
  issued: z.boolean().default(true),
});
export type IssueBadgeBody = z.infer<typeof issueBadgeBodySchema>;
