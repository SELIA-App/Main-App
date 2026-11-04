/**
 * A sign-in account an admin makes for a Team member or a juror who has none.
 * Mirrors `backend/src/core/entities/sign-in-account.ts`.
 */

export interface NewAccountInput {
  givenName: string;
  familyName: string;
  email: string;
  phone: string;
}

/** An account that already holds the e-mail or the phone typed for a new one. */
export interface ExistingAccount {
  subject: string;
  name: string | null;
  email: string | null;
  phone: string | null;
}

/** What the admin hands over; the password is shown only this once. */
export interface SignInCredentials extends ExistingAccount {
  password: string;
}

/**
 * Many jurors added from a CSV. Mirrors `backend/src/core/entities/juror-import.ts`.
 */

/** One CSV row as typed: an existing account needs only its e-mail or phone. */
export interface JurorImportRow {
  givenName?: string;
  familyName?: string;
  email?: string;
  phone?: string;
}

/** What one row would do, in the order of the rows. */
export type JurorImportPreviewRow =
  | { status: "new"; account: NewAccountInput }
  | { status: "existing"; account: ExistingAccount; isJuror: boolean }
  | { status: "error"; message: string };

/** The rows a preview let through. */
export interface ImportJurorsInput {
  create: NewAccountInput[];
  existing: string[];
}

export interface JurorImportResult {
  /** The new accounts with their passwords, shown only this once. */
  created: SignInCredentials[];
  /** Existing accounts that are now jurors. */
  existing: ExistingAccount[];
  /** Rows that did not go through, named by `who`. */
  failed: { who: string; message: string }[];
}
