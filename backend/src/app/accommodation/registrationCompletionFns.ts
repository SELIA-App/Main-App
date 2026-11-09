import {
  DomainError,
  isAtLeastAge,
  mainParticipation,
  mayTravelStandalone,
  profileGender,
  type Category,
  type CategoryLabel,
  type CategoryLabelRepository,
  type CategoryRepository,
  type ParticipantDirectory,
  type ParticipationRepository,
  type PatchParticipantProfileFields,
  type Registration,
  type RegistrationCompletion,
  type RegistrationCompletionView,
  type RegistrationData,
  type RegistrationRepository,
  type Subcategory,
  type SubcategoryRepository,
} from "../../core";
import { assertMainLabelAllowed } from "../category/categoryLabelRule";
import { assertMainCategoryAllowed } from "../category/mainCategoryRule";
import { bracketsForGrade } from "../subcategory/gradeBrackets";
import {
  CancelledOperationalRegistrationError,
  LogisticsRegistrationNotFoundError,
} from "./logisticsFns";

/** The completion breaks a rule the Portal's registration form has too. */
export class InvalidCompletionError extends DomainError {
  readonly status = 400 as const;
}

/** The profile fields a completion may fill in, as the profile has them. */
export interface CompletionProfile {
  middleName: string | null;
  birthdate: string | null;
  gender: string | null;
}

export interface ResolvedCompletion {
  /** Only the fields the profile had none of. */
  profile: PatchParticipantProfileFields;
  registration: Partial<RegistrationData>;
  /** What goes to the registration's main participation. */
  participation: {
    categoryId: string;
    subcategoryId: string;
    categoryLabelId: string | null;
  };
}

/**
 * Checks a completion against the profile it completes and the event's
 * category, and returns what to write. A profile field the profile already
 * has wins over the one sent (ADR 0011).
 */
export function resolveCompletion(
  completion: RegistrationCompletion,
  context: {
    registration: Pick<
      Registration,
      "eventId" | "accommodationType" | "guardianType" | "guardianSubject"
    >;
    profile: CompletionProfile;
    category: Category | null;
    subcategories: Subcategory[];
    /** The labels of the category (none: it has none). */
    labels: Pick<CategoryLabel, "id" | "categoryId">[];
    /** The main category the registration has now, if any (left alone by the „само допълнителна“ rule). */
    currentCategoryId?: string | null;
    today?: Date;
  },
): ResolvedCompletion {
  const { registration, profile, category, today } = context;
  const middleName = profile.middleName || completion.middleName;
  const birthdate = profile.birthdate || completion.birthdate;
  const gender = profileGender(profile.gender) ?? completion.gender;
  if (!middleName || !birthdate || !gender) {
    throw new InvalidCompletionError("Попълнете презиме, рождена дата и пол");
  }
  if (isAtLeastAge(birthdate, 20, today)) {
    throw new InvalidCompletionError("Учениците трябва да са под 20 години");
  }
  if (
    completion.guardianType === "standalone" &&
    !mayTravelStandalone(birthdate, today)
  ) {
    throw new InvalidCompletionError(
      "Ученик под 18 години не може да пътува самостоятелно",
    );
  }
  const withCompanion =
    completion.guardianType === "teacher" || completion.guardianType === "other";
  if (
    withCompanion &&
    (!completion.guardianName || !completion.guardianPhoneNumber)
  ) {
    throw new InvalidCompletionError(
      "Попълнете името и телефона на придружителя",
    );
  }
  if (!category || category.eventId !== registration.eventId) {
    throw new InvalidCompletionError("Категорията не принадлежи на състезанието");
  }
  assertMainCategoryAllowed(category, context.currentCategoryId);
  assertMainLabelAllowed(category, context.labels, completion.categoryLabelId);
  const brackets = bracketsForGrade(
    context.subcategories.filter((s) => s.categoryId === category.id),
    completion.grade,
  );
  if (brackets.length !== 1) {
    throw new InvalidCompletionError("Няма еднозначна група за избрания клас");
  }
  const organised = registration.accommodationType === "organized";
  if (organised && !completion.diet) {
    throw new InvalidCompletionError("Изберете хранителен режим");
  }

  return {
    profile: {
      ...(profile.middleName ? {} : { middleName }),
      ...(profile.birthdate ? {} : { birthdate }),
      ...(profileGender(profile.gender) ? {} : { gender }),
    },
    participation: {
      categoryId: category.id,
      subcategoryId: brackets[0]!.id,
      categoryLabelId: completion.categoryLabelId ?? null,
    },
    registration: {
      grade: completion.grade,
      tshirtSize: completion.tshirtSize,
      tshirtGender: completion.tshirtGender,
      diet: organised ? completion.diet! : null,
      parentName: completion.parentName,
      parentPhoneNumber: completion.parentPhoneNumber,
      guardianType: completion.guardianType,
      guardianName: withCompanion ? completion.guardianName! : null,
      guardianPhoneNumber: withCompanion ? completion.guardianPhoneNumber! : null,
      guardianSubject:
        completion.guardianType === registration.guardianType
          ? registration.guardianSubject
          : null,
    },
  };
}

/**
 * Writes the profile fields a completion filled in. A new middle name also
 * goes into the display name, which carries all three.
 */
