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
