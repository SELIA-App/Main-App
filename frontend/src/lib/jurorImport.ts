import type {
  JurorImportRow,
  NewAccountInput,
  SignInCredentials,
} from "@/core/entities";
import type { ParsedCsv } from "./csv";

/** Many jurors added at once from a CSV on „Оценяване → Жури“. */

export const MAX_JUROR_IMPORT_ROWS = 200;

/** The columns of the template, in order. */
export const JUROR_CSV_HEADERS = ["Име", "Фамилия", "Имейл", "Телефон"];

/** The columns of the passwords file handed over after the import. */
export const JUROR_PASSWORD_HEADERS = ["Име", "Фамилия", "Имейл", "Парола"];

const COLUMN_NAMES: Record<keyof JurorImportRow, string[]> = {
  givenName: ["име", "собствено име"],
  familyName: ["фамилия"],
  email: ["имейл", "мейл", "email", "e-mail"],
  phone: ["телефон", "тел", "phone"],
};

/**
 * The rows of a juror CSV, by its header (any order, any case). Only the
 * e-mail or the phone column is needed: an existing account is found by
 * either. Returns a message when the file cannot be used.
 */
export function jurorRowsFromCsv(
  csv: ParsedCsv,
): { rows: JurorImportRow[] } | { error: string } {
  const headers = csv.headers.map((header) => header.trim().toLowerCase());
  const columns = Object.fromEntries(
    (Object.keys(COLUMN_NAMES) as (keyof JurorImportRow)[]).map((field) => [
      field,
      headers.findIndex((header) => COLUMN_NAMES[field].includes(header)),
    ]),
  ) as Record<keyof JurorImportRow, number>;
  if (columns.email < 0 && columns.phone < 0) {
    return {
      error: `Файлът няма колона „Имейл“ или „Телефон“. Заглавният ред трябва да е: ${JUROR_CSV_HEADERS.join(", ")}.`,
    };
  }
  if (csv.rows.length === 0) return { error: "Файлът няма редове с данни." };
  if (csv.rows.length > MAX_JUROR_IMPORT_ROWS) {
    return {
      error: `Файлът има ${csv.rows.length} реда, а наведнъж могат да се внесат най-много ${MAX_JUROR_IMPORT_ROWS}.`,
    };
  }
  const rows = csv.rows.map((cells) => {
    const row: JurorImportRow = {};
    for (const field of Object.keys(columns) as (keyof JurorImportRow)[]) {
      const value = columns[field] >= 0 ? cells[columns[field]]?.trim() : undefined;
      if (value) row[field] = value;
    }
    return row;
  });
  return { rows };
}

/**
 * The passwords file's rows: given and family name as typed in the CSV (the
 * account's display name split when the row is not found), e-mail, password.
 */
export function passwordRows(
  created: SignInCredentials[],
  typed: NewAccountInput[],
): string[][] {
  const byEmail = new Map(typed.map((account) => [account.email.toLowerCase(), account]));
  return created.map((credentials) => {
    const account = credentials.email ? byEmail.get(credentials.email.toLowerCase()) : undefined;
    const [givenName = "", ...rest] = (credentials.name ?? "").split(" ");
    return [
      account?.givenName ?? givenName,
      account?.familyName ?? rest.join(" "),
      credentials.email ?? "",
      credentials.password,
    ];
  });
}
