import { InvalidDirectoryInputError } from "../errors";

/**
 * A phone as Logto stores it (`primaryPhone`): digits only, with the country
 * code (`0888…` → `359888…`, `00…` dropped). Throws on anything that is not
 * a plausible phone number.
 */
export function normalizeLogtoPhone(value: string): string {
  if (typeof value !== "string" || !/^\+?[\d\s()-]+$/.test(value.trim()))
    throw new InvalidDirectoryInputError("Невалиден телефон");
  let digits = value.replace(/\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  else if (digits.startsWith("0")) digits = `359${digits.slice(1)}`;
  if (!/^[1-9]\d{6,14}$/.test(digits))
    throw new InvalidDirectoryInputError("Невалиден телефон");
  return digits;
}
