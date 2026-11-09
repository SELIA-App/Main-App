import type {
  CompletionProfileDto,
  RegistrationCompletionInput,
  RegistrationCompletionViewDto,
} from "@/core/entities/accommodation";
import type { Diet, GuardianType, TshirtGender, TshirtSize } from "@/core/entities";
import { labelMissingMessage, labelToSend } from "@/ui/lib/categoryLabels";
import {
  normalizePhoneNumber,
  validateBirthdateAndAge,
  validateBulgarianPhone,
  validateParentName,
  validateSingleCyrillicName,
} from "@/ui/lib/participantValidation";

/** The completion form's values, as typed. */
export interface CompletionDraft {
  middleName: string;
  birthdate: string;
  gender: "" | "male" | "female";
  categoryId: string;
  /** Chosen when the category has labels, empty otherwise. */
  categoryLabelId: string;
  grade: string;
  tshirtSize: "" | TshirtSize;
  tshirtGender: "" | TshirtGender;
  diet: "" | Diet;
  parentName: string;
  parentPhone: string;
  guardianType: GuardianType;
  guardianName: string;
  guardianPhone: string;
}

export const GRADES = [7, 8, 9, 10, 11, 12];

/** The draft a completion starts from: the registration's values, or empty. */
export function completionDraft(
  registration: Partial<RegistrationCompletionViewDto["registration"]>,
  profile: Partial<CompletionProfileDto> = {},
): CompletionDraft {
  return {
    middleName: "",
    birthdate: "",
    gender: "",
    categoryId: registration.categoryId ?? "",
    categoryLabelId: registration.categoryLabelId ?? "",
    grade: registration.grade ? String(registration.grade) : "",
    tshirtSize: registration.tshirtSize ?? "",
    tshirtGender: registration.tshirtGender ?? profile.gender ?? "",
    diet: registration.diet ?? "",
    parentName: registration.parentName ?? "",
    parentPhone: registration.parentPhoneNumber ?? "",
    guardianType: registration.guardianType ?? "teacher",
    guardianName: registration.guardianName ?? "",
    guardianPhone: registration.guardianPhoneNumber ?? "",
  };
}

export const withCompanion = (type: GuardianType) => type === "teacher" || type === "other";
const clean = (value: string) => value.trim().replace(/[\s ]+/g, " ");

/**
 * The draft as the completion to send, or the first thing to fix. Profile
 * fields are sent only where `profile` has none (ADR 0011).
 */
export function completionInput(
  draft: CompletionDraft,
  context: {
    profile: Partial<CompletionProfileDto>;
    organised: boolean;
    /** The event's categories, for the label the chosen one asks for. */
    categories?: { id: string; labels?: readonly { id: string; name: string }[] }[];
  },
): { input: RegistrationCompletionInput } | { error: string } {
  const { profile } = context;
  const categories = context.categories ?? [];
  const birthdate = profile.birthdate || draft.birthdate;
  const companion = withCompanion(draft.guardianType);
  const error =
    (!profile.middleName ? validateSingleCyrillicName(draft.middleName, "Презиме") : null) ??
    validateBirthdateAndAge(birthdate, {
      isStandaloneTravel: draft.guardianType === "standalone",
    }) ??
    (!profile.gender && !draft.gender ? "Изберете пол" : null) ??
    (draft.grade ? null : "Изберете клас") ??
    (draft.categoryId ? null : "Изберете категория") ??
    labelMissingMessage(categories, draft.categoryId, draft.categoryLabelId) ??
    (draft.tshirtSize && draft.tshirtGender ? null : "Изберете размер и кройка на тениската") ??
    (context.organised && !draft.diet ? "Изберете хранителен режим" : null) ??
    validateParentName(draft.parentName) ??
    validateBulgarianPhone(draft.parentPhone) ??
    (companion ? validateParentName(draft.guardianName) : null) ??
    (companion ? validateBulgarianPhone(draft.guardianPhone) : null);
  if (error) return { error };
  return {
    input: {
      ...(profile.middleName ? {} : { middleName: clean(draft.middleName) }),
      ...(profile.birthdate ? {} : { birthdate: draft.birthdate }),
      ...(profile.gender ? {} : { gender: draft.gender as "male" | "female" }),
      categoryId: draft.categoryId,
      categoryLabelId: labelToSend(categories, draft.categoryId, draft.categoryLabelId),
      grade: Number(draft.grade),
      tshirtSize: draft.tshirtSize as TshirtSize,
      tshirtGender: draft.tshirtGender as TshirtGender,
      diet: context.organised ? (draft.diet as Diet) : null,
      parentName: clean(draft.parentName),
      parentPhoneNumber: normalizePhoneNumber(draft.parentPhone),
      guardianType: draft.guardianType,
      guardianName: companion ? clean(draft.guardianName) : null,
      guardianPhoneNumber: companion ? normalizePhoneNumber(draft.guardianPhone) : null,
    },
  };
}
