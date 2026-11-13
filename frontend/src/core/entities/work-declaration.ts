/**
 * Work declarations (`system:admin`): the declarations people sign because
 * they work on our contests. Mirrors `backend/src/core/entities/work-declaration.ts`.
 */

/** A signature with this many days or fewer left is „Изтича скоро“. */
export const WORK_DECLARATION_EXPIRING_SOON_DAYS = 14;

export type WorkDeclarationStatus = "valid" | "expiring_soon" | "expired";

export interface WorkDeclaration {
  id: string;
  name: string;
  description: string;
  /** A signature expires this many days after it was signed; null: never. */
  validityDays: number | null;
  /** Archived: can no longer be signed. */
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/** A declaration with how many people's latest signature stands each way. */
export interface WorkDeclarationView extends WorkDeclaration {
  counts: { valid: number; expiringSoon: number; expired: number };
}

export interface WorkDeclarationSignatureView {
  id: string;
  declarationId: string;
  /** `YYYY-MM-DD`. */
  signedOn: string;
  /** The last day it is valid; null: never expires. */
  validUntil: string | null;
  status: WorkDeclarationStatus;
  /** The latest signing of this declaration by this person; the others are history. */
  current: boolean;
  /** Current, not expired, and the declaration is not archived. */
  active: boolean;
  recordedBy: string;
  createdAt: string;
}

/** A person with at least one signature, and all of their signatures (newest first). */
export interface WorkDeclarationSigner {
  subject: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  username: string | null;
  signatures: WorkDeclarationSignatureView[];
}

/** An active declaration of a Team member. */
export interface ActiveWorkDeclaration {
  declarationId: string;
  name: string;
  validUntil: string | null;
  expiringSoon: boolean;
}

export interface WorkDeclarationInput {
  name: string;
  description: string;
  validityDays: number | null;
}

export type WorkDeclarationChange = Partial<WorkDeclarationInput> & {
  archived?: boolean;
};

export interface WorkDeclarationSignatureInput {
  declarationId: string;
  /** Its current name, for the audit trail. */
  declarationName: string;
  subject: string;
  signedOn: string;
}
