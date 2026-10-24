import type { Category } from "../../entities/category";
import type {
  Registration,
  RegistrationData,
} from "../../entities/registration";
import type { Subcategory } from "../../entities/subcategory";
import type {
  SubstitutionProfile,
  SubstitutionSelection,
} from "../../entities/substitution";

export interface SubstitutionInput {
  source: Registration;
  replacementSubject: string;
  participantCode: string;
  profile: SubstitutionProfile;
  selection: SubstitutionSelection;
  category: Category;
  subcategories: Subcategory[];
  today?: Date;
}

/** Pure policy: no directory calls or database writes. */
export interface SubstitutionStrategy {
  createRegistration(input: SubstitutionInput): RegistrationData;
  resolveRoom(
    sourceGender: string | null,
    replacementGender: SubstitutionProfile["gender"],
    sourceRoomId: string | null,
  ): {
    removeSourceAssignment: boolean;
    replacementRoomId: string | null;
  };
}
