import { isBirthdateInRange, isAtLeastAge } from "../../lib/datetime.ts";

export const CYRILLIC_NAME_PATTERN =
  /^[А-Яа-яЁёЍѝ]+(?:[-'’][А-Яа-яЁёЍѝ]+)*(?: [А-Яа-яЁёЍѝ]+(?:[-'’][А-Яа-яЁёЍѝ]+)*)*$/;

export function validateSingleCyrillicName(name: string, fieldLabel: string): string | null {
  const trimmed = name.trim().replace(/[\s\u00A0]+/g, " ");
  if (!trimmed) {
    return `${fieldLabel} е задължително поле`;
  }
  if (trimmed.length < 2) {
    return `${fieldLabel} трябва да съдържа поне 2 символа`;
  }
  if (trimmed.length > 32) {
    return `${fieldLabel} не може да надвишава 32 символа`;
  }
  if (!CYRILLIC_NAME_PATTERN.test(trimmed)) {
    return `${fieldLabel} трябва да съдържа само букви на кирилица, тирета или апострофи`;
  }
  const parts = trimmed.split(" ");
  for (const part of parts) {
    const letters = part.match(/[А-Яа-яЁёЍѝ]/g)?.length ?? 0;
    if (letters < 2) {
      return `Всяка част от ${fieldLabel.toLowerCase()} трябва да съдържа поне 2 букви на кирилица`;
    }
  }
  return null;
}

export function validateParentName(name: string): string | null {
  const trimmed = name.trim().replace(/[\s\u00A0]+/g, " ");
  if (!trimmed) {
    return "Името на родителя е задължително";
  }
  if (trimmed.length < 2) {
    return "Името трябва да съдържа поне 2 символа";
  }
  if (trimmed.length > 128) {
    return "Името не може да надвишава 128 символа";
  }
  if (!CYRILLIC_NAME_PATTERN.test(trimmed)) {
    return "Името трябва да съдържа само букви на кирилица, интервали, тирета или апострофи";
  }
  const parts = trimmed.split(" ");
  for (const part of parts) {
    const letters = part.match(/[А-Яа-яЁёЍѝ]/g)?.length ?? 0;
    if (letters < 2) {
      return "Всяка част от името трябва да съдържа поне 2 букви на кирилица";
    }
  }
  return null;
}

export function normalizePhoneNumber(phone: string): string {
  let cleaned = phone.replace(/[\s\-().]/g, "");
  if (cleaned.startsWith("+359")) {
    cleaned = "0" + cleaned.slice(4);
  } else if (cleaned.startsWith("359") && cleaned.length >= 12) {
    cleaned = "0" + cleaned.slice(3);
  }
  return cleaned;
}

export const BG_PHONE_PATTERN = /^(?:08\d{8}|098\d{7})$/;

export function validateBulgarianPhone(phone: string): string | null {
  const normalized = normalizePhoneNumber(phone);
  if (!normalized) {
    return "Телефонният номер е задължителен";
  }
  if (!BG_PHONE_PATTERN.test(normalized)) {
    return "Невалиден български мобилен номер (напр. 0888123456 или 0988123456)";
  }
  return null;
}

export function normalizeGuardianPhone(phone: string): string {
  const trimmed = phone.trim();
  const cleaned = trimmed.replace(/[\s\-().]/g, "");
  if (cleaned.startsWith("+359") && cleaned.length === 13) {
    return "0" + cleaned.slice(4);
  }
  if (cleaned.startsWith("359") && cleaned.length === 12) {
    return "0" + cleaned.slice(3);
  }
  return cleaned;
}

export function validateGuardianPhone(phone: string): string | null {
  const trimmed = phone.trim();
  if (!trimmed) {
    return "Телефонният номер е задължителен";
  }
  const cleaned = trimmed.replace(/[\s\-().]/g, "");
  if (!/^\+?\d+$/.test(cleaned)) {
    return "Телефонният номер трябва да съдържа само цифри, интервали, тирета или +";
  }
  const digitsOnly = cleaned.replace(/\D/g, "");
  if (digitsOnly.length < 7 || digitsOnly.length > 15) {
    return "Телефонният номер трябва да съдържа между 7 и 15 цифри";
  }
  return null;
}

export function validateBirthdateAndAge(
  birthdate: string,
  options: { isStandaloneTravel?: boolean; isStudent?: boolean } = {},
): string | null {
  if (!birthdate) {
    return "Рождената дата е задължителна";
  }
  if (!isBirthdateInRange(birthdate)) {
    return "Рождената дата трябва да е през последните 100 години и не може да е в бъдещето";
  }
  const isStudent = options.isStudent ?? true;
  if (isStudent) {
    if (isAtLeastAge(birthdate, 20)) {
      return "Ученикът трябва да е под 20 години";
    }
    if (options.isStandaloneTravel && !isAtLeastAge(birthdate, 18)) {
      return "Ученици под 18 години не могат да пътуват самостоятелно";
    }
  } else {
    if (!isAtLeastAge(birthdate, 18)) {
      return "За тази роля участникът трябва да е навършил 18 години";
    }
  }
  return null;
}

