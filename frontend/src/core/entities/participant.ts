export const CYRILLIC_NAME_PATTERN = /^[А-Яа-яЁёЍѝ'’\-\s]+$/;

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
