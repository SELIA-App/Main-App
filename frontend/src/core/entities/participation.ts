/** A certificate: not written yet, written, written by hand, or not needed (none will be made). */
export type CertificateStatus = "not_written" | "written" | "handwritten" | "not_needed";

export const CERTIFICATE_STATUS_LABELS: Record<CertificateStatus, string> = {
  not_written: "Не е написан",
  written: "Написан",
  handwritten: "Ръчно написан",
  not_needed: "Без сертификат",
};

/** One category a person takes part in; the main one comes first. */
export interface ParticipationDto {
  id: string;
  registrationId: string;
  isMain: boolean;
  /** Null for a main participation of someone without a category. */
  categoryId: string | null;
  subcategoryId: string | null;
  participantGroupId: string | null;
  categoryLabelId: string | null;
  turnedInAt: string | null;
  turnedInBySubject: string | null;
  certificateStatus: CertificateStatus;
  createdAt: string;
  updatedAt: string;
  categoryName: string | null;
  subcategoryName: string | null;
}

/** Code of the 409 an admin edit answers when a main category change touches participations. */
export const MAIN_CATEGORY_CHANGE_CODE = "main_category_change_affects_participations";

/** One participation in the `issues` of that 409. */
export interface AffectedParticipationRow {
  id: string;
  isMain: boolean;
  categoryId: string;
  categoryName: string;
  subcategoryId: string | null;
  turnedInAt: string | null;
  affected: boolean;
}

export interface MainCategoryChangeIssues {
  code: typeof MAIN_CATEGORY_CHANGE_CODE;
  affectedParticipationIds: string[];
  participations: AffectedParticipationRow[];
}
