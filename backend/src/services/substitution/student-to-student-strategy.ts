import {
  InvalidSubstitutionError,
  isAtLeastAge,
  type RegistrationData,
} from "../../core";
import {
  substitutionProfileSchema,
  substitutionSelectionSchema,
} from "../../core/entities/substitution";
import type {
  SubstitutionInput,
  SubstitutionStrategy,
} from "../../core/ports/services/substitution-strategy";

export { InvalidSubstitutionError };

export class StudentToStudentSubstitutionStrategy implements SubstitutionStrategy {
  createRegistration(input: SubstitutionInput): RegistrationData {
    const { source, today } = input;
    const profileResult = substitutionProfileSchema.safeParse(input.profile);
    const selectionResult = substitutionSelectionSchema.safeParse(
      input.selection,
    );
    if (!profileResult.success)
      throw new InvalidSubstitutionError(
        "Попълнете валидни три имена на кирилица, рождена дата и пол",
      );
    if (!selectionResult.success)
      throw new InvalidSubstitutionError(
        "Изберете категория и клас от 1 до 12",
      );
    const profile = profileResult.data;
    const selection = selectionResult.data;
    if (source.participationRole !== "student")
      throw new InvalidSubstitutionError("Могат да се заменят само ученици");
    if (isAtLeastAge(profile.birthdate, 20, today))
      throw new InvalidSubstitutionError(
        "Учениците трябва да са под 20 години",
      );
    if (
      input.category.id !== selection.categoryId ||
      input.category.eventId !== source.eventId
    ) {
      throw new InvalidSubstitutionError(
        "Категорията не принадлежи на състезанието",
      );
    }
    const brackets = input.subcategories.filter(
      (subcategory) =>
        subcategory.categoryId === selection.categoryId &&
        (subcategory.minGrade === null ||
          selection.grade >= subcategory.minGrade) &&
        (subcategory.maxGrade === null ||
          selection.grade <= subcategory.maxGrade),
    );
    if (brackets.length !== 1)
      throw new InvalidSubstitutionError(
        "Няма еднозначна група за избрания клас",
      );

    const isUnder18 = !isAtLeastAge(profile.birthdate, 18, today);
    const resolvedGuardianType =
      source.guardianType === "standalone" && isUnder18
        ? "teacher"
        : source.guardianType;
    const resolvedGuardianSubject =
      resolvedGuardianType === source.guardianType
        ? source.guardianSubject
        : null;
    const resolvedGuardianName =
      resolvedGuardianType === source.guardianType ? source.guardianName : null;
    const resolvedGuardianPhoneNumber =
      resolvedGuardianType === source.guardianType
        ? source.guardianPhoneNumber
        : null;

    return {
      code: input.participantCode,
      logtoSubject: input.replacementSubject,
      eventId: source.eventId,
      participationRole: "student",
      categoryId: selection.categoryId,
      subcategoryId: brackets[0]!.id,
      grade: selection.grade,
      schoolId: source.schoolId,
      participantGroupId: null,
      region: source.region,
      settlement: source.settlement,
      diet:
        source.accommodationType === "organized"
          ? (source.diet ?? "omnivore")
          : null,
      tshirtSize: source.tshirtSize ?? "m",
      tshirtGender: profile.gender,
      guardianType: resolvedGuardianType,
      guardianSubject: resolvedGuardianSubject,
      guardianName: resolvedGuardianName,
      guardianPhoneNumber: resolvedGuardianPhoneNumber,
      parentName: null,
      parentPhoneNumber: null,
      transportationType: source.transportationType,
      transportationOptions: structuredClone(source.transportationOptions),
      accommodationType: source.accommodationType,
      payment: structuredClone(source.payment),
      status: "confirmed",
      turnedInAt: null,
      certificateWritten: false,
      handwrittenCertificate: false,
      cancellationReason: null,
      cancelledAt: null,
      cancelledBySubject: null,
    };
  }

  resolveRoom(
    _sourceGender: string | null,
    _replacementGender: "male" | "female",
    _sourceRoomId: string | null,
  ) {
    return {
      removeSourceAssignment: false,
      replacementRoomId: null,
    };
  }
}
