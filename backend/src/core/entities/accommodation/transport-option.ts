import { z } from "zod";
import { baseEntitySchema } from "../base";
import {
  transportationTypeSchema,
  type TransportationOptions,
} from "../registration";

/**
 * The organised routes a participant can pick. `personal` needs no coach and
 * therefore no extra questions, so it is excluded here.
 */
export const organizedTransportationTypeSchema = transportationTypeSchema.exclude([
  "personal",
]);
export type OrganizedTransportationType = z.infer<
  typeof organizedTransportationTypeSchema
>;

const choicesSchema = z
  .array(z.string().trim().min(1).max(120))
  .min(1)
  .max(30)
  .refine((choices) => new Set(choices).size === choices.length, {
    message: "Изборите трябва да са различни",
  });

/**
 * One admin-configured question asked of participants who pick an organised
 * route (e.g. "Кога пристигаш в Пловдив?" → "преди 12:00" / "12:00–15:00" /
 * "след 15:00"). Groups are per event and per route, so each edition decides
 * its own stops, times and directions instead of hardcoding them in the form.
 * The participant's answer is stored on the registration under the group's id
 * (see `registration.transportationOptions`).
 */
export const transportOptionGroupDataSchema = z.object({
  eventId: z.uuid(),
  transportationType: organizedTransportationTypeSchema,
  /** The question shown to the participant. */
  label: z.string().trim().min(1).max(200),
  /** Whether the participant must answer to register for this route. */
  required: z.boolean(),
  /** Display order within the route (ascending). */
  sortOrder: z.number().int(),
  /** The selectable answers, in display order. Stored verbatim on the registration. */
  choices: choicesSchema,
});
export type TransportOptionGroupData = z.infer<
  typeof transportOptionGroupDataSchema
>;

export const transportOptionGroupSchema = baseEntitySchema.merge(
  transportOptionGroupDataSchema,
);
export type TransportOptionGroup = z.infer<typeof transportOptionGroupSchema>;

export const createTransportOptionGroupInputSchema = z.object({
  eventId: z.uuid(),
  transportationType: organizedTransportationTypeSchema,
  label: z.string().trim().min(1).max(200),
  required: z.boolean().default(true),
  sortOrder: z.number().int().default(0),
  choices: choicesSchema,
});
export type CreateTransportOptionGroupInput = z.infer<
  typeof createTransportOptionGroupInputSchema
>;

/** Create body: `eventId` comes from the path. */
export const createTransportOptionGroupBodySchema =
  createTransportOptionGroupInputSchema.omit({ eventId: true });
export type CreateTransportOptionGroupBody = z.infer<
  typeof createTransportOptionGroupBodySchema
>;

export const updateTransportOptionGroupSchema =
  createTransportOptionGroupBodySchema.partial();
export type UpdateTransportOptionGroup = z.infer<
  typeof updateTransportOptionGroupSchema
>;

export interface TransportOptionIssue {
  /** The offending group id, or `"*"` for an answer to an unknown group. */
  groupId: string;
  message: string;
}

/**
 * Checks a participant's answers against the event's configured groups for the
 * route they picked. Pure — returns the issues, the caller decides what to
 * throw. Rules:
 * - a `personal` (or missing) route accepts no answers at all;
 * - every `required` group of the route must be answered (unless
 *   `enforceRequired` is off — staff edits may leave the questionnaire
 *   incomplete, participants may not);
 * - every answer must name a group of that route and be one of its choices.
 */
export function checkTransportOptions(
  groups: TransportOptionGroup[],
  transportationType: string | null | undefined,
  answers: TransportationOptions | null | undefined,
  { enforceRequired = true }: { enforceRequired?: boolean } = {},
): TransportOptionIssue[] {
  const given = answers ?? {};
  const issues: TransportOptionIssue[] = [];

  if (!transportationType || transportationType === "personal") {
    if (Object.keys(given).length > 0) {
      issues.push({
        groupId: "*",
        message: "Опции за транспорт се приемат само при организиран превоз",
      });
    }
    return issues;
  }

  const routeGroups = groups.filter(
    (g) => g.transportationType === transportationType,
  );
  const byId = new Map(routeGroups.map((g) => [g.id, g]));

  for (const group of routeGroups) {
    const answer = given[group.id];
    if (answer == null) {
      if (group.required && enforceRequired) {
        issues.push({ groupId: group.id, message: `„${group.label}“ е задължително` });
      }
      continue;
    }
    if (!group.choices.includes(answer)) {
      issues.push({
        groupId: group.id,
        message: `„${answer}“ не е валиден избор за „${group.label}“`,
      });
    }
  }

  for (const groupId of Object.keys(given)) {
    if (!byId.has(groupId)) {
      issues.push({
        groupId,
        message: "Непозната опция за транспорт за този маршрут",
      });
    }
  }

  return issues;
}
