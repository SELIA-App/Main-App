import { z } from "zod";

/**
 * A sign-in account an admin makes for someone who has none yet (a Team member
 * or a juror), with a password generated for them. The password is shown to
 * the admin once and kept nowhere on our side.
 */

const nameSchema = (message: string) => z.string().trim().min(1, message).max(100);

export const createSignInAccountBodySchema = z.object({
  givenName: nameSchema("Въведете собствено име"),
  familyName: nameSchema("Въведете фамилия"),
  email: z.string().trim().toLowerCase().pipe(z.email("Невалиден имейл")),
  phone: z.string().trim().min(1, "Въведете телефон").max(30),
});
export type CreateSignInAccountBody = z.infer<typeof createSignInAccountBodySchema>;

/** An account's two names, corrected on „Потребители с роли“. */
export const accountNamesBodySchema = createSignInAccountBodySchema.pick({
  givenName: true,
  familyName: true,
});
export type AccountNamesBody = z.infer<typeof accountNamesBodySchema>;

/** An account already holding the e-mail or the phone typed for a new one. */
export const existingAccountSchema = z.object({
  subject: z.string(),
  name: z.string().nullable(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
});
export type ExistingAccount = z.infer<typeof existingAccountSchema>;

/** What the admin hands over: who, and how they sign in. */
export const signInCredentialsSchema = existingAccountSchema.extend({
  password: z.string(),
});
export type SignInCredentials = z.infer<typeof signInCredentialsSchema>;
