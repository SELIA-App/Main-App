import { z } from "zod";
import { InvalidDirectoryInputError } from "../errors";
import { participantRegistrationProfileSchema } from "./person-name";

/** Stage 1 requires the complete participant profile; only parent details wait. */
export const substitutionProfileSchema =
  participantRegistrationProfileSchema.omit({ customData: true });
export type SubstitutionProfile = z.infer<typeof substitutionProfileSchema>;

export const substitutionSelectionSchema = z.object({
  categoryId: z.uuid(),
  grade: z.number().int().min(1).max(12),
});
export type SubstitutionSelection = z.infer<typeof substitutionSelectionSchema>;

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
    bus !== null &&
    (groupId === "none" || travelGroup !== null);
  return {
    replacementRegistrationId,
    bus,
    travelGroup,
    boardedOverride: match[6] === "true",
    valid,
  };
}