export async function writeCompletedProfile(
  subject: string,
  names: { givenName: string | null; familyName: string | null },
  fields: PatchParticipantProfileFields,
  participantDirectory: Pick<ParticipantDirectory, "patchById" | "renameById">,
): Promise<void> {
  if (Object.keys(fields).length === 0) return;
  await participantDirectory.patchById(subject, fields);
  if (fields.middleName && names.givenName && names.familyName) {
    await participantDirectory.renameById(subject, {
      name: [names.givenName, fields.middleName, names.familyName].join(" "),
      givenName: names.givenName,
      familyName: names.familyName,
    });
  }
}

type CompletionDependencies = {
  registrationRepository: Pick<RegistrationRepository, "get" | "update">;
  participationRepository: Pick<ParticipationRepository, "updateMain">;
  categoryRepository: Pick<CategoryRepository, "get">;
  categoryLabelRepository: Pick<CategoryLabelRepository, "listByCategory">;
  subcategoryRepository: Pick<SubcategoryRepository, "listByCategory">;
  participantDirectory: Pick<
    ParticipantDirectory,
    "findById" | "findByIdFresh" | "patchById" | "renameById"
  >;
};

async function activeStudent(
  payload: { eventId: string; registrationId: string },
  registrationRepository: Pick<RegistrationRepository, "get">,
): Promise<Registration> {
  const registration = await registrationRepository.get(payload.registrationId);
  if (!registration || registration.eventId !== payload.eventId) {
    throw new LogisticsRegistrationNotFoundError();
  }
  if (registration.status.startsWith("cancelled")) {
    throw new CancelledOperationalRegistrationError();
  }
  if (registration.participationRole !== "student") {
    throw new InvalidCompletionError("Довършва се само регистрация на ученик");
  }
  return registration;
}

function freshProfile(
  subject: string,
  directory: CompletionDependencies["participantDirectory"],
) {
  return directory.findByIdFresh
    ? directory.findByIdFresh(subject)
    : directory.findById(subject);
}

/** What the completion form starts from: the profile's and the registration's values. */
export async function getRegistrationCompletionFn(
  payload: { eventId: string; registrationId: string },
  dependencies: Pick<CompletionDependencies, "registrationRepository" | "participantDirectory">,
): Promise<RegistrationCompletionView> {
  const registration = await activeStudent(
    payload,
    dependencies.registrationRepository,
  );
  const profile = await freshProfile(
    registration.logtoSubject,
    dependencies.participantDirectory,
  );
  return {
    profile: {
      givenName: profile?.givenName || null,
      middleName: profile?.middleName || null,
      familyName: profile?.familyName || null,
      birthdate: profile?.birthdate || null,
      gender: profileGender(profile?.gender),
    },
    registration: {
      categoryId: mainParticipation(registration).categoryId,
      categoryLabelId: mainParticipation(registration).categoryLabelId,
      grade: registration.grade,
      tshirtSize: registration.tshirtSize,
      tshirtGender: registration.tshirtGender,
      diet: registration.diet,
      parentName: registration.parentName,
      parentPhoneNumber: registration.parentPhoneNumber,
      guardianType: registration.guardianType,
      guardianName: registration.guardianName,
      guardianPhoneNumber: registration.guardianPhoneNumber,
      accommodationType: registration.accommodationType,
    },
  };
}

/** A completion that passed validation and whose profile fields are written. */
export interface PreparedCompletion {
  registrationId: string;
  resolved: ResolvedCompletion;
}

/**
 * Validates a completion and writes the profile fields it filled in to the
 * participant directory. External and outside any transaction; the database
 * writes follow in {@link applyCompletionFn}.
 */
export async function prepareCompletionFn(
  payload: {
    eventId: string;
    registrationId: string;
    completion: RegistrationCompletion;
    now?: Date;
  },
  dependencies: Pick<
    CompletionDependencies,
    | "registrationRepository"
    | "categoryRepository"
    | "categoryLabelRepository"
    | "subcategoryRepository"
    | "participantDirectory"
  >,
): Promise<PreparedCompletion> {
  const registration = await activeStudent(
    payload,
    dependencies.registrationRepository,
  );
  const profile = await freshProfile(
    registration.logtoSubject,
    dependencies.participantDirectory,
  );
  if (!profile) throw new LogisticsRegistrationNotFoundError("Профилът не е намерен");
  const { categoryId } = payload.completion;
  const resolved = resolveCompletion(payload.completion, {
    registration,
    profile,
    category: await dependencies.categoryRepository.get(categoryId),
    subcategories:
      await dependencies.subcategoryRepository.listByCategory(categoryId),
    labels: await dependencies.categoryLabelRepository.listByCategory(categoryId),
    currentCategoryId: mainParticipation(registration).categoryId,
    today: payload.now,
  });
  await writeCompletedProfile(
    registration.logtoSubject,
    profile,
    resolved.profile,
    dependencies.participantDirectory,
  );
  return { registrationId: registration.id, resolved };
}

/**
 * Writes a prepared completion to the database: the category and bracket go
 * to the main participation, the rest to the registration. Run it in a unit
 * of work so the two commit together.
 */
export async function applyCompletionFn(
  prepared: PreparedCompletion,
  dependencies: Pick<
    CompletionDependencies,
    "registrationRepository" | "participationRepository"
  >,
): Promise<Registration> {
  await dependencies.participationRepository.updateMain(
    prepared.registrationId,
    prepared.resolved.participation,
  );
  const updated = await dependencies.registrationRepository.update(
    prepared.registrationId,
    prepared.resolved.registration,
  );
  if (!updated) throw new LogisticsRegistrationNotFoundError();
  return updated;
}
