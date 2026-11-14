import { z } from "zod";
import { baseEntitySchema } from "./base";

/**
 * One registration's taking part in one category. A registration always has
 * exactly one main participation (`isMain`), possibly without a category (a
 * non-student, or a substitute before completion). What belongs to the
 * participant's work — category, grade bracket, scoring group, turn-in and the
 * certificate's state — lives here, not on the registration.
 */
/** A certificate: not written yet, written, written by hand, or not needed (none will be made). */
export const certificateStatusSchema = z.enum([
  "not_written",
  "written",
  "handwritten",
  "not_needed",
]);
export type CertificateStatus = z.infer<typeof certificateStatusSchema>;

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
  certificateStatus: certificateStatusSchema,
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

/** One additional category of a person, by name, as lists and polls show it. */
export const additionalCategoryRefSchema = z.object({
  participationId: z.uuid(),
  categoryId: z.uuid(),
  name: z.string(),
});

/** A category that can be added to a person: named for the add control. */
export const offeredCategorySchema = z.object({
  id: z.uuid(),
  name: z.string(),
});
export type OfferedCategory = z.infer<typeof offeredCategorySchema>;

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
    | "certificateStatus"
  >
>;

/** The main participation's data when a registration is created. */
export type MainParticipationInput = Pick<
  ParticipationFields,
  "categoryId" | "subcategoryId" | "participantGroupId" | "categoryLabelId"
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

/**
 * The registration's participation in this category, main or additional
 * (undefined when it does not take part). Scoring looks at a registration only
 * through this: a criterion belongs to one category, so a person's other
 * participations never mix in. A registration holds a handful of
 * participations, so the lookup is a short scan.
 */
export function participationIn(
  registration: { participations: Participation[] },
  categoryId: string | null | undefined,
): Participation | undefined {
  if (!categoryId) return undefined;
  for (const participation of registration.participations) {
    if (participation.categoryId === categoryId) return participation;
  }
  return undefined;
}

/**
 * A participation as the turn-in desk and the scoring board's live feed show
 * it: the category it is in, its division and Participant group, and when it
 * was turned in. Every participation of a person is listed, the main one
 * first; each is turned in on its own.
 */
export const turnInParticipationSchema = z.object({
  id: z.uuid(),
  isMain: z.boolean(),
  categoryId: z.uuid().nullable(),
  subcategoryId: z.uuid().nullable(),
  participantGroup: z.object({ id: z.uuid(), name: z.string() }).nullable(),
  /**
   * The name of the participation's label („Етикет“) in this category, which
   * helps the jury form groups; null when it has none. Never a ranking field.
   */
  categoryLabelName: z.string().nullable(),
  turnedInAt: z.date().nullable(),
});
export type TurnInParticipation = z.infer<typeof turnInParticipationSchema>;

/** Labels by id, with the category each belongs to. */
export type LabelsById = ReadonlyMap<string, { categoryId: string; name: string }>;

/**
 * The name of a participation's label, for its own category only: a label that
 * belongs to another category (the category changed) is not shown.
 */
export function labelNameOf(
  participation: Pick<Participation, "categoryId" | "categoryLabelId">,
  labels: LabelsById,
): string | null {
  if (!participation.categoryLabelId || !participation.categoryId) return null;
  const label = labels.get(participation.categoryLabelId);
  return label && label.categoryId === participation.categoryId ? label.name : null;
}

/**
 * A registration's participations for the turn-in desk; `groupNames` maps a
 * group id to its name and `labels` a label id to the label.
 */
export function turnInParticipationsOf(
  registration: { participations: Participation[] },
  groupNames: ReadonlyMap<string, string>,
  labels: LabelsById = new Map(),
): TurnInParticipation[] {
  return registration.participations.map((p) => ({
    id: p.id,
    isMain: p.isMain,
    categoryId: p.categoryId,
    subcategoryId: p.subcategoryId,
    participantGroup: p.participantGroupId
      ? { id: p.participantGroupId, name: groupNames.get(p.participantGroupId) ?? "" }
      : null,
    categoryLabelName: labelNameOf(p, labels),
    turnedInAt: p.turnedInAt,
  }));
}
