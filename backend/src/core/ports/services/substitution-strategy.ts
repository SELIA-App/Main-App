import type {
  Registration,
  RegistrationData,
} from "../../entities/registration";

export interface SubstitutionInput {
  source: Registration;
  replacementSubject: string;
  participantCode: string;
}

/** Pure policy: no directory calls or database writes. */
export interface SubstitutionStrategy {
  /**
   * The newcomer's registration: what belongs to the place they take. What
   * is theirs (category, grade, T-shirt, diet, parent) is left empty for the
   * completion (ADR 0011).
   */
  createRegistration(input: SubstitutionInput): RegistrationData;
  resolveRoom(
    sourceGender: string | null,
    replacementGender: "male" | "female" | null,
    sourceRoomId: string | null,
  ): {
    removeSourceAssignment: boolean;
    replacementRoomId: string | null;
  };
}
