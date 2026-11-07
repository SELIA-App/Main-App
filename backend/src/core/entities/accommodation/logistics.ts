import { z } from "zod";
import { baseEntitySchema } from "../base";

/**
 * Whether staff have reached a participant by phone before the event. Legacy
 * `is_called` (0/1/2): not called yet, called but must be called again, done.
 * Named values instead of the legacy integers, and always *set* explicitly by
 * the caller — never cycled server-side, so two desks clicking at once can't
 * race each other into the wrong state.
 */
export const callStatusSchema = z.enum(["not_called", "call_again", "called"]);
export type CallStatus = z.infer<typeof callStatusSchema>;

/** Upper bound for the staff note — a rooming request, not a document. */
export const STAFF_NOTE_MAX_LENGTH = 2000;

/**
 * Day-of operational state for one registration. These are **orthogonal facts,
 * not one status enum** — a participant on their own transport arrives without
 * ever boarding, which a single enum could not express.
 *
 * `willAttend = false` is a staff-set logistics flag and deliberately NOT
 * `registrations.status = "cancelled_by_participant"` or
 * `"cancelled_by_admin"`: the participant did not cancel, and they
 * keep their group/room slot until that is confirmed. `arrivedAt` is the single
 * source of arrival; the event-level "attended" flag is derived from it.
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
  /** Accommodation's call status: the desks phone the participant. */
  callStatus: callStatusSchema,
  /**
   * Logistics' own call status: the escorts phone their passengers. Independent
   * of {@link callStatus} — a call by one module says nothing to the other.
   */
  logisticsCallStatus: callStatusSchema,
  /**
   * Staff-only free text (legacy "коментар"), e.g. rooming requests such as
   * "настанени заедно". Never shown to the participant — it is only returned
   * by the operational projection, which requires an operational scope.
   */
  note: z.string().nullable(),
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
  callStatus: callStatusSchema.optional(),
  logisticsCallStatus: callStatusSchema.optional(),
  note: z.string().nullish(),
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

/**
 * `Разпределение` marking a selection not aboard, as one change. At most 400
 * ids, so the change history keeps the whole list (it cuts bodies over 16 KB).
 */
export const markNotBoardedManyBodySchema = z.object({
  registrationIds: z.array(z.uuid()).min(1).max(400),
});
export type MarkNotBoardedManyBody = z.infer<typeof markNotBoardedManyBodySchema>;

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

/** The participants table's call-status control. */
export const setCallStatusBodySchema = z.object({
  callStatus: callStatusSchema,
});
export type SetCallStatusBody = z.infer<typeof setCallStatusBodySchema>;

/**
 * „Няма да дойде“ on the coach. `notComing: true` marks it (only for someone not
 * aboard); `notComing: false` undoes it, and `board` marks them aboard at once.
 */
export const setCoachNotComingBodySchema = z.discriminatedUnion("notComing", [
  z.object({ notComing: z.literal(true) }),
  z.object({ notComing: z.literal(false), board: z.boolean() }),
]);
export type SetCoachNotComingBody = z.infer<typeof setCoachNotComingBodySchema>;

/**
 * The staff note. Whitespace-only collapses to `null` (cleared), so "empty"
 * has exactly one representation in the database.
 */
export const setStaffNoteBodySchema = z.object({
  note: z
    .string()
    .max(STAFF_NOTE_MAX_LENGTH)
    .nullable()
    .transform((value) => {
      const trimmed = value?.trim() ?? "";
      return trimmed === "" ? null : trimmed;
    }),
});
export type SetStaffNoteBody = z.infer<typeof setStaffNoteBodySchema>;
