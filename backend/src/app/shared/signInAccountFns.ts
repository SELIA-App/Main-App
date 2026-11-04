import { randomInt } from "node:crypto";
import {
  DomainError,
  normalizeLogtoPhone,
  type CreateSignInAccountBody,
  type ExistingAccount,
  type ParticipantDirectory,
  type ParticipantProfile,
  type SignInCredentials,
} from "../../core";

/**
 * A sign-in account an admin makes for a Team member or a juror who has none:
 * the account in Logto with a generated password, handed back once so the
 * admin can pass it on. The password is kept nowhere on our side.
 */

/** The e-mail or the phone already has an account; `issues.accounts` lists them. */
export class AccountExistsError extends DomainError {
  readonly status = 409 as const;
  constructor(readonly issues: { accounts: ExistingAccount[] }) {
    super(
      issues.accounts.length > 1
        ? "Имейлът и телефонът са на различни профили"
        : "Вече има профил с този имейл или телефон",
    );
  }
}

// No look-alikes (0/O/o, 1/l/I/i, 2/Z/z, 5/S/s, 8/B, j); the only symbol is `_`.
const PASSWORD_CLASSES = [
  "ACDEFGHJKLMNPQRTUVWXY",
  "abcdefghkmnpqrtuvwxy",
  "34679",
  "_",
] as const;
export const PASSWORD_LENGTH = 12;

/** 12 characters with at least one capital, small letter, digit and `_`. */
export function generatePassword(): string {
  const all = PASSWORD_CLASSES.join("");
  const pick = (alphabet: string) => alphabet[randomInt(alphabet.length)]!;
  const chars = [
    ...PASSWORD_CLASSES.map(pick),
    ...Array.from({ length: PASSWORD_LENGTH - PASSWORD_CLASSES.length }, () => pick(all)),
  ];
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j]!, chars[i]!];
  }
  return chars.join("");
}

export const existingAccountOf = (profile: ParticipantProfile): ExistingAccount => ({
  subject: profile.id,
  name: profile.name,
  email: profile.email,
  phone: profile.phone,
});

/**
 * Creates the account, refused with the accounts that already hold the
 * e-mail or the phone. Returns the credentials to hand over.
 */
export async function createSignInAccountFn(
  input: CreateSignInAccountBody,
  dependencies: {
    participantDirectory: Pick<
      ParticipantDirectory,
      "findByIdentifiers" | "createSignInAccount"
    >;
  },
): Promise<SignInCredentials> {
  const { participantDirectory } = dependencies;
  const phone = normalizeLogtoPhone(input.phone);
  const taken = await participantDirectory.findByIdentifiers({
    email: input.email,
    phone,
  });
  if (taken.length > 0) throw new AccountExistsError({ accounts: taken.map(existingAccountOf) });

  const password = generatePassword();
  const profile = await participantDirectory.createSignInAccount({
    email: input.email,
    phone,
    givenName: input.givenName,
    familyName: input.familyName,
    password,
  });
  return { ...existingAccountOf(profile), password };
}
