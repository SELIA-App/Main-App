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
