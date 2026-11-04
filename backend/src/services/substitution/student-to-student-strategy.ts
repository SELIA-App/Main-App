import { InvalidSubstitutionError, type RegistrationData } from "../../core";
import type {
  SubstitutionInput,
  SubstitutionStrategy,
} from "../../core/ports/services/substitution-strategy";

export { InvalidSubstitutionError };

export class StudentToStudentSubstitutionStrategy implements SubstitutionStrategy {
  createRegistration(input: SubstitutionInput): RegistrationData {
    const { source } = input;
    if (source.participationRole !== "student")
      throw new InvalidSubstitutionError("Могат да се заменят само ученици");

    // The companion stays a suggestion: the completion asks whom they travel with.
    return {
      code: input.participantCode,
      logtoSubject: input.replacementSubject,
      eventId: source.eventId,
      participationRole: "student",
      categoryId: null,
      subcategoryId: null,
      grade: null,
      schoolId: source.schoolId,
      participantGroupId: null,
      region: source.region,
      settlement: source.settlement,
      diet: null,
      tshirtSize: null,
      tshirtGender: null,
      guardianType: source.guardianType,
      guardianSubject: source.guardianSubject,
      guardianName: source.guardianName,
      guardianPhoneNumber: source.guardianPhoneNumber,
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
    _replacementGender: "male" | "female" | null,
    _sourceRoomId: string | null,
  ) {
    return {
      removeSourceAssignment: false,
      replacementRoomId: null,
    };
  }
}
