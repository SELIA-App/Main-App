export const CYRILLIC_NAME_PATTERN = /^[А-Яа-яЁёЍѝ'’\-\s]+$/;
export const PERSON_NAME_PATTERN =
  /^[А-Яа-яЁёЍѝ]+(?:[-'’][А-Яа-яЁёЍѝ]+)*(?: [А-Яа-яЁёЍѝ]+(?:[-'’][А-Яа-яЁёЍѝ]+)*)*$/;
export const PERSON_NAME_MIN_LENGTH = 2;
export const PERSON_NAME_MAX_LENGTH = 128;
export const SINGLE_PERSON_NAME_MAX_LENGTH = 32;

export function hasAtLeastTwoCyrillicLettersPerWord(value: string): boolean {
  const words = value.trim().split(" ");
  return words.every(
    (word) => (word.match(/[А-Яа-яЁёЍѝ]/g)?.length ?? 0) >= 2,
  );
}

/** Personal details every participant must have before registering. */
export const REQUIRED_PROFILE_FIELDS = [
  "givenName",
  "middleName",
  "familyName",
  "birthdate",
  "gender",
] as const;
export type RequiredProfileField = (typeof REQUIRED_PROFILE_FIELDS)[number];

function isBlank(value: unknown): boolean {
  return value == null || String(value).trim() === "";
}

/**
 * The required personal details the profile is missing. A field counts as
 * missing when it is absent, empty or whitespace-only — and, for gender and
 * birthdate, when it isn't a usable value ("male"/"female", a YYYY-MM-DD date).
 * An unknown profile (null) reports nothing missing.
 */
export function missingProfileFields(
  profile:
    | Pick<ParticipantProfileDto, RequiredProfileField>
    | null
    | undefined,
): Set<RequiredProfileField> {
  const missing = new Set<RequiredProfileField>();
  if (profile == null) return missing;
  for (const field of REQUIRED_PROFILE_FIELDS) {
    if (isBlank(profile[field])) missing.add(field);
  }
  if (!missing.has("gender") && profile.gender !== "male" && profile.gender !== "female") {
    missing.add("gender");
  }
  if (
    !missing.has("birthdate") &&
    (!/^\d{4}-\d{2}-\d{2}$/.test(String(profile.birthdate)) ||
      Number.isNaN(Date.parse(String(profile.birthdate))))
  ) {
    missing.add("birthdate");
  }
  return missing;
}

export interface ParticipantProfileDto {
  id: string;
  username: string | null;
  email: string | null;
  phone: string | null;
  name: string | null;
  givenName: string | null;
  middleName: string | null;
  familyName: string | null;
  birthdate: string | null;
  gender: string | null;
  githubUsername: string | null;
  discordId: string | null;
  avatar: string | null;
  customData: Record<string, unknown>;
}

export interface Principal {
  type: "user" | "service";
  subject: string;
  scopes: string[];
  clientId?: string;
}
