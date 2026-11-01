import type { NewAccountInput, SignInCredentials } from "@/core/entities";

/**
 * What a search that found nobody says about the person, to start the new
 * account's form with: an e-mail, a phone, or a name (first word and last).
 */
export function accountDraftFrom(search: string): Partial<NewAccountInput> {
  const text = search.trim();
  if (!text) return {};
  if (text.includes("@")) return { email: text };
  if (/^[\d\s+()-]+$/.test(text)) return { phone: text };
  const words = text.split(/\s+/);
  return words.length > 1
    ? { givenName: words[0], familyName: words[words.length - 1] }
    : { givenName: text };
}

/** Logto keeps phones as digits with the country code; shown with a `+`. */
export const displayPhone = (phone: string | null) =>
  phone ? (phone.startsWith("+") ? phone : `+${phone}`) : "";

/** The sign-in details as plain text, to copy and send on. */
export function credentialsText(credentials: SignInCredentials, signInUrl: string): string {
  return [
    credentials.name ? `Име: ${credentials.name}` : null,
    `Адрес за вход: ${signInUrl}`,
    `Имейл: ${credentials.email ?? ""}`,
    `Телефон: ${displayPhone(credentials.phone)}`,
    `Парола: ${credentials.password}`,
  ]
    .filter(Boolean)
    .join("\n");
}
