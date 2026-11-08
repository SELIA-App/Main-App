import { z } from "zod";
import { baseEntitySchema } from "./base";

/**
 * One registration's taking part in one category. A registration always has
 * exactly one main participation (`isMain`), possibly without a category (a
 * non-student, or a substitute before completion). What belongs to the
 * participant's work — category, grade bracket, scoring group, turn-in and the
 * certificate flag — lives here, not on the registration.
 */
export const participationSchema = baseEntitySchema.extend({
  registrationId: z.uuid(),
  isMain: z.boolean(),
  categoryId: z.uuid().nullable(),
  subcategoryId: z.uuid().nullable(),
  /** Scoring team the participation belongs to (set by group management). */
  participantGroupId: z.uuid().nullable(),
  categoryLabelId: z.uuid().nullable(),
  /** When staff confirmed that the participant submitted their work. */
  turnedInAt: z.date().nullable(),
  /** Who recorded the turn-in (Logto subject); null when unknown. */
  turnedInBySubject: z.string().nullable(),
  certificateWritten: z.boolean(),
});
export type Participation = z.infer<typeof participationSchema>;

/**
 * A participation as the desks list it: with the category and the division
 * named for display.
 */
export const participationViewSchema = participationSchema.extend({
  categoryName: z.string().nullable(),
  subcategoryName: z.string().nullable(),
});
export type ParticipationView = z.infer<typeof participationViewSchema>;

/** Body of `POST /events/:eventId/participants/:registrationId/participations`. */
export const addParticipationBodySchema = z.object({ categoryId: z.uuid() });
export type AddParticipationBody = z.infer<typeof addParticipationBodySchema>;

/** The fields of a participation a use case may set (everything else is stamped by the repository). */
export type ParticipationFields = Partial<
  Pick<
    Participation,
    | "categoryId"
    | "subcategoryId"
    | "participantGroupId"
    | "categoryLabelId"
    | "turnedInAt"
    | "turnedInBySubject"
    | "certificateWritten"
  >
>;

/** The main participation's data when a registration is created. */
export type MainParticipationInput = Pick<
  ParticipationFields,
  "categoryId" | "subcategoryId" | "participantGroupId"
>;

/**
 * The main participation of a registration. Registrations are loaded with
 * their participations ordered main first, and always have exactly one main
 * one; its absence means the registration was loaded without them.
 */
export function mainParticipation(registration: {
  participations: Participation[];
}): Participation {
  const main = registration.participations[0];
  if (!main?.isMain) {
    throw new Error("Registration has no main participation loaded");
  }
  return main;
}
